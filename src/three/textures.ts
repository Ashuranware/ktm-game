import * as THREE from 'three';

export interface ProceduralTextureSet {
  asphaltMap: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  tankDecalMap: THREE.CanvasTexture;
  brakeDiscMap: THREE.CanvasTexture;
  tireTreadMap: THREE.CanvasTexture;
  buildingFacadeMap: THREE.CanvasTexture;
  buildingEmissiveMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  tftDashMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const created: THREE.Texture[] = [];

  const registerColor = (canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = maxAnisotropy;
    created.push(tex);
    return tex;
  };

  const registerData = (canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = maxAnisotropy;
    created.push(tex);
    return tex;
  };

  // 1. Asphalt Road Texture (2-lane per direction highway strip)
  const [asphaltCanvas, actx] = makeCanvas(512, 512);
  actx.fillStyle = '#252830';
  actx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16000; i++) {
    const x = (i * 73) % 512;
    const y = (i * 197 + Math.floor(i / 512) * 31) % 512;
    const v = 30 + (i % 24);
    actx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    actx.fillRect(x, y, 2, 2);
  }
  // Subtle tire wear tracks in lanes
  actx.fillStyle = 'rgba(12, 14, 18, 0.25)';
  actx.fillRect(90, 0, 52, 512);
  actx.fillRect(370, 0, 52, 512);
  // Crisp outer white edge lines
  actx.fillStyle = '#e2e8f0';
  actx.fillRect(14, 0, 8, 512);
  actx.fillRect(490, 0, 8, 512);
  // Double amber center divider
  actx.fillStyle = '#f59e0b';
  actx.fillRect(247, 0, 6, 512);
  actx.fillRect(259, 0, 6, 512);
  // Dashed lane lines
  actx.fillStyle = '#cbd5e1';
  for (let y = 16; y < 512; y += 96) {
    actx.fillRect(128, y, 6, 48);
    actx.fillRect(378, y, 6, 48);
  }
  const asphaltMap = registerColor(asphaltCanvas, 1, 1);

  // Asphalt bump grain
  const [bumpCanvas, bctx] = makeCanvas(256, 256);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 11000; i++) {
    const x = (i * 61) % 256;
    const y = (i * 139) % 256;
    const g = 95 + (i % 65);
    bctx.fillStyle = `rgb(${g},${g},${g})`;
    bctx.fillRect(x, y, 2, 2);
  }
  const asphaltBump = registerData(bumpCanvas, 1, 1);

  // 2. KTM 390 Duke Tank Shroud Graphics Texture
  const [tankCanvas, tctx] = makeCanvas(512, 256);
  tctx.fillStyle = '#ff5500';
  tctx.fillRect(0, 0, 512, 256);
  // Sharp black & white geometric Duke accent slashes
  tctx.fillStyle = '#11141a';
  tctx.beginPath();
  tctx.moveTo(0, 140);
  tctx.lineTo(290, 40);
  tctx.lineTo(512, 95);
  tctx.lineTo(512, 256);
  tctx.lineTo(0, 256);
  tctx.closePath();
  tctx.fill();

  tctx.fillStyle = '#f8fafc';
  tctx.beginPath();
  tctx.moveTo(40, 128);
  tctx.lineTo(270, 52);
  tctx.lineTo(285, 68);
  tctx.lineTo(55, 144);
  tctx.closePath();
  tctx.fill();

  tctx.fillStyle = '#ffffff';
  tctx.font = 'bold 64px sans-serif';
  tctx.fillText('390', 220, 185);
  tctx.fillStyle = '#ff5500';
  tctx.font = 'bold 26px sans-serif';
  tctx.fillText('DUKE', 345, 185);
  const tankDecalMap = registerColor(tankCanvas, 1, 1);

  // 3. Drilled Brake Rotor Texture
  const [discCanvas, dctx] = makeCanvas(256, 256);
  dctx.fillStyle = '#9ca3af';
  dctx.fillRect(0, 0, 256, 256);
  // Concentric brushed machining rings
  for (let r = 64; r < 126; r += 3) {
    dctx.strokeStyle = r % 6 === 0 ? '#d1d5db' : '#6b7280';
    dctx.lineWidth = 1.5;
    dctx.beginPath();
    dctx.arc(128, 128, r, 0, Math.PI * 2);
    dctx.stroke();
  }
  // Cooling holes
  dctx.fillStyle = '#1f2937';
  for (let a = 0; a < 18; a++) {
    const ang = (a / 18) * Math.PI * 2;
    for (let r = 82; r <= 114; r += 16) {
      const hx = 128 + Math.cos(ang + r * 0.015) * r;
      const hy = 128 + Math.sin(ang + r * 0.015) * r;
      dctx.beginPath();
      dctx.arc(hx, hy, 3.5, 0, Math.PI * 2);
      dctx.fill();
    }
  }
  const brakeDiscMap = registerColor(discCanvas, 1, 1);

  // 4. Sport Tire Tread Bump
  const [tireCanvas, trctx] = makeCanvas(256, 256);
  trctx.fillStyle = '#a0a0a0';
  trctx.fillRect(0, 0, 256, 256);
  trctx.strokeStyle = '#303030';
  trctx.lineWidth = 6;
  for (let y = -32; y < 288; y += 32) {
    trctx.beginPath();
    trctx.moveTo(128, y);
    trctx.lineTo(32, y + 24);
    trctx.moveTo(128, y + 8);
    trctx.lineTo(224, y + 32);
    trctx.stroke();
  }
  const tireTreadMap = registerData(tireCanvas, 1, 6);

  // 5. City Building Facade + Night Window Emissive
  const [bldgCanvas, bgctx] = makeCanvas(256, 512);
  const [bldgEmCanvas, bectx] = makeCanvas(256, 512);
  bgctx.fillStyle = '#334155';
  bgctx.fillRect(0, 0, 256, 512);
  bectx.fillStyle = '#000000';
  bectx.fillRect(0, 0, 256, 512);

  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 8; col++) {
      const wx = 12 + col * 30;
      const wy = 14 + row * 31;
      const lit = ((row * 7 + col * 13) % 5) !== 0;
      bgctx.fillStyle = lit ? '#475569' : '#1e293b';
      bgctx.fillRect(wx, wy, 20, 20);
      if (lit) {
        const warm = (row + col) % 3 === 0;
        bectx.fillStyle = warm ? '#fbbf24' : '#93c5fd';
        bectx.fillRect(wx + 2, wy + 2, 16, 16);
      }
    }
  }
  const buildingFacadeMap = registerColor(bldgCanvas, 1, 2);
  const buildingEmissiveMap = registerColor(bldgEmCanvas, 1, 2);

  // 6. Soft Radial Contact Shadow
  const [shadCanvas, sctx] = makeCanvas(128, 128);
  const grad = sctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.35)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 128, 128);
  const contactShadowMap = registerColor(shadCanvas, 1, 1);
  contactShadowMap.wrapS = THREE.ClampToEdgeWrapping;
  contactShadowMap.wrapT = THREE.ClampToEdgeWrapping;

  // 7. Miniature 3D TFT Dash Display Texture (visible in First-Person Rider view)
  const [tftCanvas, tftCtx] = makeCanvas(256, 128);
  tftCtx.fillStyle = '#090d16';
  tftCtx.fillRect(0, 0, 256, 128);
  tftCtx.strokeStyle = '#ff5500';
  tftCtx.lineWidth = 4;
  tftCtx.strokeRect(4, 4, 248, 120);
  tftCtx.fillStyle = '#ff5500';
  tftCtx.fillRect(14, 14, 180, 12);
  tftCtx.fillStyle = '#f8fafc';
  tftCtx.font = 'bold 48px monospace';
  tftCtx.fillText('390', 22, 82);
  tftCtx.fillStyle = '#94a3b8';
  tftCtx.font = 'bold 16px sans-serif';
  tftCtx.fillText('READY TO RACE', 22, 108);
  const tftDashMap = registerColor(tftCanvas, 1, 1);

  return {
    asphaltMap,
    asphaltBump,
    tankDecalMap,
    brakeDiscMap,
    tireTreadMap,
    buildingFacadeMap,
    buildingEmissiveMap,
    contactShadowMap,
    tftDashMap,
    dispose: () => {
      for (const tex of created) {
        tex.dispose();
      }
    },
  };
}
