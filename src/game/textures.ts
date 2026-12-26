import * as THREE from 'three';

export interface ProceduralTextureSet {
  asphaltMap: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  curbMap: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
  carbonMap: THREE.CanvasTexture;
  shadowMap: THREE.CanvasTexture;
  skyMap: THREE.CanvasTexture;
  gantryBannerMap: THREE.CanvasTexture;
  distanceBoardMaps: Record<'150' | '100' | '50', THREE.CanvasTexture>;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.max(1, Math.min(maxAnisotropy, 16));

  // 1. Weathered Grand Prix Asphalt (albedo + roughness)
  const [aCanvas, aCtx] = makeCanvas(512, 512);
  const [rCanvas, rCtx] = makeCanvas(512, 512);
  const rng = seededRand(4049);

  aCtx.fillStyle = '#323840';
  aCtx.fillRect(0, 0, 512, 512);
  rCtx.fillStyle = '#c8c8c8';
  rCtx.fillRect(0, 0, 512, 512);

  // Subtle asphalt aggregate noise
  for (let i = 0; i < 18000; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const sz = rng() < 0.78 ? 1.5 : 2.6;
    const lum = Math.floor(40 + rng() * 34);
    aCtx.fillStyle = `rgb(${lum},${lum + 2},${lum + 6})`;
    aCtx.fillRect(x, y, sz, sz);

    const rVal = Math.floor(175 + rng() * 68);
    rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
    rCtx.fillRect(x, y, sz, sz);
  }

  // Rubber racing grooves along the 3 lanes (x ≈ -5, 0, +5 on width 15 => 1/6, 3/6, 5/6)
  const laneCenters = [512 / 6, 512 / 2, (512 * 5) / 6];
  for (const cx of laneCenters) {
    for (const trackOffset of [-28, 28]) {
      const grad = aCtx.createLinearGradient(cx + trackOffset - 22, 0, cx + trackOffset + 22, 0);
      grad.addColorStop(0, 'rgba(12,14,18,0)');
      grad.addColorStop(0.5, 'rgba(12,14,18,0.28)');
      grad.addColorStop(1, 'rgba(12,14,18,0)');
      aCtx.fillStyle = grad;
      aCtx.fillRect(cx + trackOffset - 22, 0, 44, 512);

      // Slightly smoother rubbered line
      const rGrad = rCtx.createLinearGradient(cx + trackOffset - 22, 0, cx + trackOffset + 22, 0);
      rGrad.addColorStop(0, 'rgba(120,120,120,0)');
      rGrad.addColorStop(0.5, 'rgba(120,120,120,0.45)');
      rGrad.addColorStop(1, 'rgba(120,120,120,0)');
      rCtx.fillStyle = rGrad;
      rCtx.fillRect(cx + trackOffset - 22, 0, 44, 512);
    }
  }

  // Crisp continuous white edge track limits
  aCtx.fillStyle = '#e8edf2';
  aCtx.fillRect(10, 0, 10, 512);
  aCtx.fillRect(492, 0, 10, 512);
  // Subtle shoulder apron tint
  aCtx.fillStyle = '#484f59';
  aCtx.fillRect(0, 0, 10, 512);
  aCtx.fillRect(502, 0, 10, 512);

  // Subtle weathered transverse micro-joints
  aCtx.fillStyle = 'rgba(20,24,28,0.16)';
  aCtx.fillRect(20, 254, 472, 2);

  const asphaltMap = new THREE.CanvasTexture(aCanvas);
  asphaltMap.colorSpace = THREE.SRGBColorSpace;
  asphaltMap.wrapS = THREE.ClampToEdgeWrapping;
  asphaltMap.wrapT = THREE.RepeatWrapping;
  asphaltMap.repeat.set(1, 18);
  asphaltMap.anisotropy = aniso;

  const asphaltRoughness = new THREE.CanvasTexture(rCanvas);
  asphaltRoughness.wrapS = THREE.ClampToEdgeWrapping;
  asphaltRoughness.wrapT = THREE.RepeatWrapping;
  asphaltRoughness.repeat.set(1, 18);
  asphaltRoughness.anisotropy = aniso;

