import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';

export interface CarPalette {
  primary: number;
  secondary: number;
  accent: number;
  tireRing: number;
  helmet: number;
}

export interface FormulaCarRig {
  root: THREE.Group;
  bodyTilt: THREE.Group;
  wheels: THREE.Object3D[];
  frontWheelPivots: THREE.Object3D[];
  paintMaterial: THREE.MeshPhysicalMaterial;
  accentMaterial: THREE.MeshStandardMaterial;
  rainLightMat: THREE.MeshStandardMaterial;
  boostShell: THREE.Mesh;
  exhaustFlame: THREE.Mesh;
  setLivery: (primary: number, secondary: number, accent: number) => void;
  setBoostVisual: (strength: number, time: number) => void;
  setBrakeVisual: (braking: boolean) => void;
}

export interface BoostPickupRig {
  root: THREE.Group;
  outerRing: THREE.Mesh;
  innerRing: THREE.Mesh;
  core: THREE.Mesh;
  glowDisc: THREE.Mesh;
}

export function createFormulaCar(
  palette: CarPalette,
  textures: ProceduralTextureSet,
  isPlayer: boolean,
): FormulaCarRig {
  const root = new THREE.Group();
  const bodyTilt = new THREE.Group();
  root.add(bodyTilt);

  // Materials (varied roughness & metalness for realism)
  const paintMaterial = new THREE.MeshPhysicalMaterial({
    color: palette.primary,
    metalness: 0.35,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0,
  });

  const secondaryMat = new THREE.MeshStandardMaterial({
    color: palette.secondary,
    metalness: 0.2,
    roughness: 0.55,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x20262e,
    map: textures.carbonMap,
    roughness: 0.62,
    metalness: 0.25,
  });

  const accentMaterial = new THREE.MeshStandardMaterial({
    color: palette.accent,
    roughness: 0.3,
    metalness: 0.5,
  });

  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xaab4be,
    roughness: 0.24,
    metalness: 0.88,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x101216,
    roughness: 0.88,
    metalness: 0.04,
  });

  const tireRingMat = new THREE.MeshStandardMaterial({
    color: palette.tireRing,
    roughness: 0.45,
    metalness: 0.1,
  });

  const visorMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1624,
    roughness: 0.08,
    metalness: 0.8,
    clearcoat: 1.0,
  });

  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: palette.helmet,
    roughness: 0.18,
    metalness: 0.2,
    clearcoat: 0.9,
  });

  const rainLightMat = new THREE.MeshStandardMaterial({
    color: 0xff2233,
    emissive: new THREE.Color(0xff1122),
    emissiveIntensity: isPlayer ? 0.9 : 0.35,
    roughness: 0.2,
    metalness: 0.1,
  });

  const addBox = (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    parent: THREE.Object3D = bodyTilt,
    cast = true,
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // Contact shadow grounding plane (prevents floating appearance)
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.75, 5.45),
    new THREE.MeshBasicMaterial({
      map: textures.shadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.02, -0.15);
  root.add(contactShadow);

  // 1. Low carbon floor plank & rear diffuser
  addBox(1.56, 0.07, 3.15, carbonMat, 0, 0.19, 0.1);
  // Bargeboard / floor edge winglet strips
  addBox(0.08, 0.18, 1.35, carbonMat, -0.78, 0.27, 0.08);
  addBox(0.08, 0.18, 1.35, carbonMat, 0.78, 0.27, 0.08);
  // Rear diffuser fins
  addBox(1.12, 0.16, 0.52, carbonMat, 0, 0.25, 1.56);
  for (const dx of [-0.34, 0, 0.34]) {
    addBox(0.04, 0.22, 0.44, secondaryMat, dx, 0.28, 1.62);
  }

  // 2. Sculpted Monocoque Tub & Nose Cone (extruded side profile)
  const noseShape = new THREE.Shape();
  noseShape.moveTo(-2.38, 0.24);
  noseShape.lineTo(-2.38, 0.33);
  noseShape.lineTo(-1.35, 0.56);
  noseShape.lineTo(-0.45, 0.68);
  noseShape.lineTo(0.35, 0.68);
  noseShape.lineTo(0.65, 0.96);
  noseShape.lineTo(1.25, 0.72);
  noseShape.lineTo(1.62, 0.46);
  noseShape.lineTo(1.62, 0.24);
  noseShape.closePath();

  const noseGeo = new THREE.ExtrudeGeometry(noseShape, {
    depth: 0.62,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  noseGeo.translate(0, 0, -0.31);
  noseGeo.rotateY(-Math.PI / 2); // Align profile along -Z (forward)
  const noseMesh = new THREE.Mesh(noseGeo, paintMaterial);
  noseMesh.castShadow = true;
  noseMesh.receiveShadow = true;
  bodyTilt.add(noseMesh);

  // Accent racing stripe along nose
  const stripe = addBox(0.16, 0.05, 1.85, accentMaterial, 0, 0.54, -1.28, bodyTilt, false);
  stripe.rotation.x = -0.18;

  // Nose tip cap (distinct accent)
  addBox(0.32, 0.11, 0.28, accentMaterial, 0, 0.29, -2.36);

  // 3. Multi-element Front Wing
  addBox(2.12, 0.06, 0.42, carbonMat, 0, 0.19, -2.18);
  const frontFlapL = addBox(0.84, 0.05, 0.22, paintMaterial, -0.58, 0.27, -2.08);
  frontFlapL.rotation.x = -0.24;
  const frontFlapR = addBox(0.84, 0.05, 0.22, paintMaterial, 0.58, 0.27, -2.08);
  frontFlapR.rotation.x = -0.24;
  // Front wing endplates
  addBox(0.06, 0.28, 0.56, paintMaterial, -1.06, 0.28, -2.14);
  addBox(0.06, 0.28, 0.56, paintMaterial, 1.06, 0.28, -2.14);
  addBox(0.08, 0.06, 0.56, accentMaterial, -1.06, 0.42, -2.14, bodyTilt, false);
  addBox(0.08, 0.06, 0.56, accentMaterial, 1.06, 0.42, -2.14, bodyTilt, false);

  // 4. Sculpted Sidepods & Radiators
  for (const side of [-1, 1]) {
    addBox(0.48, 0.36, 1.72, paintMaterial, side * 0.56, 0.41, 0.22);
    // Angled sidepod intake shroud
    addBox(0.44, 0.28, 0.14, secondaryMat, side * 0.56, 0.42, -0.64);
    // Dark air intake recess
    addBox(0.32, 0.18, 0.08, carbonMat, side * 0.56, 0.42, -0.71, bodyTilt, false);
    // Sidepod top accent fin
    addBox(0.08, 0.06, 1.15, accentMaterial, side * 0.72, 0.6, 0.2, bodyTilt, false);
    // Wing mirror stalk & housing
    addBox(0.24, 0.04, 0.06, carbonMat, side * 0.58, 0.66, -0.58, bodyTilt, false);
    addBox(0.18, 0.08, 0.14, paintMaterial, side * 0.7, 0.71, -0.58);
  }

  // 5. Overhead Airbox Intake & Shark Fin Engine Cover
  addBox(0.34, 0.28, 0.42, secondaryMat, 0, 0.94, 0.45);
  addBox(0.22, 0.16, 0.08, carbonMat, 0, 0.96, 0.24, bodyTilt, false);
  // T-Cam above airbox
  addBox(0.08, 0.12, 0.08, carbonMat, 0, 1.13, 0.45, bodyTilt, false);
  addBox(0.34, 0.05, 0.07, accentMaterial, 0, 1.18, 0.45, bodyTilt, false);
  // Engine cover shark fin
  const fin = addBox(0.06, 0.28, 0.92, paintMaterial, 0, 0.88, 1.0);
  fin.rotation.x = 0.22;

  // 6. Cockpit Opening, Driver Helmet & Halo Safety Ring
  addBox(0.52, 0.16, 0.68, carbonMat, 0, 0.64, -0.05, bodyTilt, false);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), helmetMat);
  helmet.position.set(0, 0.83, -0.04);
  helmet.scale.set(0.95, 0.92, 1.08);
  helmet.castShadow = true;
  bodyTilt.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.16), visorMat);
  visor.position.set(0, 0.84, -0.22);
  bodyTilt.add(visor);

  // Halo titanium safety hoop (TubeGeometry)
  const haloCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.32, 0.72, 0.28),
    new THREE.Vector3(-0.3, 0.95, -0.05),
    new THREE.Vector3(0, 0.99, -0.36),
    new THREE.Vector3(0.3, 0.95, -0.05),
    new THREE.Vector3(0.32, 0.72, 0.28),
  ]);
  const haloMesh = new THREE.Mesh(
    new THREE.TubeGeometry(haloCurve, 18, 0.036, 8, false),
    carbonMat,
  );
  haloMesh.castShadow = true;
  bodyTilt.add(haloMesh);
  // Halo center pillar
  const pillar = addBox(0.05, 0.26, 0.07, carbonMat, 0, 0.84, -0.44);
  pillar.rotation.x = 0.52;

  // 7. Rear Wing Assembly & DRS Flap
  addBox(0.07, 0.52, 0.24, carbonMat, 0, 0.66, 1.56);
  addBox(1.88, 0.07, 0.38, carbonMat, 0, 0.94, 1.58);
  const drsFlap = addBox(1.86, 0.06, 0.22, paintMaterial, 0, 1.06, 1.72);
  drsFlap.rotation.x = -0.35;
  // Endplates
  addBox(0.06, 0.54, 0.56, paintMaterial, -0.94, 0.84, 1.62);
  addBox(0.06, 0.54, 0.56, paintMaterial, 0.94, 0.84, 1.62);
  addBox(0.08, 0.07, 0.56, accentMaterial, -0.94, 1.08, 1.62, bodyTilt, false);
  addBox(0.08, 0.07, 0.56, accentMaterial, 0.94, 1.08, 1.62, bodyTilt, false);

  // Rear center LED rain / brake light
  addBox(0.14, 0.16, 0.06, rainLightMat, 0, 0.38, 1.84, bodyTilt, false);

  // Exhaust tailpipe & boost flame cone
  const exhaust = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.09, 0.22, 10),
    metalMat,
  );
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(0, 0.52, 1.68);
  bodyTilt.add(exhaust);

  const exhaustFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.14, 0.85, 10),
    new THREE.MeshBasicMaterial({
      color: 0xffc83d,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  exhaustFlame.rotation.x = Math.PI / 2;
  exhaustFlame.position.set(0, 0.52, 2.15);
  bodyTilt.add(exhaustFlame);

  // 8. Suspension Wishbones & Open-Wheel Slick Tires
  const wheels: THREE.Object3D[] = [];
  const frontWheelPivots: THREE.Object3D[] = [];

  const wheelConfigs = [
    { x: -0.98, z: -1.42, r: 0.36, w: 0.34, front: true },
    { x: 0.98, z: -1.42, r: 0.36, w: 0.34, front: true },
    { x: -1.02, z: 1.18, r: 0.4, w: 0.42, front: false },
    { x: 1.02, z: 1.18, r: 0.4, w: 0.42, front: false },
  ];

  for (const cfg of wheelConfigs) {
    // Wishbone arms connecting chassis to wheel hub
    const armLen = Math.abs(cfg.x) - 0.28;
    const armX = cfg.x * 0.54;
    addBox(armLen, 0.045, 0.08, carbonMat, armX, cfg.r + 0.09, cfg.z - 0.08, bodyTilt, false);
    addBox(armLen, 0.045, 0.08, carbonMat, armX, cfg.r - 0.06, cfg.z + 0.08, bodyTilt, false);

    const pivot = new THREE.Group();
    pivot.position.set(cfg.x, cfg.r, cfg.z);
    root.add(pivot);
    if (cfg.front) {
      frontWheelPivots.push(pivot);
    }

    const wheelSpin = new THREE.Group();
    pivot.add(wheelSpin);
    wheels.push(wheelSpin);

    // Wide slick rubber tire
    const tire = new THREE.Mesh(
      new THREE.CylinderGeometry(cfg.r, cfg.r, cfg.w, 20),
      tireMat,
    );
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    tire.receiveShadow = true;
    wheelSpin.add(tire);

    // Metallic wheel rim
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(cfg.r * 0.56, cfg.r * 0.56, cfg.w + 0.015, 14),
      metalMat,
    );
    rim.rotation.z = Math.PI / 2;
    wheelSpin.add(rim);

    // Spokes (makes wheel spin clearly visible!)
    for (let s = 0; s < 3; s++) {
      const spoke = new THREE.Mesh(
        new THREE.BoxGeometry(cfg.w + 0.025, cfg.r * 0.96, 0.055),
        secondaryMat,
      );
      spoke.rotation.x = (s * Math.PI) / 3;
      wheelSpin.add(spoke);
    }

    // Compound sidewall stripe ring
    const sideSign = cfg.x < 0 ? -1 : 1;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(cfg.r * 0.78, 0.024, 6, 20),
      tireRingMat,
    );
    ring.rotation.y = Math.PI / 2;
    ring.position.x = sideSign * (cfg.w * 0.5 + 0.005);
    wheelSpin.add(ring);

    // Center lock nut
    const nut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, cfg.w + 0.04, 8),
      accentMaterial,
    );
    nut.rotation.z = Math.PI / 2;
    wheelSpin.add(nut);
  }

  // 9. Player Unstoppable Energy Shell (hidden unless boosted)
  const boostShell = new THREE.Mesh(
    new THREE.SphereGeometry(1.65, 18, 12),
    new THREE.MeshBasicMaterial({
      color: 0xffcf26,
      transparent: true,
      opacity: 0,
      wireframe: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  boostShell.scale.set(0.88, 0.58, 1.72);
  boostShell.position.set(0, 0.62, -0.15);
  boostShell.visible = false;
  bodyTilt.add(boostShell);

  const setLivery = (primary: number, secondary: number, accent: number) => {
    paintMaterial.color.setHex(primary);
    secondaryMat.color.setHex(secondary);
    accentMaterial.color.setHex(accent);
  };

  const setBoostVisual = (strength: number, time: number) => {
    if (strength > 0.01) {
      paintMaterial.emissive.setHex(0xff8c00);
      paintMaterial.emissiveIntensity = 0.25 + Math.sin(time * 16) * 0.12;
      boostShell.visible = true;
      (boostShell.material as THREE.MeshBasicMaterial).opacity =
        (0.2 + Math.sin(time * 18) * 0.08) * Math.min(1, strength);
      boostShell.rotation.z = Math.sin(time * 5) * 0.08;
      exhaustFlame.visible = true;
      exhaustFlame.scale.set(
        1 + Math.sin(time * 32) * 0.2,
        1.15 + Math.cos(time * 40) * 0.35,
        1,
      );
      (exhaustFlame.material as THREE.MeshBasicMaterial).opacity = 0.85;
    } else {
      paintMaterial.emissiveIntensity = 0;
      boostShell.visible = false;
      exhaustFlame.visible = false;
      (exhaustFlame.material as THREE.MeshBasicMaterial).opacity = 0;
    }
  };

  const setBrakeVisual = (braking: boolean) => {
    rainLightMat.emissiveIntensity = braking ? 3.2 : isPlayer ? 0.9 : 0.35;
  };

  return {
    root,
    bodyTilt,
    wheels,
    frontWheelPivots,
    paintMaterial,
    accentMaterial,
    rainLightMat,
    boostShell,
    exhaustFlame,
    setLivery,
    setBoostVisual,
    setBrakeVisual,
  };
}

export function createBoostPickup(): BoostPickupRig {
  const root = new THREE.Group();

  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xffd21c,
    emissive: new THREE.Color(0xff9900),
    emissiveIntensity: 0.45,
    metalness: 0.85,
    roughness: 0.18,
    clearcoat: 1.0,
  });

  const brightCoreMat = new THREE.MeshStandardMaterial({
    color: 0xfff59d,
    emissive: new THREE.Color(0xffd60a),
    emissiveIntensity: 1.15,
    roughness: 0.15,
    metalness: 0.4,
  });

  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.92, 0.12, 12, 28),
    goldMat,
  );
  root.add(outerRing);

  const innerRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.09, 10, 22),
    brightCoreMat,
  );
  innerRing.rotation.x = Math.PI / 2;
  root.add(innerRing);

  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.42, 0),
    brightCoreMat,
  );
  root.add(core);

  const glowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(1.18, 24),
    new THREE.MeshBasicMaterial({
      color: 0xffcf26,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  glowDisc.rotation.x = -Math.PI / 2;
  glowDisc.position.y = -1.08;
  root.add(glowDisc);

  return { root, outerRing, innerRing, core, glowDisc };
}

export function createTreeCluster(variant: number): THREE.Group {
  const group = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x6b472a,
    roughness: 0.92,
    metalness: 0,
  });

  const greens = [0x1c6b35, 0x247a3f, 0x2e8238, 0x195c33];
  const foliageColor = greens[variant % greens.length];
  const foliageMat = new THREE.MeshStandardMaterial({
    color: foliageColor,
    roughness: 0.85,
    metalness: 0,
  });
  const topMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(foliageColor).offsetHSL(0.01, 0.04, 0.06),
    roughness: 0.82,
    metalness: 0,
  });

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.28, 1.75, 7),
    trunkMat,
  );
  trunk.position.y = 0.875;
  trunk.castShadow = true;
  group.add(trunk);

  // Layered pine tiers
  const tier1 = new THREE.Mesh(new THREE.ConeGeometry(1.45, 2.2, 8), foliageMat);
  tier1.position.y = 2.45;
  tier1.castShadow = true;
  group.add(tier1);

  const tier2 = new THREE.Mesh(new THREE.ConeGeometry(1.12, 1.9, 8), foliageMat);
  tier2.position.y = 3.55;
  tier2.castShadow = true;
  group.add(tier2);

  const tier3 = new THREE.Mesh(new THREE.ConeGeometry(0.72, 1.5, 8), topMat);
  tier3.position.y = 4.45;
  tier3.castShadow = true;
  group.add(tier3);

  return group;
}

