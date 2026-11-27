import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';
import { WHEEL_RADIUS } from '../sim/physics';

export interface KTM390Rig {
  root: THREE.Group;
  leanPivot: THREE.Group;
  chassisGroup: THREE.Group;
  steeringPivot: THREE.Group;
  frontForkLower: THREE.Group;
  frontWheel: THREE.Group;
  rearSwingarmPivot: THREE.Group;
  rearWheel: THREE.Group;
  chainMesh: THREE.InstancedMesh;
  riderGroup: THREE.Group;
  riderHelmet: THREE.Group;
  headlightBeam: THREE.SpotLight;
  headlightTarget: THREE.Object3D;
  headlightDrlMat: THREE.MeshStandardMaterial;
  tailLightMat: THREE.MeshStandardMaterial;
  contactShadow: THREE.Mesh;
  firstPersonAnchor: THREE.Object3D;
  updateFromSim: (params: {
    x: number;
    y: number;
    z: number;
    heading: number;
    leanAngle: number;
    pitchAngle: number;
    steerAngle: number;
    frontCompression: number;
    rearCompression: number;
    wheelRotation: number;
    braking: boolean;
    headlightOn: boolean;
    firstPerson: boolean;
  }) => void;
  dispose: () => void;
}

export function buildKTM390Model(textures: ProceduralTextureSet, isSoftwareGl: boolean): KTM390Rig {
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

  // Calibrated PBR Material Library (varied roughness >= 0.25 across adjacent parts)
  const ktmOrangePaint = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xff5500,
      roughness: 0.22,
      metalness: 0.15,
      clearcoat: 0.95,
      clearcoatRoughness: 0.1,
    })
  );

  const ktmTankShroudMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.tankDecalMap,
      roughness: 0.25,
      metalness: 0.12,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    })
  );

  const trellisOrangeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff5a00,
      roughness: 0.34,
      metalness: 0.48,
    })
  );

  const matteBlackPlastic = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x161920,
      roughness: 0.78,
      metalness: 0.08,
    })
  );

  const engineDarkMetal = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x262a33,
      roughness: 0.52,
      metalness: 0.72,
    })
  );

  const bronzeEngineCover = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9c7448,
      roughness: 0.32,
      metalness: 0.85,
    })
  );

  const brushedAlloyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.28,
      metalness: 0.88,
    })
  );

  const goldForkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd99b38,
      roughness: 0.22,
      metalness: 0.9,
    })
  );

  const chromeForkInner = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.1,
      metalness: 0.98,
    })
  );

  const tireRubberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x17191d,
      roughness: 0.88,
      metalness: 0.04,
      bumpMap: textures.tireTreadMap,
      bumpScale: 0.015,
    })
  );

  const brakeDiscMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.brakeDiscMap,
      roughness: 0.3,
      metalness: 0.85,
    })
  );

  const seatFabricMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.9,
      metalness: 0.02,
    })
  );

  const riderSuitMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e222b,
      roughness: 0.76,
      metalness: 0.08,
    })
  );

  const helmetVisorMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x090d14,
      roughness: 0.06,
      metalness: 0.3,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    })
  );

  const headlightDrlMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xe0f2fe,
      emissiveIntensity: 2.0,
      roughness: 0.15,
    })
  );

  const tailLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xef4444,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    })
  );

  const tftMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.tftDashMap,
      emissive: 0xff7a33,
      emissiveMap: textures.tftDashMap,
      emissiveIntensity: 0.7,
      roughness: 0.2,
    })
  );

  const root = new THREE.Group();
  const leanPivot = new THREE.Group();
  const chassisGroup = new THREE.Group();
  root.add(leanPivot);
  leanPivot.add(chassisGroup);

  // Soft contact shadow grounded under bike
  const shadowGeo = trackGeo(new THREE.PlaneGeometry(1.3, 2.5));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    })
  );
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.set(0, 0.015, 0);
  root.add(contactShadow);

  const enableShadows = (obj: THREE.Object3D) => {
    if (!isSoftwareGl) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  };

  // Helper to build a detailed 17" wheel with tire, orange rim, 10 spokes, and brake disc
  const buildWheel = (tireWidth: number, isFront: boolean): THREE.Group => {
    const wheel = new THREE.Group();
    const rimRadius = 0.215;
    const tubeRadius = WHEEL_RADIUS - rimRadius; // ~0.09

    // Tire carcass (outer radius calibrated to exact WHEEL_RADIUS = 0.305m)
    const tireGeo = trackGeo(new THREE.TorusGeometry(rimRadius + tubeRadius * 0.28, tubeRadius * 0.72, 16, 36));
    tireGeo.rotateY(Math.PI / 2);
    tireGeo.scale(tireWidth / (tubeRadius * 1.44), 1, 1);
    const tire = new THREE.Mesh(tireGeo, tireRubberMat);
    enableShadows(tire);
    wheel.add(tire);

    // KTM Orange alloy outer rim lip
    const rimGeo = trackGeo(new THREE.CylinderGeometry(rimRadius, rimRadius, tireWidth * 0.72, 28, 1, true));
    rimGeo.rotateZ(Math.PI / 2);
    const rim = new THREE.Mesh(rimGeo, ktmOrangePaint);
    wheel.add(rim);

    // Rim lip rings
    const lipGeo = trackGeo(new THREE.TorusGeometry(rimRadius, 0.014, 8, 28));
    lipGeo.rotateY(Math.PI / 2);
    const lipL = new THREE.Mesh(lipGeo, ktmOrangePaint);
    lipL.position.x = -tireWidth * 0.34;
    const lipR = new THREE.Mesh(lipGeo, ktmOrangePaint);
    lipR.position.x = tireWidth * 0.34;
    wheel.add(lipL, lipR);

    // Hub
    const hubGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.055, tireWidth * 0.85, 16));
    hubGeo.rotateZ(Math.PI / 2);
    const hub = new THREE.Mesh(hubGeo, matteBlackPlastic);
    wheel.add(hub);

    // 10 Y-Spokes (5 pairs)
    const spokeGeo = trackGeo(new THREE.BoxGeometry(0.018, rimRadius - 0.045, 0.016));
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      const spoke = new THREE.Mesh(spokeGeo, ktmOrangePaint);
      const midR = 0.045 + (rimRadius - 0.045) * 0.5;
      spoke.position.set(0, Math.cos(ang) * midR, Math.sin(ang) * midR);
      spoke.rotation.x = ang + (i % 2 === 0 ? 0.14 : -0.14);
      wheel.add(spoke);
    }

    // Drilled Brake Disc (320mm front left, 230mm rear right)
    const discRadius = isFront ? 0.155 : 0.115;
    const discGeo = trackGeo(new THREE.RingGeometry(0.058, discRadius, 28));
    discGeo.rotateY(Math.PI / 2);
    const discMat2Side = brakeDiscMat.clone();
    discMat2Side.side = THREE.DoubleSide;
    materials.push(discMat2Side);
    const disc = new THREE.Mesh(discGeo, discMat2Side);
    disc.position.x = isFront ? -tireWidth * 0.44 : tireWidth * 0.44;
    wheel.add(disc);

    // Rear Sprocket on left side
    if (!isFront) {
      const sprocketGeo = trackGeo(new THREE.CylinderGeometry(0.118, 0.118, 0.012, 24));
      sprocketGeo.rotateZ(Math.PI / 2);
      const sprocket = new THREE.Mesh(sprocketGeo, engineDarkMetal);
      sprocket.position.x = -tireWidth * 0.46;
      wheel.add(sprocket);
    }

    return wheel;
  };

  // =========================================================================
  // 1. CHASSIS: TRELLIS FRAME, ENGINE BLOCK, EXHAUST, TANK & TAIL
  // =========================================================================
  const addStrut = (p1: THREE.Vector3, p2: THREE.Vector3, radius: number, mat: THREE.Material) => {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    const geo = trackGeo(new THREE.CylinderGeometry(radius, radius, len, 8));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(p1).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    enableShadows(mesh);
    chassisGroup.add(mesh);
  };

  // Signature KTM Orange Trellis Frame (both left and right sides)
  const headTop = new THREE.Vector3(0, 0.87, -0.44);
  const headBot = new THREE.Vector3(0, 0.72, -0.48);
  for (const side of [-1, 1]) {
    const xOut = side * 0.135;
    const xPivot = side * 0.125;
    const xRear = side * 0.11;
    const pTopMid = new THREE.Vector3(xOut, 0.77, -0.14);
    const pSwingPivot = new THREE.Vector3(xPivot, 0.44, 0.09);
    const pMidLow = new THREE.Vector3(xOut, 0.53, -0.24);
    const pSeatFront = new THREE.Vector3(xRear, 0.75, 0.14);
    const pTailTip = new THREE.Vector3(xRear * 0.75, 0.92, 0.65);
    const pSubMid = new THREE.Vector3(xRear, 0.68, 0.34);

    // Main orange trellis tubes
    addStrut(headTop, pTopMid, 0.017, trellisOrangeMat);
    addStrut(headBot, pMidLow, 0.017, trellisOrangeMat);
    addStrut(pTopMid, pMidLow, 0.014, trellisOrangeMat);
    addStrut(pTopMid, pSeatFront, 0.017, trellisOrangeMat);
    addStrut(pMidLow, pSwingPivot, 0.017, trellisOrangeMat);
    addStrut(pTopMid, pSwingPivot, 0.015, trellisOrangeMat);
    addStrut(pSeatFront, pSwingPivot, 0.016, trellisOrangeMat);
    // Subframe trellis
    addStrut(pSeatFront, pTailTip, 0.014, matteBlackPlastic);
    addStrut(pSwingPivot, pSubMid, 0.014, matteBlackPlastic);
    addStrut(pSubMid, pTailTip, 0.012, matteBlackPlastic);
  }

  // 373cc Single-Cylinder Engine Block & Crankcase
  const crankcaseGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.24, 0.32));
  const crankcase = new THREE.Mesh(crankcaseGeo, engineDarkMetal);
  crankcase.position.set(0, 0.38, -0.11);
  enableShadows(crankcase);
  chassisGroup.add(crankcase);

  const cylinderGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.24, 0.17));
  const cylinder = new THREE.Mesh(cylinderGeo, engineDarkMetal);
  cylinder.position.set(0, 0.56, -0.16);
  cylinder.rotation.x = 0.22;
  enableShadows(cylinder);
  chassisGroup.add(cylinder);

  // Bronze clutch & stator covers
  const coverGeo = trackGeo(new THREE.CylinderGeometry(0.09, 0.095, 0.04, 16));
  coverGeo.rotateZ(Math.PI / 2);
  const clutchCover = new THREE.Mesh(coverGeo, bronzeEngineCover);
  clutchCover.position.set(0.135, 0.37, -0.08);
  const statorCover = new THREE.Mesh(coverGeo, bronzeEngineCover);
  statorCover.position.set(-0.135, 0.37, -0.14);
  chassisGroup.add(clutchCover, statorCover);

  // Belly pan / lower engine cowl
  const bellyGeo = trackGeo(new THREE.BoxGeometry(0.21, 0.11, 0.42));
  const bellyPan = new THREE.Mesh(bellyGeo, matteBlackPlastic);
  bellyPan.position.set(0, 0.24, -0.15);
  bellyPan.rotation.x = -0.1;
  chassisGroup.add(bellyPan);

  // Radiator + shroud
  const radGeo = trackGeo(new THREE.BoxGeometry(0.27, 0.22, 0.05));
  const rad = new THREE.Mesh(radGeo, engineDarkMetal);
  rad.position.set(0, 0.56, -0.37);
  rad.rotation.x = 0.28;
  chassisGroup.add(rad);

  // Sweeping Exhaust Header & Upswept Titanium Muffler (right side)
  const headerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.03, 0.62, -0.25),
    new THREE.Vector3(0.08, 0.45, -0.34),
    new THREE.Vector3(0.08, 0.22, -0.18),
    new THREE.Vector3(0.12, 0.23, 0.12),
    new THREE.Vector3(0.17, 0.32, 0.32),
  ]);
  const headerGeo = trackGeo(new THREE.TubeGeometry(headerCurve, 24, 0.021, 10, false));
  const headerMesh = new THREE.Mesh(headerGeo, bronzeEngineCover);
  enableShadows(headerMesh);
  chassisGroup.add(headerMesh);

  const mufflerGeo = trackGeo(new THREE.CylinderGeometry(0.048, 0.038, 0.38, 14));
  mufflerGeo.rotateX(Math.PI / 2 - 0.36);
  const muffler = new THREE.Mesh(mufflerGeo, brushedAlloyMat);
  muffler.position.set(0.185, 0.43, 0.47);
  enableShadows(muffler);
  chassisGroup.add(muffler);

  const mufflerTipGeo = trackGeo(new THREE.CylinderGeometry(0.046, 0.049, 0.07, 14));
  mufflerTipGeo.rotateX(Math.PI / 2 - 0.36);
  const mufflerTip = new THREE.Mesh(mufflerTipGeo, matteBlackPlastic);
  mufflerTip.position.set(0.185, 0.5, 0.64);
  chassisGroup.add(mufflerTip);

  // Sculpted Fuel Tank (ExtrudeGeometry side profile)
  const tankShape = new THREE.Shape();
  tankShape.moveTo(-0.34, 0.72);
  tankShape.quadraticCurveTo(-0.26, 0.99, -0.05, 1.0);
  tankShape.quadraticCurveTo(0.11, 0.98, 0.17, 0.8);
  tankShape.lineTo(0.1, 0.74);
  tankShape.lineTo(-0.34, 0.72);

  const tankGeo = trackGeo(
    new THREE.ExtrudeGeometry(tankShape, {
      steps: 2,
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.035,
      bevelSegments: 3,
    })
  );
  // Rotate so X->Z (length) and center laterally
  tankGeo.translate(0, 0, -0.12);
  tankGeo.rotateY(-Math.PI / 2);
  const tankMesh = new THREE.Mesh(tankGeo, ktmOrangePaint);
  enableShadows(tankMesh);
  chassisGroup.add(tankMesh);

  // Sharp forward-swept KTM Duke Tank Shrouds with '390 DUKE' graphics
  const shroudShape = new THREE.Shape();
  shroudShape.moveTo(-0.48, 0.64);
  shroudShape.lineTo(-0.24, 0.9);
  shroudShape.lineTo(-0.02, 0.84);
  shroudShape.lineTo(-0.18, 0.6);
  shroudShape.closePath();

  const shroudGeo = trackGeo(
    new THREE.ExtrudeGeometry(shroudShape, {
      steps: 1,
      depth: 0.025,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 2,
    })
  );
  shroudGeo.rotateY(-Math.PI / 2);

  const shroudL = new THREE.Mesh(shroudGeo, ktmTankShroudMat);
  shroudL.position.x = -0.15;
  const shroudR = new THREE.Mesh(shroudGeo, ktmTankShroudMat);
  shroudR.position.x = 0.175;
  enableShadows(shroudL);
  enableShadows(shroudR);
  chassisGroup.add(shroudL, shroudR);

  // Fuel cap
  const capGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.045, 0.018, 16));
  const fuelCap = new THREE.Mesh(capGeo, brushedAlloyMat);
  fuelCap.position.set(0, 1.03, -0.15);
  chassisGroup.add(fuelCap);

  // Split Sport Rider Seat & Pillion Seat
  const riderSeatGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.075, 0.34));
  const riderSeat = new THREE.Mesh(riderSeatGeo, seatFabricMat);
  riderSeat.position.set(0, 0.81, 0.25);
  riderSeat.rotation.x = 0.12;
  enableShadows(riderSeat);
  chassisGroup.add(riderSeat);

  const pillionSeatGeo = trackGeo(new THREE.BoxGeometry(0.19, 0.07, 0.24));
  const pillionSeat = new THREE.Mesh(pillionSeatGeo, seatFabricMat);
  pillionSeat.position.set(0, 0.93, 0.56);
  pillionSeat.rotation.x = 0.22;
  chassisGroup.add(pillionSeat);

  // Tail Cowl & LED Taillight + Tail Tidy
  const tailCowlGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.09, 0.35));
  const tailCowl = new THREE.Mesh(tailCowlGeo, ktmOrangePaint);
  tailCowl.position.set(0, 0.88, 0.56);
  tailCowl.rotation.x = 0.26;
  chassisGroup.add(tailCowl);

  const tailLightGeo = trackGeo(new THREE.BoxGeometry(0.15, 0.04, 0.035));
  const tailLight = new THREE.Mesh(tailLightGeo, tailLightMat);
  tailLight.position.set(0, 0.92, 0.74);
  chassisGroup.add(tailLight);

  const fenderRearGeo = trackGeo(new THREE.BoxGeometry(0.05, 0.24, 0.02));
  const tailTidy = new THREE.Mesh(fenderRearGeo, matteBlackPlastic);
  tailTidy.position.set(0, 0.78, 0.8);
  tailTidy.rotation.x = -0.55;
  chassisGroup.add(tailTidy);

  // =========================================================================
  // 2. FRONT STEERING ASSEMBLY: USD FORKS, WHEEL, SPLIT HEADLIGHT, BARS, TFT
  // =========================================================================
  const steeringPivot = new THREE.Group();
  steeringPivot.position.set(0, 0.88, -0.46);
  steeringPivot.rotation.x = 0.41; // 23.5° rake
  chassisGroup.add(steeringPivot);

  // Steering stem & triple clamps
  const clampGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.026, 0.09));
  const topClamp = new THREE.Mesh(clampGeo, brushedAlloyMat);
  topClamp.position.set(0, 0.07, 0);
  const botClamp = new THREE.Mesh(clampGeo, matteBlackPlastic);
  botClamp.position.set(0, -0.14, 0);
  steeringPivot.add(topClamp, botClamp);

  // Upper WP Apex USD Fork Tubes
  const upperForkGeo = trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 12));
  const upperForkL = new THREE.Mesh(upperForkGeo, goldForkMat);
  upperForkL.position.set(-0.095, -0.1, 0);
  const upperForkR = new THREE.Mesh(upperForkGeo, goldForkMat);
  upperForkR.position.set(0.095, -0.1, 0);
  steeringPivot.add(upperForkL, upperForkR);

  // Lower Fork Sliders + Front Fender + Front Wheel (slides along fork axis for suspension!)
  const frontForkLower = new THREE.Group();
  frontForkLower.position.set(0, -0.40, 0);
  steeringPivot.add(frontForkLower);

  const lowerForkGeo = trackGeo(new THREE.CylinderGeometry(0.019, 0.019, 0.34, 12));
  const lowerForkL = new THREE.Mesh(lowerForkGeo, chromeForkInner);
  lowerForkL.position.set(-0.095, 0.02, 0);
  const lowerForkR = new THREE.Mesh(lowerForkGeo, chromeForkInner);
  lowerForkR.position.set(0.095, 0.02, 0);
  frontForkLower.add(lowerForkL, lowerForkR);

  // Front Fender (orange & black)
  const fFenderGeo = trackGeo(new THREE.CylinderGeometry(0.34, 0.34, 0.14, 16, 1, true, -0.7, 1.4));
  fFenderGeo.rotateZ(Math.PI / 2);
  const fFender = new THREE.Mesh(fFenderGeo, ktmOrangePaint);
  fFender.position.set(0, -0.16, 0);
  fFender.rotation.x = -0.35;
  frontForkLower.add(fFender);

  // Front Brake Caliper (radial ByBre)
  const caliperGeo = trackGeo(new THREE.BoxGeometry(0.045, 0.09, 0.065));
  const frontCaliper = new THREE.Mesh(caliperGeo, engineDarkMetal);
  frontCaliper.position.set(-0.08, -0.16, 0.12);
  frontForkLower.add(frontCaliper);

  // Front Wheel
  const frontWheel = buildWheel(0.115, true);
  frontWheel.position.set(0, -0.22, 0);
  frontForkLower.add(frontWheel);

  // Aggressive KTM Split LED Headlight Mask + Dual DRLs
  const headlightGroup = new THREE.Group();
  headlightGroup.position.set(0, -0.05, -0.14);
  headlightGroup.rotation.x = -0.38;
  steeringPivot.add(headlightGroup);

  const maskGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.21, 0.11));
  const maskMesh = new THREE.Mesh(maskGeo, matteBlackPlastic);
  headlightGroup.add(maskMesh);

  // Signature split orange cheek cowls
  const cheekGeo = trackGeo(new THREE.BoxGeometry(0.045, 0.19, 0.12));
  const cheekL = new THREE.Mesh(cheekGeo, ktmOrangePaint);
  cheekL.position.set(-0.11, 0, 0.01);
  cheekL.rotation.z = 0.16;
  const cheekR = new THREE.Mesh(cheekGeo, ktmOrangePaint);
  cheekR.position.set(0.11, 0, 0.01);
  cheekR.rotation.z = -0.16;
  headlightGroup.add(cheekL, cheekR);

  // Split DRL light blades
  const drlGeo = trackGeo(new THREE.BoxGeometry(0.02, 0.17, 0.02));
  const drlL = new THREE.Mesh(drlGeo, headlightDrlMat);
  drlL.position.set(-0.085, 0.01, -0.055);
  drlL.rotation.z = 0.18;
  const drlR = new THREE.Mesh(drlGeo, headlightDrlMat);
  drlR.position.set(0.085, 0.01, -0.055);
  drlR.rotation.z = -0.18;
  // Center projector pods
  const lensGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.065, 0.025));
  const lensL = new THREE.Mesh(lensGeo, headlightDrlMat);
  lensL.position.set(-0.042, 0, -0.052);
  const lensR = new THREE.Mesh(lensGeo, headlightDrlMat);
  lensR.position.set(0.042, 0, -0.052);
  headlightGroup.add(drlL, drlR, lensL, lensR);

  // Real SpotLight beam for Night/Sunset/Rain
  const headlightBeam = new THREE.SpotLight(0xeef6ff, 0, 68, Math.PI / 5, 0.45, 1.4);
  headlightBeam.position.set(0, 0, -0.08);
  const headlightTarget = new THREE.Object3D();
  headlightTarget.position.set(0, -1.8, -22);
  headlightGroup.add(headlightBeam, headlightTarget);
  headlightBeam.target = headlightTarget;

  // Tapered Handlebars, Grips, Mirrors & TFT Dash
  const barGeo = trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.72, 10));
  barGeo.rotateZ(Math.PI / 2);
  const handlebar = new THREE.Mesh(barGeo, matteBlackPlastic);
  handlebar.position.set(0, 0.13, 0.02);
  steeringPivot.add(handlebar);

  const gripGeo = trackGeo(new THREE.CylinderGeometry(0.019, 0.019, 0.13, 10));
  gripGeo.rotateZ(Math.PI / 2);
  const gripL = new THREE.Mesh(gripGeo, ktmOrangePaint);
  gripL.position.set(-0.31, 0.13, 0.02);
  const gripR = new THREE.Mesh(gripGeo, ktmOrangePaint);
  gripR.position.set(0.31, 0.13, 0.02);
  steeringPivot.add(gripL, gripR);

  // Mirrors
  const stalkGeo = trackGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.15, 6));
  const mirrorHeadGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.06, 0.018));
  for (const side of [-1, 1]) {
    const stalk = new THREE.Mesh(stalkGeo, matteBlackPlastic);
    stalk.position.set(side * 0.24, 0.2, 0.01);
    stalk.rotation.z = -side * 0.45;
    const mHead = new THREE.Mesh(mirrorHeadGeo, matteBlackPlastic);
    mHead.position.set(side * 0.3, 0.27, 0.01);
    mHead.rotation.y = side * 0.2;
    steeringPivot.add(stalk, mHead);
  }

  // Glowing 5-inch TFT Dash on top clamp
  const tftBezelGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.08, 0.02));
  const tftBezel = new THREE.Mesh(tftBezelGeo, matteBlackPlastic);
  tftBezel.position.set(0, 0.14, -0.07);
  tftBezel.rotation.x = -0.65;
  steeringPivot.add(tftBezel);

  const tftScreenGeo = trackGeo(new THREE.PlaneGeometry(0.125, 0.068));
  const tftScreen = new THREE.Mesh(tftScreenGeo, tftMat);
  tftScreen.position.set(0, 0.148, -0.062);
  tftScreen.rotation.x = -0.65;
  steeringPivot.add(tftScreen);

  // =========================================================================
  // 3. REAR SWINGARM, MONOSHOCK, REAR WHEEL & ANIMATED CHAIN
  // =========================================================================
  const rearSwingarmPivot = new THREE.Group();
  rearSwingarmPivot.position.set(0, 0.44, 0.09);
  chassisGroup.add(rearSwingarmPivot);

  const armGeo = trackGeo(new THREE.BoxGeometry(0.036, 0.065, 0.62));
  const armL = new THREE.Mesh(armGeo, brushedAlloyMat);
  armL.position.set(-0.125, -0.06, 0.3);
  armL.rotation.x = 0.18;
  const armR = new THREE.Mesh(armGeo, brushedAlloyMat);
  armR.position.set(0.125, -0.06, 0.3);
  armR.rotation.x = 0.18;
  enableShadows(armL);
  enableShadows(armR);
  rearSwingarmPivot.add(armL, armR);

  // Orange WP Rear Monoshock Coilover
  const shockGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.24, 12));
  const shock = new THREE.Mesh(shockGeo, ktmOrangePaint);
  shock.position.set(0, 0.09, 0.11);
  shock.rotation.x = 0.52;
  rearSwingarmPivot.add(shock);

  const rearWheel = buildWheel(0.155, false);
  rearWheel.position.set(0, -0.135, 0.6);
  rearSwingarmPivot.add(rearWheel);

  // Instanced Chain Links running along left side of swingarm
  const linkGeo = trackGeo(new THREE.BoxGeometry(0.012, 0.016, 0.026));
  const chainCount = 26;
  const chainMesh = new THREE.InstancedMesh(linkGeo, engineDarkMetal, chainCount);
  chainMesh.frustumCulled = false;
  rearSwingarmPivot.add(chainMesh);

  // =========================================================================
  // 4. RIDER MODEL WEARING FULL-FACE HELMET
  // =========================================================================
  const riderGroup = new THREE.Group();
  chassisGroup.add(riderGroup);

  // Pelvis / Hips on rider seat
  const pelvisGeo = trackGeo(new THREE.BoxGeometry(0.27, 0.14, 0.23));
  const pelvis = new THREE.Mesh(pelvisGeo, riderSuitMat);
  pelvis.position.set(0, 0.91, 0.25);
  enableShadows(pelvis);
  riderGroup.add(pelvis);

  // Sculpted Armored Torso leaning forward in sporty streetfighter stance
  const torsoGeo = trackGeo(new THREE.CylinderGeometry(0.165, 0.135, 0.44, 14));
  torsoGeo.scale(1.15, 1, 0.72);
  const torso = new THREE.Mesh(torsoGeo, riderSuitMat);
  torso.position.set(0, 1.15, 0.11);
  torso.rotation.x = -0.46;
  enableShadows(torso);
  riderGroup.add(torso);

  // Shoulders & Aero Racing Speed Hump
  const shoulderGeo = trackGeo(new THREE.CapsuleGeometry(0.068, 0.25, 6, 10));
  shoulderGeo.rotateZ(Math.PI / 2);
  const shoulders = new THREE.Mesh(shoulderGeo, riderSuitMat);
  shoulders.position.set(0, 1.32, 0.02);
  riderGroup.add(shoulders);

  const humpGeo = trackGeo(new THREE.ConeGeometry(0.075, 0.26, 8));
  const aeroHump = new THREE.Mesh(humpGeo, ktmOrangePaint);
  aeroHump.position.set(0, 1.24, 0.165);
  aeroHump.rotation.x = -0.46 + Math.PI;
  riderGroup.add(aeroHump);

  // Legs (thighs + shins + boots) gripping tank & resting on rearsets
  const thighGeo = trackGeo(new THREE.CapsuleGeometry(0.068, 0.26, 6, 10));
  const shinGeo = trackGeo(new THREE.CapsuleGeometry(0.056, 0.28, 6, 10));
  const bootGeo = trackGeo(new THREE.BoxGeometry(0.085, 0.08, 0.21));

  for (const side of [-1, 1]) {
    const thigh = new THREE.Mesh(thighGeo, riderSuitMat);
    thigh.position.set(side * 0.16, 0.79, 0.07);
    thigh.rotation.x = 1.05;
    thigh.rotation.z = -side * 0.14;
    enableShadows(thigh);

    const shin = new THREE.Mesh(shinGeo, riderSuitMat);
    shin.position.set(side * 0.18, 0.54, 0.01);
    shin.rotation.x = -0.35;
    enableShadows(shin);

    const boot = new THREE.Mesh(bootGeo, matteBlackPlastic);
    boot.position.set(side * 0.18, 0.34, 0.1);
    riderGroup.add(thigh, shin, boot);
  }

  // Arms reaching forward to handlebars
  const armSegGeo = trackGeo(new THREE.CapsuleGeometry(0.046, 0.26, 6, 10));
  const gloveGeo = trackGeo(new THREE.BoxGeometry(0.065, 0.055, 0.095));
  for (const side of [-1, 1]) {
    const upperArm = new THREE.Mesh(armSegGeo, riderSuitMat);
    upperArm.position.set(side * 0.21, 1.24, -0.07);
    upperArm.rotation.x = 1.05;
    upperArm.rotation.z = side * 0.24;

    const forearm = new THREE.Mesh(armSegGeo, riderSuitMat);
    forearm.position.set(side * 0.27, 1.07, -0.25);
    forearm.rotation.x = 1.28;
    forearm.rotation.z = side * 0.12;

    const glove = new THREE.Mesh(gloveGeo, ktmOrangePaint);
    glove.position.set(side * 0.3, 1.0, -0.4);

    riderGroup.add(upperArm, forearm, glove);
  }

  // Aerodynamic Full-Face Motorcycle Helmet
  const riderHelmet = new THREE.Group();
  riderHelmet.position.set(0, 1.46, -0.04);
  riderGroup.add(riderHelmet);

  const shellGeo = trackGeo(new THREE.SphereGeometry(0.142, 20, 16));
  shellGeo.scale(0.92, 1.02, 1.12);
  const helmetShell = new THREE.Mesh(shellGeo, ktmOrangePaint);
  enableShadows(helmetShell);
  riderHelmet.add(helmetShell);

  // Chin bar & aero rear spoiler
  const chinGeo = trackGeo(new THREE.BoxGeometry(0.17, 0.09, 0.14));
  const chinBar = new THREE.Mesh(chinGeo, matteBlackPlastic);
  chinBar.position.set(0, -0.05, -0.09);
  const spoilerGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.04, 0.12));
  const aeroSpoiler = new THREE.Mesh(spoilerGeo, matteBlackPlastic);
  aeroSpoiler.position.set(0, 0.05, 0.12);
  aeroSpoiler.rotation.x = -0.35;

  // Glossy dark tinted visor
  const visorGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.085, 18, 1, true, -0.85, 1.7));
  visorGeo.rotateY(Math.PI);
  const visor = new THREE.Mesh(visorGeo, helmetVisorMat);
  visor.position.set(0, 0.005, -0.025);
  riderHelmet.add(chinBar, aeroSpoiler, visor);

  // First-person rider eye anchor framing handlebars, mirrors, and TFT dash
  const firstPersonAnchor = new THREE.Object3D();
  firstPersonAnchor.position.set(0, 1.32, -0.02);
  chassisGroup.add(firstPersonAnchor);

  // Reusable math objects for chain update (zero GC in render loop)
  const _chainDummy = new THREE.Object3D();
  const _chainAxis = new THREE.Vector3(0, 0, 1);

  return {
    root,
    leanPivot,
    chassisGroup,
    steeringPivot,
    frontForkLower,
    frontWheel,
    rearSwingarmPivot,
    rearWheel,
    chainMesh,
    riderGroup,
    riderHelmet,
    headlightBeam,
    headlightTarget,
    headlightDrlMat,
    tailLightMat,
    contactShadow,
    firstPersonAnchor,
    updateFromSim: ({
      x,
      y,
      z,
      heading,
      leanAngle,
      pitchAngle,
      steerAngle,
      frontCompression,
      rearCompression,
      wheelRotation,
      braking,
      headlightOn,
      firstPerson,
    }) => {
      root.position.set(x, y, z);
      root.rotation.y = heading;

      leanPivot.rotation.z = leanAngle;
      // Subtle rider body-english leaning slightly further into corners
      riderGroup.rotation.z = leanAngle * 0.18;

      chassisGroup.rotation.x = pitchAngle;
      chassisGroup.position.y = -(frontCompression + rearCompression) * 0.35;

      // Steer & fork compression
      steeringPivot.rotation.y = steerAngle;
      frontForkLower.position.y = -0.40 + frontCompression;

      // Rear swingarm articulation
      rearSwingarmPivot.rotation.x = rearCompression * 1.45;

      // Spin wheels forward (-X rotation moves top forward toward -Z)
      frontWheel.rotation.x = -wheelRotation;
      rearWheel.rotation.x = -wheelRotation;

      // Animate chain links orbiting front-sprocket <-> rear-sprocket loop
      const chainPhase = (wheelRotation * 0.118) % 1;
      const halfLoopLen = 0.56;
      const topR = 0.085;
      for (let i = 0; i < chainCount; i++) {
        const t = ((i / chainCount) + chainPhase + 1) % 1;
        let cz: number;
        let cy: number;
        let rotX = 0;
        if (t < 0.45) {
          const u = t / 0.45;
          cz = 0.06 + u * halfLoopLen;
          cy = -0.055;
        } else if (t < 0.5) {
          const u = (t - 0.45) / 0.05;
          const a = Math.PI / 2 - u * Math.PI;
          cz = 0.62 + Math.cos(a) * topR;
          cy = -0.14 + Math.sin(a) * topR;
          rotX = -a;
        } else if (t < 0.95) {
          const u = (t - 0.5) / 0.45;
          cz = 0.62 - u * halfLoopLen;
          cy = -0.225;
        } else {
          const u = (t - 0.95) / 0.05;
          const a = -Math.PI / 2 - u * Math.PI;
          cz = 0.06 + Math.cos(a) * 0.065;
          cy = -0.14 + Math.sin(a) * 0.065;
          rotX = -a;
        }
        _chainDummy.position.set(-0.082, cy, cz);
        _chainDummy.rotation.set(rotX, 0, 0);
        _chainDummy.updateMatrix();
        chainMesh.setMatrixAt(i, _chainDummy.matrix);
      }
      chainMesh.instanceMatrix.needsUpdate = true;

      // Dynamic Headlight & Brake Taillight
      headlightBeam.intensity = headlightOn ? 28 : 0;
      headlightDrlMat.emissiveIntensity = headlightOn ? 3.2 : 1.5;
      tailLightMat.emissiveIntensity = braking ? 4.8 : headlightOn ? 1.4 : 0.85;

      // Hide helmet & torso head in 1st-person rider view so camera has unobstructed cockpit view
      riderHelmet.visible = !firstPerson;
      riderGroup.visible = !firstPerson;
      // Keep contact shadow flat on ground even as bike leans
      contactShadow.scale.x = 1 + Math.abs(leanAngle) * 0.4;
    },
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