  // 2. FIA Red & White Rumble Curb texture
  const [cCanvas, cCtx] = makeCanvas(128, 256);
  for (let y = 0; y < 256; y += 64) {
    cCtx.fillStyle = (y / 64) % 2 === 0 ? '#dc2038' : '#f1f5f9';
    cCtx.fillRect(0, y, 128, 64);
    // Painted edge bevel
    cCtx.fillStyle = 'rgba(0,0,0,0.12)';
    cCtx.fillRect(0, y, 128, 3);
    cCtx.fillRect(0, y, 14, 64);
  }
  const curbMap = new THREE.CanvasTexture(cCanvas);
  curbMap.colorSpace = THREE.SRGBColorSpace;
  curbMap.wrapS = THREE.ClampToEdgeWrapping;
  curbMap.wrapT = THREE.RepeatWrapping;
  curbMap.repeat.set(1, 40);
  curbMap.anisotropy = aniso;

  // 3. Manicured Circuit Grass with mowing stripes
  const [gCanvas, gCtx] = makeCanvas(256, 256);
  const gRng = seededRand(8123);
  for (let y = 0; y < 256; y += 32) {
    gCtx.fillStyle = (y / 32) % 2 === 0 ? '#4d9645' : '#44883d';
    gCtx.fillRect(0, y, 256, 32);
  }
  for (let i = 0; i < 6500; i++) {
    const x = gRng() * 256;
    const y = gRng() * 256;
    const shade = gRng() > 0.5 ? 'rgba(130,190,95,0.22)' : 'rgba(28,72,28,0.2)';
    gCtx.fillStyle = shade;
    gCtx.fillRect(x, y, 2, 3);
  }
  const grassMap = new THREE.CanvasTexture(gCanvas);
  grassMap.colorSpace = THREE.SRGBColorSpace;
  grassMap.wrapS = THREE.RepeatWrapping;
  grassMap.wrapT = THREE.RepeatWrapping;
  grassMap.repeat.set(22, 36);
  grassMap.anisotropy = aniso;