export function createOverheadGantry(textures: ProceduralTextureSet): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xc8d1da,
    metalness: 0.72,
    roughness: 0.32,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1a222c,
    metalness: 0.4,
    roughness: 0.55,
  });

  // Left & right support pylons outside curbs
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.55, 7.6, 0.55), steelMat);
    post.position.set(side * 9.8, 3.8, 0);
    post.castShadow = true;
    g.add(post);

    const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.65, 1.1), darkMat);
    base.position.set(side * 9.8, 0.32, 0);
    g.add(base);
  }

  // Horizontal truss bridge
  const beam = new THREE.Mesh(new THREE.BoxGeometry(20.4, 0.55, 0.55), steelMat);
  beam.position.set(0, 7.4, 0);
  beam.castShadow = true;
  g.add(beam);

  // Banner fascia facing player
  const bannerMat = new THREE.MeshStandardMaterial({
    map: textures.gantryBannerMap,
    roughness: 0.48,
    metalness: 0.08,
  });
  const banner = new THREE.Mesh(new THREE.BoxGeometry(16.6, 2.15, 0.32), [
    darkMat,
    darkMat,
    darkMat,
    darkMat,
    bannerMat,
    bannerMat,
  ]);
  banner.position.set(0, 6.25, 0);
  banner.castShadow = true;
  g.add(banner);

  // Starting light pods underneath gantry
  const redLightMat = new THREE.MeshStandardMaterial({
    color: 0xff2233,
    emissive: new THREE.Color(0xff1122),
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });
  for (let i = -2; i <= 2; i++) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.42, 0.28), darkMat);
    pod.position.set(i * 1.15, 4.92, 0.05);
    g.add(pod);
    const bulb = new THREE.Mesh(new THREE.CircleGeometry(0.14, 12), redLightMat);
    bulb.position.set(i * 1.15, 4.92, 0.2);
    g.add(bulb);
  }

  return g;
}

