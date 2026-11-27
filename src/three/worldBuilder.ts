import * as THREE from 'three';
import {
  CITY_AVENUES_Z,
  CITY_ROAD_HALF_WIDTH,
  CITY_STREET_X,
  LOOP_CURVE_RADIUS,
  LOOP_STRAIGHT_HALF,
  ROAD_HALF_WIDTH,
  WORLD_BOUND_RADIUS,
  sampleOvalPoint,
} from '../sim/worldLogic';
import type { CheckpointNode, ObstacleBox, TimeOfDay, TrafficVehicle, WeatherMode } from '../sim/types';
import type { ProceduralTextureSet } from './textures';

export interface WorldController {
  group: THREE.Group;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  updateEnvironment: (timeOfDay: TimeOfDay, weather: WeatherMode) => void;
  updateDynamicWorld: (params: {
    dt: number;
    bikeX: number;
    bikeZ: number;
    traffic: TrafficVehicle[];
    checkpoints: CheckpointNode[];
    activeCheckpoint: number;
    showCheckpoints: boolean;
    weather: WeatherMode;
    timeOfDay: TimeOfDay;
  }) => void;
  dispose: () => void;
}

interface TrafficMeshEntry {
  group: THREE.Group;
  wheels: THREE.Mesh[];
}

export function buildWorldEnvironment(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  obstacles: ObstacleBox[],
  trafficList: TrafficVehicle[],
  checkpoints: CheckpointNode[],
  isSoftwareGl: boolean
): WorldController {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const group = new THREE.Group();
  scene.add(group);

  // =========================================================================
  // 1. LIGHTING RIG (Warm Sun Key + Cool Hemisphere Fill, max 1 shadow caster)
  // =========================================================================
  const hemiLight = new THREE.HemisphereLight(0x9ec5ff, 0x3f4c36, 0.75);
  hemiLight.position.set(0, 80, 0);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff4dc, 2.2);
  sunLight.position.set(85, 110, 65);
  sunLight.target.position.set(0, 0, 0);
  scene.add(sunLight.target);
  scene.add(sunLight);

  if (!isSoftwareGl) {
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    const d = 46;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 260;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.025;
  }

  // Moving streetlight glow pool near bike at night (1 cheap unshadowed PointLight)
  const nightPoolLight = new THREE.PointLight(0xffb86b, 0, 38, 1.5);
  nightPoolLight.position.set(0, 7.5, 0);
  scene.add(nightPoolLight);

  // =========================================================================
  // 2. EXTENDED VALLEY TERRAIN & MOUNTAIN HORIZON RING
  // =========================================================================
  const groundGeo = trackGeo(new THREE.PlaneGeometry(1800, 1800, 1, 1));
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x354a2f,
      roughness: 0.94,
      metalness: 0.02,
    })
  );
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.y = 0;
  if (!isSoftwareGl) ground.receiveShadow = true;
  group.add(ground);

  // Outer Mountain Peaks Ring (48 peaks encircling valley so horizon never looks boxed)
  const mountainMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.92,
      metalness: 0.04,
      flatShading: true,
    })
  );
  const peakGeo = trackGeo(new THREE.ConeGeometry(85, 130, 6));
  peakGeo.translate(0, 65, 0);
  const peakCount = 54;
  const mountainMesh = new THREE.InstancedMesh(peakGeo, mountainMat, peakCount);
  const dummy = new THREE.Object3D();
  const mColor = new THREE.Color();

  for (let i = 0; i < peakCount; i++) {
    const angle = (i / peakCount) * Math.PI * 2;
    const dist = WORLD_BOUND_RADIUS + 95 + ((i * 37) % 120);
    dummy.position.set(Math.cos(angle) * dist, -4, Math.sin(angle) * dist);
    const sx = 0.85 + ((i * 13) % 10) * 0.08;
    const sy = 0.65 + ((i * 23) % 10) * 0.11;
    dummy.scale.set(sx, sy, sx * 0.9);
    dummy.rotation.set(0, angle * 1.7, 0);
    dummy.updateMatrix();
    mountainMesh.setMatrixAt(i, dummy.matrix);

    const shade = 0.82 + ((i * 19) % 10) * 0.03;
    mColor.setRGB(0.32 * shade, 0.37 * shade, 0.43 * shade);
    mountainMesh.setColorAt(i, mColor);
  }
  mountainMesh.instanceMatrix.needsUpdate = true;
  if (mountainMesh.instanceColor) mountainMesh.instanceColor.needsUpdate = true;
  mountainMesh.computeBoundingSphere();
  group.add(mountainMesh);

  // =========================================================================
  // 3. PAVED HIGHWAY LOOP & CITY AVENUES
  // =========================================================================
  const roadMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.asphaltMap,
      bumpMap: textures.asphaltBump,
      bumpScale: 0.02,
      roughness: 0.78,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  // Build continuous curved ribbon mesh along the oval highway loop
  const segCount = 160;
  const roadHalf = ROAD_HALF_WIDTH;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const straightLen = LOOP_STRAIGHT_HALF * 2;
  const curveLen = Math.PI * LOOP_CURVE_RADIUS;
  const perimeter = 2 * straightLen + 2 * curveLen;

  for (let i = 0; i <= segCount; i++) {
    const p = i / segCount;
    const leftPt = sampleOvalPoint(p, -roadHalf);
    const rightPt = sampleOvalPoint(p, roadHalf);

    positions.push(leftPt.x, 0.025, leftPt.z);
    positions.push(rightPt.x, 0.025, rightPt.z);

    const vCoord = (p * perimeter) / 16;
    uvs.push(0, vCoord);
    uvs.push(1, vCoord);

    if (i < segCount) {
      const a = i * 2;
      const b = i * 2 + 1;
      const c = (i + 1) * 2;
      const d = (i + 1) * 2 + 1;
      // Front-face (+Y normal) winding when advancing along -Z
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const loopRoadGeo = trackGeo(new THREE.BufferGeometry());
  loopRoadGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  loopRoadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  loopRoadGeo.setIndex(indices);
  loopRoadGeo.computeVertexNormals();

  const loopRoadMesh = new THREE.Mesh(loopRoadGeo, roadMat);
  if (!isSoftwareGl) loopRoadMesh.receiveShadow = true;
  group.add(loopRoadMesh);

  // City Road Texture & Strips (north-south center boulevard + 3 cross avenues)
  const cityRoadMat = trackMat(roadMat.clone());
  const cityRoadTex = textures.asphaltMap.clone();
  cityRoadTex.needsUpdate = true;
  cityRoadTex.repeat.set(1, 24);
  cityRoadMat.map = cityRoadTex;

  const nsLen = LOOP_STRAIGHT_HALF * 2 + LOOP_CURVE_RADIUS * 2 - 10;
  const nsGeo = trackGeo(new THREE.PlaneGeometry(CITY_ROAD_HALF_WIDTH * 2, nsLen));
  nsGeo.rotateX(-Math.PI / 2);
  const nsMesh = new THREE.Mesh(nsGeo, cityRoadMat);
  nsMesh.position.set(CITY_STREET_X, 0.03, 0);
  if (!isSoftwareGl) nsMesh.receiveShadow = true;
  group.add(nsMesh);

  const ewLen = LOOP_CURVE_RADIUS * 2 - 4;
  const ewMat = trackMat(roadMat.clone());
  const ewTex = textures.asphaltMap.clone();
  ewTex.needsUpdate = true;
  ewTex.repeat.set(1, 14);
  ewMat.map = ewTex;

  const ewGeo = trackGeo(new THREE.PlaneGeometry(CITY_ROAD_HALF_WIDTH * 2, ewLen));
  ewGeo.rotateX(-Math.PI / 2);
  ewGeo.rotateY(Math.PI / 2);
  for (const cz of CITY_AVENUES_Z) {
    const ewMesh = new THREE.Mesh(ewGeo, ewMat);
    ewMesh.position.set(0, 0.032, cz);
    if (!isSoftwareGl) ewMesh.receiveShadow = true;
    group.add(ewMesh);
  }

  // =========================================================================
  // 4. CITY BUILDINGS (Instanced) + ROOFTOPS
  // =========================================================================
  const buildingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.buildingFacadeMap,
      emissive: 0xffffff,
      emissiveMap: textures.buildingEmissiveMap,
      emissiveIntensity: 0.08,
      roughness: 0.65,
      metalness: 0.25,
    })
  );

  const unitBoxGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  unitBoxGeo.translate(0, 0.5, 0);
  const buildingMesh = new THREE.InstancedMesh(unitBoxGeo, buildingMat, obstacles.length);
  if (!isSoftwareGl) {
    buildingMesh.castShadow = true;
    buildingMesh.receiveShadow = true;
  }

  const roofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.8,
      metalness: 0.2,
    })
  );
  const roofMesh = new THREE.InstancedMesh(unitBoxGeo, roofMat, obstacles.length);

  obstacles.forEach((ob, i) => {
    dummy.position.set(ob.x, 0, ob.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(ob.halfW * 2, ob.height, ob.halfD * 2);
    dummy.updateMatrix();
    buildingMesh.setMatrixAt(i, dummy.matrix);

    dummy.position.set(ob.x, ob.height, ob.z);
    dummy.scale.set(ob.halfW * 1.1, 2.2, ob.halfD * 1.1);
    dummy.updateMatrix();
    roofMesh.setMatrixAt(i, dummy.matrix);
  });
  buildingMesh.instanceMatrix.needsUpdate = true;
  roofMesh.instanceMatrix.needsUpdate = true;
  buildingMesh.computeBoundingSphere();
  roofMesh.computeBoundingSphere();
  group.add(buildingMesh, roofMesh);

  // =========================================================================
  // 5. STREETLIGHTS, GUARDRAILS & TREES (Instanced)
  // =========================================================================
  const poleCount = 48;
  const poleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.8 })
  );
  const lampHeadMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff7ed,
      emissive: 0xffb347,
      emissiveIntensity: 0.25,
      roughness: 0.2,
    })
  );

  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.15, 7.2, 8));
  poleGeo.translate(0, 3.6, 0);
  const armGeo = trackGeo(new THREE.BoxGeometry(2.1, 0.14, 0.14));
  const lampGeo = trackGeo(new THREE.BoxGeometry(0.65, 0.12, 0.32));

  const polesInst = new THREE.InstancedMesh(poleGeo, poleMat, poleCount);
  const armsInst = new THREE.InstancedMesh(armGeo, poleMat, poleCount);
  const lampsInst = new THREE.InstancedMesh(lampGeo, lampHeadMat, poleCount);

  for (let i = 0; i < poleCount; i++) {
    const p = i / poleCount;
    const outerSide = i % 2 === 0 ? 1 : -1;
    const pt = sampleOvalPoint(p, outerSide * (ROAD_HALF_WIDTH + 1.3));
    const inwardYaw = pt.heading + (outerSide > 0 ? 0 : Math.PI);

    dummy.position.set(pt.x, 0, pt.z);
    dummy.rotation.set(0, inwardYaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    polesInst.setMatrixAt(i, dummy.matrix);

    const armOffsetX = -Math.cos(inwardYaw) * 0.95;
    const armOffsetZ = Math.sin(inwardYaw) * 0.95;
    dummy.position.set(pt.x + armOffsetX, 7.15, pt.z + armOffsetZ);
    dummy.updateMatrix();
    armsInst.setMatrixAt(i, dummy.matrix);

    const lampOffsetX = -Math.cos(inwardYaw) * 1.75;
    const lampOffsetZ = Math.sin(inwardYaw) * 1.75;
    dummy.position.set(pt.x + lampOffsetX, 7.05, pt.z + lampOffsetZ);
    dummy.updateMatrix();
    lampsInst.setMatrixAt(i, dummy.matrix);
  }
  polesInst.instanceMatrix.needsUpdate = true;
  armsInst.instanceMatrix.needsUpdate = true;
  lampsInst.instanceMatrix.needsUpdate = true;
  polesInst.computeBoundingSphere();
  armsInst.computeBoundingSphere();
  lampsInst.computeBoundingSphere();
  group.add(polesInst, armsInst, lampsInst);

  // Pine / Cypress Trees (Instanced Trunk + Foliage Canopy with ±15% scale & tint variation)
  const treePositions: Array<[number, number]> = [];
  for (let i = 0; i < 110; i++) {
    const angle = (i / 110) * Math.PI * 2;
    const dist = LOOP_CURVE_RADIUS + ROAD_HALF_WIDTH + 22 + ((i * 53) % 165);
    const tx = Math.cos(angle) * dist;
    const tz = Math.sin(angle) * dist * 1.45;
    if (Math.hypot(tx, tz) < WORLD_BOUND_RADIUS + 40) {
      treePositions.push([tx, tz]);
    }
  }
  // Median boulevard palms/cypress
  for (let z = -190; z <= 190; z += 38) {
    if (Math.abs(z) > 15 && Math.abs(Math.abs(z) - 110) > 14) {
      treePositions.push([-12, z], [12, z]);
    }
  }

  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.2, 0.34, 2.8, 7));
  trunkGeo.translate(0, 1.4, 0);
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x45301d, roughness: 0.94 }));
  const canopyGeo = trackGeo(new THREE.ConeGeometry(2.1, 4.4, 7));
  canopyGeo.translate(0, 4.3, 0);
  const canopyTopGeo = trackGeo(new THREE.ConeGeometry(1.45, 3.8, 7));
  canopyTopGeo.translate(0, 6.4, 0);
  const canopyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true })
  );

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
  const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, treePositions.length);
  const canopyTopInst = new THREE.InstancedMesh(canopyTopGeo, canopyMat, treePositions.length);
  const treeColor = new THREE.Color();

  treePositions.forEach(([tx, tz], idx) => {
    const s = 0.85 + ((idx * 17) % 10) * 0.035;
    dummy.position.set(tx, 0, tz);
    dummy.rotation.set(0, idx * 0.7, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);
    canopyInst.setMatrixAt(idx, dummy.matrix);
    canopyTopInst.setMatrixAt(idx, dummy.matrix);

    const gShift = ((idx * 11) % 10) * 0.008;
    treeColor.setRGB(0.08 + gShift * 0.3, 0.2 + gShift, 0.1);
    canopyInst.setColorAt(idx, treeColor);
    canopyTopInst.setColorAt(idx, treeColor);
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  canopyInst.instanceMatrix.needsUpdate = true;
  canopyTopInst.instanceMatrix.needsUpdate = true;
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  if (canopyTopInst.instanceColor) canopyTopInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();
  canopyTopInst.computeBoundingSphere();
  group.add(trunkInst, canopyInst, canopyTopInst);

  // =========================================================================
  // 6. COMPOSITE TRAFFIC VEHICLES
  // =========================================================================
  const trafficMeshes = new Map<number, TrafficMeshEntry>();
  const carWheelGeo = trackGeo(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 14));
  carWheelGeo.rotateZ(Math.PI / 2);
  const carWheelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 }));
  const glassCabMat = trackMat(
    new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.2, clearcoat: 1 })
  );
  const carHeadMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfef9c3, emissiveIntensity: 1.5 })
  );
  const carTailMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0xef4444, emissiveIntensity: 1.8 })
  );

  for (const tv of trafficList) {
    const car = new THREE.Group();
    const paintMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: tv.colorHex,
        roughness: 0.28,
        metalness: 0.35,
        clearcoat: 0.75,
      })
    );

    const w = tv.halfWidth * 1.9;
    const l = tv.halfLength * 1.95;
    const bodyH = tv.type === 'truck' ? 1.7 : tv.type === 'suv' ? 0.92 : 0.72;

    // Lower chassis body
    const bodyGeo = trackGeo(new THREE.BoxGeometry(w, bodyH, l));
    const body = new THREE.Mesh(bodyGeo, paintMat);
    body.position.y = 0.34 + bodyH * 0.5;
    if (!isSoftwareGl) body.castShadow = true;
    car.add(body);

    // Cabin / Greenhouse
    if (tv.type !== 'truck') {
      const cabGeo = trackGeo(new THREE.BoxGeometry(w * 0.84, 0.56, l * 0.52));
      const cab = new THREE.Mesh(cabGeo, glassCabMat);
      cab.position.set(0, 0.34 + bodyH + 0.24, 0.1);
      car.add(cab);
    } else {
      const cabGeo = trackGeo(new THREE.BoxGeometry(w * 0.94, 1.1, l * 0.26));
      const cab = new THREE.Mesh(cabGeo, glassCabMat);
      cab.position.set(0, 0.95, -l * 0.35);
      car.add(cab);
    }

    // Headlights & Taillights
    const lightGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.14, 0.06));
    for (const sx of [-w * 0.34, w * 0.34]) {
      const hl = new THREE.Mesh(lightGeo, carHeadMat);
      hl.position.set(sx, 0.68, -l * 0.5);
      const tl = new THREE.Mesh(lightGeo, carTailMat);
      tl.position.set(sx, 0.72, l * 0.5);
      car.add(hl, tl);
    }

    // 4 Wheels
    const wheels: THREE.Mesh[] = [];
    const wx = w * 0.48;
    const wz = l * 0.32;
    for (const [x, z] of [
      [-wx, -wz],
      [wx, -wz],
      [-wx, wz],
      [wx, wz],
    ]) {
      const wm = new THREE.Mesh(carWheelGeo, carWheelMat);
      wm.position.set(x, 0.34, z);
      car.add(wm);
      wheels.push(wm);
    }

    car.position.set(tv.x, 0, tv.z);
    car.rotation.y = tv.heading;
    group.add(car);
    trafficMeshes.set(tv.id, { group: car, wheels });
  }

  // =========================================================================
  // 7. TIME TRIAL CHECKPOINT GATES
  // =========================================================================
  const checkpointGroup = new THREE.Group();
  group.add(checkpointGroup);
  const gatePillarGeo = trackGeo(new THREE.BoxGeometry(0.65, 6.2, 0.65));
  const gateBeamGeo = trackGeo(new THREE.BoxGeometry(19.5, 0.9, 0.8));
  const gateRingGeo = trackGeo(new THREE.TorusGeometry(4.2, 0.16, 8, 28));

  const gateActiveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff5500,
      emissive: 0xff6600,
      emissiveIntensity: 1.6,
      roughness: 0.3,
    })
  );
  const gateInactiveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.6,
      transparent: true,
      opacity: 0.45,
    })
  );

  const gateMeshes: Array<{ gate: THREE.Group; ring: THREE.Mesh; beam: THREE.Mesh }> = [];
  for (const cp of checkpoints) {
    const g = new THREE.Group();
    g.position.set(cp.x, 0, cp.z);
    g.rotation.y = cp.heading;

    const pL = new THREE.Mesh(gatePillarGeo, gateInactiveMat);
    pL.position.set(-9.5, 3.1, 0);
    const pR = new THREE.Mesh(gatePillarGeo, gateInactiveMat);
    pR.position.set(9.5, 3.1, 0);
    const beam = new THREE.Mesh(gateBeamGeo, gateInactiveMat);
    beam.position.set(0, 6.2, 0);
    const ring = new THREE.Mesh(gateRingGeo, gateActiveMat);
    ring.position.set(0, 2.8, 0);

    g.add(pL, pR, beam, ring);
    checkpointGroup.add(g);
    gateMeshes.push({ gate: g, ring, beam });
  }

  // =========================================================================
  // 8. POOLED RAIN STREAK PARTICLES (Zero-GC update)
  // =========================================================================
  const rainCount = 900;
  const rainPositions = new Float32Array(rainCount * 6);
  for (let i = 0; i < rainCount; i++) {
    const rx = (Math.random() - 0.5) * 65;
    const ry = Math.random() * 24;
    const rz = (Math.random() - 0.5) * 65;
    rainPositions[i * 6] = rx;
    rainPositions[i * 6 + 1] = ry;
    rainPositions[i * 6 + 2] = rz;
    rainPositions[i * 6 + 3] = rx;
    rainPositions[i * 6 + 4] = ry + 0.9;
    rainPositions[i * 6 + 5] = rz;
  }
  const rainGeo = trackGeo(new THREE.BufferGeometry());
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = trackMat(
    new THREE.LineBasicMaterial({
      color: 0xcbd5e1,
      transparent: true,
      opacity: 0.45,
    })
  );
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false;
  rainLines.visible = false;
  scene.add(rainLines);

  const skyColor = new THREE.Color(0x9ec5e8);
  const fog = new THREE.FogExp2(0x9ec5e8, 0.0024);
  scene.background = skyColor;
  scene.fog = fog;

  const updateEnvironment = (timeOfDay: TimeOfDay, weather: WeatherMode) => {
    const isRain = weather === 'rain';

    if (timeOfDay === 'day') {
      skyColor.setHex(isRain ? 0x5c6b7c : 0x93c5e6);
      sunLight.color.setHex(isRain ? 0xcbd5e1 : 0xfff5e0);
      sunLight.intensity = isRain ? 1.25 : 2.35;
      sunLight.position.set(85, 110, 65);
      hemiLight.color.setHex(isRain ? 0x7c8ea3 : 0xa5d8ff);
      hemiLight.groundColor.setHex(0x3a4a35);
      hemiLight.intensity = isRain ? 0.65 : 0.82;
      buildingMat.emissiveIntensity = isRain ? 0.35 : 0.08;
      lampHeadMat.emissiveIntensity = isRain ? 1.8 : 0.25;
      nightPoolLight.intensity = 0;
    } else if (timeOfDay === 'sunset') {
      skyColor.setHex(isRain ? 0x4b3f4e : 0xd97d54);
      sunLight.color.setHex(0xff944d);
      sunLight.intensity = isRain ? 1.15 : 2.1;
      sunLight.position.set(-110, 32, -75);
      hemiLight.color.setHex(0xfdba74);
      hemiLight.groundColor.setHex(0x27272a);
      hemiLight.intensity = 0.65;
      buildingMat.emissiveIntensity = 0.85;
      lampHeadMat.emissiveIntensity = 2.6;
      nightPoolLight.intensity = 10;
    } else {
      // Night
      skyColor.setHex(isRain ? 0x070a12 : 0x091020);
      sunLight.color.setHex(0x8bb4ff);
      sunLight.intensity = 0.68;
      sunLight.position.set(-70, 95, 55);
      hemiLight.color.setHex(0x1e3a5f);
      hemiLight.groundColor.setHex(0x0f172a);
      hemiLight.intensity = 0.42;
      buildingMat.emissiveIntensity = 1.45;
      lampHeadMat.emissiveIntensity = 4.0;
      nightPoolLight.intensity = 22;
    }

    fog.color.copy(skyColor);
    fog.density = isRain ? 0.0052 : timeOfDay === 'night' ? 0.0034 : 0.0021;

    // Wet asphalt sheen in rain
    const wetRoughness = isRain ? 0.22 : 0.78;
    const wetMetal = isRain ? 0.32 : 0.08;
    roadMat.roughness = wetRoughness;
    roadMat.metalness = wetMetal;
    cityRoadMat.roughness = wetRoughness;
    cityRoadMat.metalness = wetMetal;
    ewMat.roughness = wetRoughness;
    ewMat.metalness = wetMetal;

    rainLines.visible = isRain;
  };

  return {
    group,
    sunLight,
    hemiLight,
    updateEnvironment,
    updateDynamicWorld: ({
      dt,
      bikeX,
      bikeZ,
      traffic,
      checkpoints,
      activeCheckpoint,
      showCheckpoints,
      weather,
      timeOfDay,
    }) => {
      // Keep directional shadow frustum & night light pool centered around the bike
      const sunOffsetX = timeOfDay === 'sunset' ? -110 : 85;
      const sunOffsetY = timeOfDay === 'sunset' ? 32 : 110;
      const sunOffsetZ = timeOfDay === 'sunset' ? -75 : 65;
      sunLight.position.set(bikeX + sunOffsetX, sunOffsetY, bikeZ + sunOffsetZ);
      sunLight.target.position.set(bikeX, 0, bikeZ);
      sunLight.target.updateMatrixWorld();

      nightPoolLight.position.set(bikeX, 7.5, bikeZ);

      // Update traffic vehicles & spin their wheels
      for (const tv of traffic) {
        const entry = trafficMeshes.get(tv.id);
        if (!entry) continue;
        entry.group.position.set(tv.x, 0, tv.z);
        entry.group.rotation.y = tv.heading;
        const wRot = (tv.speed * dt) / 0.34;
        for (const wm of entry.wheels) {
          wm.rotation.x -= wRot;
        }
      }

      // Checkpoints visibility
      checkpointGroup.visible = showCheckpoints;
      if (showCheckpoints) {
        for (let i = 0; i < gateMeshes.length; i++) {
          const gm = gateMeshes[i];
          const isNext = i === activeCheckpoint;
          gm.ring.visible = isNext;
          gm.beam.material = isNext ? gateActiveMat : gateInactiveMat;
          if (isNext) {
            gm.ring.rotation.z += dt * 1.4;
          }
        }
      }

      // Update rain streaks falling around bike
      if (weather === 'rain') {
        rainLines.position.set(bikeX, 0, bikeZ);
        const attr = rainGeo.getAttribute('position') as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        const fall = dt * 28;
        for (let i = 0; i < rainCount; i++) {
          const idx = i * 6;
          arr[idx + 1] -= fall;
          arr[idx + 4] -= fall;
          if (arr[idx + 1] < 0) {
            const ry = 18 + (i % 7);
            arr[idx + 1] = ry;
            arr[idx + 4] = ry + 0.95;
          }
        }
        attr.needsUpdate = true;
      }
    },
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