  // 4. Carbon Fiber Weave (for wings, floor, halo)
  const [cfCanvas, cfCtx] = makeCanvas(64, 64);
  cfCtx.fillStyle = '#14181e';
  cfCtx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const even = ((x + y) / 8) % 2 === 0;
      cfCtx.fillStyle = even ? '#212731' : '#111419';
      cfCtx.fillRect(x, y, 4, 8);
      cfCtx.fillStyle = even ? '#181c23' : '#2a323f';
      cfCtx.fillRect(x + 4, y, 4, 8);
    }
  }
  const carbonMap = new THREE.CanvasTexture(cfCanvas);
  carbonMap.colorSpace = THREE.SRGBColorSpace;
  carbonMap.wrapS = THREE.RepeatWrapping;
  carbonMap.wrapT = THREE.RepeatWrapping;
  carbonMap.repeat.set(6, 6);
  carbonMap.anisotropy = aniso;

  // 5. Soft Radial Contact Shadow under cars
  const [sCanvas, sCtx] = makeCanvas(128, 256);
  sCtx.clearRect(0, 0, 128, 256);
  sCtx.save();
  sCtx.translate(64, 128);
  sCtx.scale(0.88, 1.0);
  const sGrad = sCtx.createRadialGradient(0, 0, 8, 0, 0, 118);
  sGrad.addColorStop(0, 'rgba(6, 10, 16, 0.72)');
  sGrad.addColorStop(0.55, 'rgba(6, 10, 16, 0.36)');
  sGrad.addColorStop(1, 'rgba(6, 10, 16, 0)');
  sCtx.fillStyle = sGrad;
  sCtx.beginPath();
  sCtx.ellipse(0, 0, 68, 118, 0, 0, Math.PI * 2);
  sCtx.fill();
  sCtx.restore();
  const shadowMap = new THREE.CanvasTexture(sCanvas);
  shadowMap.colorSpace = THREE.SRGBColorSpace;

  // 6. Sunlit Grand Prix Sky Dome gradient
  const [skyCanvas, skyCtx] = makeCanvas(256, 256);
  const skyGrad = skyCtx.createLinearGradient(0, 0, 0, 256);
  skyGrad.addColorStop(0.0, '#1e6ec8');
  skyGrad.addColorStop(0.32, '#51a4f0');
  skyGrad.addColorStop(0.5, '#9ed6ff');
  skyGrad.addColorStop(0.56, '#d9efff');
  skyGrad.addColorStop(0.62, '#a7d6ff');
  skyGrad.addColorStop(1.0, '#4c8e46');
  skyCtx.fillStyle = skyGrad;
  skyCtx.fillRect(0, 0, 256, 256);
  // Subtle wispy daylight clouds near upper horizon band
  const cRng = seededRand(9921);
  for (let i = 0; i < 24; i++) {
    const cx = cRng() * 256;
    const cy = 62 + cRng() * 52;
    const rx = 18 + cRng() * 34;
    const ry = 4 + cRng() * 7;
    const cg = skyCtx.createRadialGradient(cx, cy, 1, cx, cy, rx);
    cg.addColorStop(0, 'rgba(255,255,255,0.42)');
    cg.addColorStop(1, 'rgba(255,255,255,0)');
    skyCtx.save();
    skyCtx.translate(cx, cy);
    skyCtx.scale(1, ry / rx);
    skyCtx.fillStyle = cg;
    skyCtx.beginPath();
    skyCtx.arc(0, 0, rx, 0, Math.PI * 2);
    skyCtx.fill();
    skyCtx.restore();
  }
  const skyMap = new THREE.CanvasTexture(skyCanvas);
  skyMap.colorSpace = THREE.SRGBColorSpace;
  skyMap.mapping = THREE.EquirectangularReflectionMapping;

  // 7. Overhead Grand Prix Gantry Chevron Banner
  const [bCanvas, bCtx] = makeCanvas(1024, 160);
  bCtx.fillStyle = '#0f1722';
  bCtx.fillRect(0, 0, 1024, 160);
  // Red and white checkered edge blocks
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      bCtx.fillStyle = (i + j) % 2 === 0 ? '#e31835' : '#f8fafc';
      bCtx.fillRect(i * 22, 16 + j * 32, 22, 32);
      bCtx.fillRect(1024 - (i + 1) * 22, 16 + j * 32, 22, 32);
    }
  }
  bCtx.fillStyle = '#f8fafc';
  bCtx.font = '800 58px sans-serif';
  bCtx.textAlign = 'center';
  bCtx.textBaseline = 'middle';
  bCtx.fillText('FORMULA RUSH', 512, 82);
  bCtx.fillStyle = '#e31835';
  bCtx.fillRect(120, 134, 784, 10);
  const gantryBannerMap = new THREE.CanvasTexture(bCanvas);
  gantryBannerMap.colorSpace = THREE.SRGBColorSpace;
  gantryBannerMap.anisotropy = aniso;

  // 8. Distance Marker Boards (150, 100, 50)
  const makeBoard = (label: string): THREE.CanvasTexture => {
    const [dCanvas, dCtx] = makeCanvas(160, 128);
    dCtx.fillStyle = '#f8fafc';
    dCtx.fillRect(0, 0, 160, 128);
    dCtx.strokeStyle = '#e31835';
    dCtx.lineWidth = 10;
    dCtx.strokeRect(5, 5, 150, 118);
    dCtx.fillStyle = '#0f172a';
    dCtx.font = '800 66px sans-serif';
    dCtx.textAlign = 'center';
    dCtx.textBaseline = 'middle';
    dCtx.fillText(label, 80, 68);
    const tex = new THREE.CanvasTexture(dCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = aniso;
    return tex;
  };

  const distanceBoardMaps = {
    '150': makeBoard('150'),
    '100': makeBoard('100'),
    '50': makeBoard('50'),
  };

  return {
    asphaltMap,
    asphaltRoughness,
    curbMap,
    grassMap,
    carbonMap,
    shadowMap,
    skyMap,
    gantryBannerMap,
    distanceBoardMaps,
    dispose: () => {
      asphaltMap.dispose();
      asphaltRoughness.dispose();
      curbMap.dispose();
      grassMap.dispose();
      carbonMap.dispose();
      shadowMap.dispose();
      skyMap.dispose();
      gantryBannerMap.dispose();
      Object.values(distanceBoardMaps).forEach((t) => t.dispose());
    },
  };
}