export function createGrandstand(): THREE.Group {
  const g = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0xcbd2d9,
    roughness: 0.85,
    metalness: 0.05,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.42,
    metalness: 0.25,
  });
  const seatRedMat = new THREE.MeshStandardMaterial({
    color: 0xc82338,
    roughness: 0.72,
    metalness: 0,
  });
  const seatBlueMat = new THREE.MeshStandardMaterial({
    color: 0x1f4e8c,
    roughness: 0.72,
    metalness: 0,
  });

  // Tiered seating blocks
  for (let step = 0; step < 5; step++) {
    const tier = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.85 + step * 0.75, 22),
      step % 2 === 0 ? seatRedMat : seatBlueMat,
    );
    tier.position.set(step * 1.85, (0.85 + step * 0.75) * 0.5, 0);
    tier.castShadow = true;
    tier.receiveShadow = true;
    g.add(tier);
  }

  // Back wall
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.7, 7.6, 22.4), concreteMat);
  back.position.set(9.2, 3.8, 0);
  g.add(back);

  // Cantilevered canopy roof
  const roof = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.38, 23.4), roofMat);
  roof.position.set(4.5, 7.8, 0);
  roof.rotation.z = 0.08;
  roof.castShadow = true;
  g.add(roof);

  // Support beams
  for (const bz of [-10, 0, 10]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.8, 0.45), concreteMat);
    col.position.set(8.6, 3.9, bz);
    g.add(col);
  }

  return g;
}

export function createGuardrailSegment(): THREE.Group {
  const g = new THREE.Group();
  const railMat = new THREE.MeshStandardMaterial({
    color: 0xd0d7de,
    metalness: 0.65,
    roughness: 0.38,
  });
  const postMat = new THREE.MeshStandardMaterial({
    color: 0x5c6670,
    metalness: 0.4,
    roughness: 0.62,
  });

  const upperBeam = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 12.1), railMat);
  upperBeam.position.set(0, 0.82, 0);
  upperBeam.receiveShadow = true;
  g.add(upperBeam);

  const lowerBeam = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, 12.1), railMat);
  lowerBeam.position.set(0, 0.48, 0);
  lowerBeam.receiveShadow = true;
  g.add(lowerBeam);

  for (const pz of [-4.5, -1.5, 1.5, 4.5]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.96, 0.18), postMat);
    post.position.set(0.08, 0.48, pz);
    g.add(post);
  }
  return g;
}
