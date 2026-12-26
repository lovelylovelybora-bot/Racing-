import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RaceAudio } from './audio';
import {
  createBoostPickup,
  createFormulaCar,
  createGrandstand,
  createGuardrailSegment,
  createOverheadGantry,
  createTreeCluster,
  type BoostPickupRig,
  type CarPalette,
  type FormulaCarRig,
} from './models';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import {
  PLAYER_LIVERIES,
  type CameraMode,
  type EventBanner,
  type GamePhase,
  type HudSnapshot,
  type PersistedStats,
  type PlayerLiveryId,
} from './types';

const STORAGE_KEY = 'formula_rush_3d_stats_v1';
const LANES = [-5, 0, 5] as const;
const BOOST_INTERVAL = 20;
const BOOST_DURATION = 5;
const MIN_SPEED = 125;
const MAX_SPEED = 310;
const SPEED_DISPLAY_MULT = 1.45;

const OPPONENT_PALETTES: readonly CarPalette[] = [
  { primary: 0x1677e8, secondary: 0x0d1b2a, accent: 0x7dd3fc, tireRing: 0xfacc15, helmet: 0xffffff },
  { primary: 0xf1f5f9, secondary: 0x1e293b, accent: 0xe11d48, tireRing: 0xf8fafc, helmet: 0x0f172a },
  { primary: 0xff8800, secondary: 0x18181b, accent: 0x06b6d4, tireRing: 0xfacc15, helmet: 0x38bdf8 },
  { primary: 0x181b21, secondary: 0x2f3542, accent: 0x22c55e, tireRing: 0xef4444, helmet: 0x22c55e },
  { primary: 0x0fa968, secondary: 0x0b251c, accent: 0xfde047, tireRing: 0xf8fafc, helmet: 0xfacc15 },
  { primary: 0x7c3aed, secondary: 0x1e1b4b, accent: 0xf43f5e, tireRing: 0xef4444, helmet: 0xf1f5f9 },
];

// Reusable math scratchpad to avoid per-frame allocations
const _vec3 = new THREE.Vector3();
const _lookAt = new THREE.Vector3();

interface OpponentEntry {
  rig: FormulaCarRig;
  lane: number;
  passed: boolean;
  nearMissed: boolean;
  extraSpeed: number;
}

interface PickupEntry {
  rig: BoostPickupRig;
  lane: number;
  baseY: number;
  phase: number;
}

interface ParticleEntry {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface SpeedLineEntry {
  mesh: THREE.Mesh;
  speedMult: number;
}

function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function loadStats(): PersistedStats {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { bestScore: 0, bestSmashes: 0, liveryId: 'crimson', muted: false };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedStats>;
    const validLivery = PLAYER_LIVERIES.some((l) => l.id === parsed.liveryId)
      ? (parsed.liveryId as PlayerLiveryId)
      : 'crimson';
    return {
      bestScore: typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore) ? Math.floor(parsed.bestScore) : 0,
      bestSmashes: typeof parsed.bestSmashes === 'number' && Number.isFinite(parsed.bestSmashes) ? Math.floor(parsed.bestSmashes) : 0,
      liveryId: validLivery,
      muted: Boolean(parsed.muted),
    };
  } catch {
    return { bestScore: 0, bestSmashes: 0, liveryId: 'crimson', muted: false };
  }
}

function saveStats(stats: PersistedStats): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // ignore storage quota errors
  }
}

export class FormulaRushEngine {
  private readonly container: HTMLElement;
  private readonly onHudUpdate: (snapshot: HudSnapshot) => void;
  private readonly isSoftwareGl: boolean;
  private readonly audio: RaceAudio;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: ProceduralTextureSet;
  private sunLight!: THREE.DirectionalLight;

  private playerRig!: FormulaCarRig;
  private laneMarks: THREE.Mesh[] = [];
  private trees: THREE.Group[] = [];
  private guardrails: THREE.Group[] = [];
  private gantries: THREE.Group[] = [];
  private grandstands: THREE.Group[] = [];
  private distanceBoards: THREE.Group[] = [];
  private opponents: OpponentEntry[] = [];
  private pickups: PickupEntry[] = [];
  private particles: ParticleEntry[] = [];
  private speedLines: SpeedLineEntry[] = [];

  // Shared particle geometries & materials (pooled for zero churn)
  private debrisGeo!: THREE.IcosahedronGeometry;
  private sparkGeo!: THREE.BoxGeometry;
  private particleMats: THREE.MeshStandardMaterial[] = [];

  // Persistent stats & settings
  private stats: PersistedStats;
  private phase: GamePhase = 'menu';
  private cameraMode: CameraMode = 'chase';
  private contextLost = false;
  private webglUnavailable = false;

  // Gameplay state
  private speed = MIN_SPEED;
  private score = 0;
  private elapsed = 0;
  private runTime = 0;
  private boostLeft = 0;
  private boostClock = BOOST_INTERVAL;
  private spawnClock = 0.6;
  private lastSpawnLane = -1;
  private secondLastSpawnLane = -1;
  private passedCount = 0;
  private smashCount = 0;
  private nearMissCount = 0;
  private newRecord = false;
  private cameraShake = 0;
  private hitstopTimer = 0;
  private wheelSpinAngle = 0;
  private currentSteer = 0;
  private bannerCounter = 0;
  private eventBanner: EventBanner | null = null;
  private eventBannerTimer = 0;

  // Inputs
  private leftHeld = false;
  private rightHeld = false;
  private touchBraking = false;
  private keys: Record<string, boolean> = {};

  // Loop & lifecycle
  private frameId = 0;
  private isDisposed = false;
  private lastFrameTime = 0;
  private lastHudPush = 0;
  private attractTime = 0;

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.stats = loadStats();
    this.audio = new RaceAudio(this.stats.muted);
    this.isSoftwareGl = detectSoftwareGl();

    this.initScene();
    this.bindEvents();
    this.pushHud(true);

    this.lastFrameTime = performance.now();
    this.tick();
  }

  private initScene(): void {
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      this.webglUnavailable = true;
      this.pushHud(true);
      return;
    }

    this.renderer = renderer;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(this.container.clientWidth || window.innerWidth, this.container.clientHeight || window.innerHeight);
    renderer.shadowMap.enabled = !this.isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(renderer.domElement);

    // Handle context lost/restored gracefully
    renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    // Procedural textures
    this.textures = createProceduralTextures(renderer.capabilities.getMaxAnisotropy());

    // Scene & sky atmosphere
    this.scene = new THREE.Scene();
    this.scene.background = this.textures.skyMap;
    this.scene.fog = new THREE.Fog(0x9fd2fb, 78, 245);

    // Studio environment map for crisp clearcoat car paint & metallic rims
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // Camera
    const aspect = (this.container.clientWidth || window.innerWidth) / Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.2, 460);
    this.camera.position.set(0, 6.2, 13.8);

    // Balanced warm/cool outdoor 3-point rig
    const hemi = new THREE.HemisphereLight(0xd9efff, 0x456e39, 1.35);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff4dd, 2.35);
    this.sunLight.position.set(-28, 44, 24);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 140;
    this.sunLight.shadow.camera.left = -26;
    this.sunLight.shadow.camera.right = 26;
    this.sunLight.shadow.camera.top = 60;
    this.sunLight.shadow.camera.bottom = -28;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.sunLight.target.position.set(0, 0, -24);
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rimLight = new THREE.DirectionalLight(0x9bd2ff, 0.85);
    rimLight.position.set(22, 18, -45);
    this.scene.add(rimLight);

    // Build shared particle assets
    this.debrisGeo = new THREE.IcosahedronGeometry(0.18, 0);
    this.sparkGeo = new THREE.BoxGeometry(0.08, 0.08, 0.34);
    this.particleMats = [
      new THREE.MeshStandardMaterial({ color: 0xff5a1f, emissive: 0xff3b00, emissiveIntensity: 0.7, roughness: 0.4 }),
      new THREE.MeshStandardMaterial({ color: 0xffd21c, emissive: 0xffaa00, emissiveIntensity: 0.9, roughness: 0.3 }),
      new THREE.MeshStandardMaterial({ color: 0x3a414a, roughness: 0.75 }),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.9, roughness: 0.25 }),
    ];

    this.buildTrackEnvironment();

    // Player car
    const activeLivery = this.getLivery(this.stats.liveryId);
    this.playerRig = createFormulaCar(
      {
        primary: activeLivery.primary,
        secondary: activeLivery.secondary,
        accent: activeLivery.accent,
        tireRing: 0xe31835,
        helmet: 0xf8fafc,
      },
      this.textures,
      true,
    );
    this.playerRig.root.position.set(0, 0, 5);
    this.scene.add(this.playerRig.root);

    // High-speed subtle wind streak lines
    const streakGeo = new THREE.BoxGeometry(0.035, 0.035, 3.2);
    const streakMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    for (let i = 0; i < 20; i++) {
      const m = new THREE.Mesh(streakGeo, streakMat);
      const side = i % 2 === 0 ? -1 : 1;
      m.position.set(side * (6.2 + Math.random() * 5.8), 1.0 + Math.random() * 4.4, -Math.random() * 95);
      this.scene.add(m);
      this.speedLines.push({ mesh: m, speedMult: 1.25 + Math.random() * 0.75 });
    }

    // Seed a few distant oncoming cars for a lively menu backdrop
    this.spawnInitialMenuTraffic();

    if (!this.isSoftwareGl) {
      renderer.compile(this.scene, this.camera);
    }
  }

  private buildTrackEnvironment(): void {
    // Main asphalt road
    const roadMat = new THREE.MeshStandardMaterial({
      map: this.textures.asphaltMap,
      roughnessMap: this.textures.asphaltRoughness,
      roughness: 0.92,
      metalness: 0.04,
    });
    const road = new THREE.Mesh(new THREE.PlaneGeometry(15, 340), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, -125);
    road.receiveShadow = true;
    this.scene.add(road);

    // Red & white FIA rumble curbs on both edges
    const curbMat = new THREE.MeshStandardMaterial({
      map: this.textures.curbMap,
      roughness: 0.72,
      metalness: 0.02,
    });
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 340), curbMat);
      curb.position.set(side * 8.05, 0.03, -125);
      curb.receiveShadow = true;
      this.scene.add(curb);
    }

    // Wide manicured grass ground extending to horizon
    const grassMat = new THREE.MeshStandardMaterial({
      map: this.textures.grassMap,
      roughness: 0.96,
      metalness: 0,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(520, 480), grassMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.06, -135);
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Distant rolling green hills along both sides (natural outdoor perimeter)
    const hillMat = new THREE.MeshStandardMaterial({
      color: 0x3f8440,
      roughness: 0.95,
      metalness: 0,
    });
    const farHillMat = new THREE.MeshStandardMaterial({
      color: 0x5c9466,
      roughness: 0.98,
      metalness: 0,
    });
    for (const side of [-1, 1]) {
      for (let i = 0; i < 12; i++) {
        const radius = 26 + (i % 3) * 14;
        const hill = new THREE.Mesh(
          new THREE.SphereGeometry(radius, 14, 10),
          i % 2 === 0 ? hillMat : farHillMat,
        );
        hill.scale.set(1.25, 0.42 + (i % 4) * 0.09, 1.8);
        hill.position.set(side * (62 + (i % 3) * 22), -2.5, -i * 28 + 10);
        this.scene.add(hill);
      }
    }

    // Crisp dashed white lane divider stripes
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0xf4f7fa,
      roughness: 0.55,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const stripeGeo = new THREE.BoxGeometry(0.18, 0.025, 5.2);
    for (let z = -268; z < 28; z += 12) {
      for (const x of [-2.5, 2.5]) {
        const m = new THREE.Mesh(stripeGeo, stripeMat);
        m.position.set(x, 0.02, z);
        this.scene.add(m);
        this.laneMarks.push(m);
      }
    }

    // Guardrail segments flanking both curbs
    for (let z = -264; z < 36; z += 12) {
      for (const side of [-1, 1]) {
        const rail = createGuardrailSegment();
        rail.position.set(side * 9.35, 0, z);
        this.scene.add(rail);
        this.guardrails.push(rail);
      }
    }

    // Overhead Grand Prix Gantry Arches
    for (const z of [-45, -155, -265]) {
      const gantry = createOverheadGantry(this.textures);
      gantry.position.set(0, 0, z);
      this.scene.add(gantry);
      this.gantries.push(gantry);
    }

    // Grandstands along the right/left flanks
    const standConfigs = [
      { x: 18.5, z: -65, rotY: Math.PI },
      { x: -18.5, z: -135, rotY: 0 },
      { x: 18.5, z: -205, rotY: Math.PI },
    ];
    for (const cfg of standConfigs) {
      const stand = createGrandstand();
      stand.position.set(cfg.x, 0, cfg.z);
      stand.rotation.y = cfg.rotY;
      this.scene.add(stand);
      this.grandstands.push(stand);
    }

    // Trackside braking distance marker boards (150, 100, 50)
    const labels: Array<'150' | '100' | '50'> = ['150', '100', '50'];
    const postMat = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.6 });
    for (let i = 0; i < 6; i++) {
      const label = labels[i % 3];
      const boardGroup = new THREE.Group();
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.35, 0.12), postMat);
      post.position.y = 0.675;
      boardGroup.add(post);
      const faceMat = new THREE.MeshStandardMaterial({
        map: this.textures.distanceBoardMaps[label],
        roughness: 0.4,
      });
      const plate = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.88, 0.1), [
        postMat,
        postMat,
        postMat,
        postMat,
        faceMat,
        faceMat,
      ]);
      plate.position.y = 1.48;
      plate.castShadow = true;
      boardGroup.add(plate);
      const side = i % 2 === 0 ? -1 : 1;
      boardGroup.position.set(side * 10.6, 0, -25 - i * 48);
      this.scene.add(boardGroup);
      this.distanceBoards.push(boardGroup);
    }

    // Layered pine trees flanking the circuit
    for (let i = 0; i < 38; i++) {
      for (const side of [-1, 1]) {
        const tree = createTreeCluster(i + (side > 0 ? 2 : 0));
        const scale = 0.84 + Math.random() * 0.42;
        tree.scale.setScalar(scale);
        tree.position.set(side * (13.2 + Math.random() * 14), 0, -i * 8.2 - Math.random() * 3 + 18);
        tree.rotation.y = Math.random() * Math.PI * 2;
        this.scene.add(tree);
        this.trees.push(tree);
      }
    }
  }

  private spawnInitialMenuTraffic(): void {
    this.spawnOpponent(-78, 0);
    this.spawnOpponent(-118, 2);
  }

  private getLivery(id: PlayerLiveryId) {
    return PLAYER_LIVERIES.find((l) => l.id === id) ?? PLAYER_LIVERIES[0];
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    if (this.phase === 'playing') {
      this.phase = 'paused';
    }
    this.pushHud(true);
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    this.pushHud(true);
  };

  private handleResize = (): void => {
    if (!this.renderer || this.isDisposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const key = e.key.toLowerCase();
    if (['arrowleft', 'arrowright', 'arrowdown', 'arrowup', ' '].includes(key)) {
      e.preventDefault();
    }

    this.keys[key] = true;
    this.audio.unlock();

    if (e.repeat) return;

    if (key === 'c') {
      this.cycleCamera();
    } else if (key === 'm') {
      this.toggleMute();
    } else if (key === 'p' || key === 'escape') {
      if (this.phase === 'playing') this.pauseGame();
      else if (this.phase === 'paused') this.resumeGame();
    } else if (key === ' ' || key === 'enter') {
      if (this.phase === 'menu' || this.phase === 'gameover') {
        this.startGame();
      } else if (this.phase === 'paused') {
        this.resumeGame();
      }
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys[e.key.toLowerCase()] = false;
  };

  // --- Public API for React UI ---

  public startGame(): void {
    this.audio.unlock();
    this.clearDynamicEntities();

    this.playerRig.root.position.set(0, 0, 5);
    this.playerRig.bodyTilt.rotation.set(0, 0, 0);
    this.playerRig.setBoostVisual(0, 0);
    this.playerRig.setBrakeVisual(false);

    this.speed = MIN_SPEED;
    this.score = 0;
    this.elapsed = 0;
    this.boostLeft = 0;
    this.boostClock = BOOST_INTERVAL;
    this.spawnClock = 0.65;
    this.lastSpawnLane = -1;
    this.secondLastSpawnLane = -1;
    this.passedCount = 0;
    this.smashCount = 0;
    this.nearMissCount = 0;
    this.newRecord = false;
    this.cameraShake = 0;
    this.hitstopTimer = 0;
    this.currentSteer = 0;
    this.eventBanner = null;
    this.eventBannerTimer = 0;
    this.phase = 'playing';

    this.audio.playStart();
    this.pushHud(true);
  }

  public pauseGame(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.audio.updateEngine(0, false, false, false);
    this.pushHud(true);
  }

  public resumeGame(): void {
    if (this.phase !== 'paused') return;
    this.audio.unlock();
    this.phase = 'playing';
    this.lastFrameTime = performance.now();
    this.pushHud(true);
  }

  public setLeftHeld(held: boolean): void {
    this.audio.unlock();
    this.leftHeld = held;
  }

  public setRightHeld(held: boolean): void {
    this.audio.unlock();
    this.rightHeld = held;
  }

  public setBraking(held: boolean): void {
    this.audio.unlock();
    this.touchBraking = held;
  }

  public cycleCamera(): void {
    const order: CameraMode[] = ['chase', 'cockpit', 'high'];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    this.pushHud(true);
  }

  public toggleMute(): void {
    this.audio.unlock();
    const next = !this.audio.isMuted();
    this.audio.setMuted(next);
    this.stats.muted = next;
    saveStats(this.stats);
    this.pushHud(true);
  }

  public setLivery(id: PlayerLiveryId): void {
    const livery = this.getLivery(id);
    this.stats.liveryId = livery.id;
    saveStats(this.stats);
    this.playerRig.setLivery(livery.primary, livery.secondary, livery.accent);
    this.pushHud(true);
  }

  // --- Gameplay Helpers ---

  private showBanner(label: string, points: string, tone: 'gold' | 'cyan' | 'red'): void {
    this.bannerCounter += 1;
    this.eventBanner = { id: this.bannerCounter, label, points, tone };
    this.eventBannerTimer = 1.35;
    this.pushHud(true);
  }

  private clearDynamicEntities(): void {
    for (const o of this.opponents) this.scene.remove(o.rig.root);
    for (const p of this.pickups) this.scene.remove(p.rig.root);
    for (const pt of this.particles) this.scene.remove(pt.mesh);
    this.opponents.length = 0;
    this.pickups.length = 0;
    this.particles.length = 0;
  }

  private spawnOpponent(forcedZ?: number, forcedLane?: number): void {
    let laneIdx: number;
    if (typeof forcedLane === 'number') {
      laneIdx = forcedLane;
    } else {
      // Avoid 3 consecutive spawns in the same lane to keep traffic flowing dynamically
      let candidates = [0, 1, 2];
      if (this.lastSpawnLane === this.secondLastSpawnLane && this.lastSpawnLane >= 0) {
        candidates = candidates.filter((c) => c !== this.lastSpawnLane);
      }
      // Also avoid blocking all 3 lanes within the same narrow Z band
      const spawnZ = -132 - Math.random() * 18;
      const blockedLanes = new Set<number>();
      for (const o of this.opponents) {
        if (Math.abs(o.rig.root.position.z - spawnZ) < 16) {
          blockedLanes.add(o.lane);
        }
      }
      const open = candidates.filter((c) => !blockedLanes.has(LANES[c]));
      if (open.length === 0) return;
      laneIdx = open[Math.floor(Math.random() * open.length)];
    }

    this.secondLastSpawnLane = this.lastSpawnLane;
    this.lastSpawnLane = laneIdx;

    const palette = OPPONENT_PALETTES[Math.floor(Math.random() * OPPONENT_PALETTES.length)];
    const rig = createFormulaCar(palette, this.textures, false);
    const scale = 0.94 + Math.random() * 0.08;
    rig.root.scale.setScalar(scale);
    const lane = LANES[laneIdx];
    const z = typeof forcedZ === 'number' ? forcedZ : -136 - Math.random() * 20;
    rig.root.position.set(lane, 0, z);
    rig.root.rotation.y = Math.PI; // oncoming
    this.scene.add(rig.root);

    this.opponents.push({
      rig,
      lane,
      passed: false,
      nearMissed: false,
      extraSpeed: 8 + Math.random() * 6,
    });
  }

  private spawnBoost(): void {
    const lane = LANES[Math.floor(Math.random() * LANES.length)];
    const rig = createBoostPickup();
    rig.root.position.set(lane, 1.25, -142);
    this.scene.add(rig.root);
    this.pickups.push({
      rig,
      lane,
      baseY: 1.25,
      phase: Math.random() * Math.PI * 2,
    });
  }

  private spawnBurst(pos: THREE.Vector3, mode: 'smash' | 'boost' | 'crash' | 'nearmiss'): void {
    const count = mode === 'crash' ? 28 : mode === 'smash' ? 22 : mode === 'boost' ? 16 : 8;
    for (let i = 0; i < count; i++) {
      let mat = this.particleMats[i % 3];
      let geo: THREE.BufferGeometry = this.debrisGeo;
      let speedSpread = 12;
      let upBoost = 10;

      if (mode === 'boost') {
        mat = this.particleMats[1];
        geo = this.sparkGeo;
        speedSpread = 9;
        upBoost = 7;
      } else if (mode === 'nearmiss') {
        mat = this.particleMats[3];
        geo = this.sparkGeo;
        speedSpread = 7;
        upBoost = 4;
      } else if (mode === 'crash') {
        speedSpread = 14;
        upBoost = 11;
      }

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos);
      const scale = mode === 'nearmiss' ? 0.75 : 0.7 + Math.random() * 1.1;
      mesh.scale.setScalar(scale);
      this.scene.add(mesh);

      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * speedSpread,
          Math.random() * upBoost + 2.5,
          (Math.random() - 0.5) * speedSpread,
        ),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
        ),
        life: 0.6 + Math.random() * 0.55,
        maxLife: 1.1,
      });
    }
  }

  private triggerGameOver(): void {
    this.phase = 'gameover';
    this.cameraShake = 1.1;
    const crashPos = _vec3.copy(this.playerRig.root.position).setY(0.95);
    this.spawnBurst(crashPos, 'crash');
    this.audio.playCrash();
    this.audio.updateEngine(0, false, false, false);

    const finalScore = Math.floor(this.score);
    if (finalScore > this.stats.bestScore) {
      this.stats.bestScore = finalScore;
      this.newRecord = true;
    }
    if (this.smashCount > this.stats.bestSmashes) {
      this.stats.bestSmashes = this.smashCount;
    }
    saveStats(this.stats);
    this.pushHud(true);
  }

  private isBraking(): boolean {
    return this.touchBraking || Boolean(this.keys['s'] || this.keys['arrowdown']);
  }

  private updateScrollEnvironment(worldDeltaZ: number): void {
    // Scroll procedural maps seamlessly toward the camera (+Z)
    // Road plane length = 340, repeat.y = 18 => 1 unit Z = 18/340 UV
    this.textures.asphaltMap.offset.y += worldDeltaZ * (18 / 340);
    this.textures.asphaltRoughness.offset.y += worldDeltaZ * (18 / 340);
    this.textures.curbMap.offset.y += worldDeltaZ * (40 / 340);
    this.textures.grassMap.offset.y += worldDeltaZ * (36 / 480);

    for (const m of this.laneMarks) {
      m.position.z += worldDeltaZ;
      if (m.position.z > 24) m.position.z -= 300;
    }
    for (const r of this.guardrails) {
      r.position.z += worldDeltaZ;
      if (r.position.z > 36) r.position.z -= 300;
    }
    for (const t of this.trees) {
      t.position.z += worldDeltaZ;
      if (t.position.z > 28) t.position.z -= 312;
    }
    for (const g of this.gantries) {
      g.position.z += worldDeltaZ;
      if (g.position.z > 34) g.position.z -= 330;
    }
    for (const s of this.grandstands) {
      s.position.z += worldDeltaZ;
      if (s.position.z > 42) s.position.z -= 210;
    }
    for (const b of this.distanceBoards) {
      b.position.z += worldDeltaZ;
      if (b.position.z > 26) b.position.z -= 288;
    }
  }

  private update(dt: number): void {
    this.runTime += dt;

    if (this.eventBannerTimer > 0) {
      this.eventBannerTimer -= dt;
      if (this.eventBannerTimer <= 0) {
        this.eventBanner = null;
        this.pushHud(true);
      }
    }

    // Update debris / spark particles even after crash
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.vel.y -= 26 * dt;
      p.mesh.rotation.x += p.rotVel.x * dt;
      p.mesh.rotation.y += p.rotVel.y * dt;
      p.mesh.rotation.z += p.rotVel.z * dt;
      const ratio = Math.max(0, p.life / p.maxLife);
      p.mesh.scale.multiplyScalar(0.985);
      if (p.mesh.position.y < 0.08) {
        p.mesh.position.y = 0.08;
        p.vel.y *= -0.35;
      }
      if (p.life <= 0 || ratio <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      }
    }

    this.cameraShake = THREE.MathUtils.damp(this.cameraShake, 0, 8, dt);

    // Live animated menu / attract mode
    if (this.phase === 'menu') {
      this.attractTime += dt;
      const cruiseSpeed = 105;
      const worldDeltaZ = cruiseSpeed * 0.14 * dt;
      this.updateScrollEnvironment(worldDeltaZ);
      this.wheelSpinAngle -= worldDeltaZ * 2.4;
      for (const w of this.playerRig.wheels) w.rotation.x = this.wheelSpinAngle;

      // Drift gently across track center
      const idleX = Math.sin(this.attractTime * 0.55) * 2.1;
      this.playerRig.root.position.x = idleX;
      this.playerRig.bodyTilt.rotation.z = -Math.cos(this.attractTime * 0.55) * 0.05;
      this.playerRig.setBoostVisual(0, this.runTime);

      // Move distant ambient cars on menu
      for (let i = this.opponents.length - 1; i >= 0; i--) {
        const o = this.opponents[i];
        o.rig.root.position.z += worldDeltaZ + 12 * dt;
        for (const w of o.rig.wheels) w.rotation.x -= (worldDeltaZ + 12 * dt) * 2.4;
        if (o.rig.root.position.z > 28) {
          this.scene.remove(o.rig.root);
          this.opponents.splice(i, 1);
          this.spawnOpponent(-138, i % 2 === 0 ? 0 : 2);
        }
      }

      // Smooth sunlit hero camera showcasing the Formula car
      const camX = Math.sin(this.attractTime * 0.28) * 3.8 + idleX * 0.4;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, camX, 2.2, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 3.6 + Math.sin(this.attractTime * 0.4) * 0.35, 2.2, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, 11.4, 2.2, dt);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 54, 2.5, dt);
      this.camera.updateProjectionMatrix();
      _lookAt.set(idleX * 0.55, 0.9, -4);
      this.camera.lookAt(_lookAt);
      this.audio.updateEngine(0, false, false, false);
      return;
    }

    if (this.phase !== 'playing') {
      // Gentle settle on gameover / pause
      if (this.phase === 'gameover') {
        const shakeX = (Math.random() - 0.5) * this.cameraShake * 0.6;
        const shakeY = (Math.random() - 0.5) * this.cameraShake * 0.4;
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.playerRig.root.position.x * 0.35 + shakeX, 3.5, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 6.2 + shakeY, 3.5, dt);
        this.camera.lookAt(this.playerRig.root.position.x * 0.45, 0.85, 2.0);
      }
      this.audio.updateEngine(0, false, false, false);
      return;
    }

    // Brief hitstop punch on big Unstoppable smash
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    // --- Active Racing Update ---
    this.elapsed += dt;
    this.speed = Math.min(MAX_SPEED, MIN_SPEED + Math.floor(this.elapsed / 2) * 9);
    const braking = this.isBraking();
    const boostBonus = this.boostLeft > 0 ? 1.18 : 1.0;
    const actualSpeed = this.speed * (braking ? 0.48 : 1.0) * boostBonus;
    const speedRatio = Math.min(1, Math.max(0, (actualSpeed - 60) / (MAX_SPEED * 1.18 - 60)));

    this.score += actualSpeed * dt * 0.08;

    // Steering input with smooth banking & front wheel turn
    const steerInput =
      (this.rightHeld || this.keys['d'] || this.keys['arrowright'] ? 1 : 0) -
      (this.leftHeld || this.keys['a'] || this.keys['arrowleft'] ? 1 : 0);

    this.currentSteer = THREE.MathUtils.damp(this.currentSteer, steerInput, 11, dt);
    const nextX = this.playerRig.root.position.x + steerInput * 11.2 * dt;
    this.playerRig.root.position.x = THREE.MathUtils.clamp(nextX, -5.65, 5.65);

    this.playerRig.bodyTilt.rotation.z = THREE.MathUtils.damp(
      this.playerRig.bodyTilt.rotation.z,
      -this.currentSteer * 0.14,
      8,
      dt,
    );
    this.playerRig.bodyTilt.rotation.y = THREE.MathUtils.damp(
      this.playerRig.bodyTilt.rotation.y,
      -this.currentSteer * 0.075,
      9,
      dt,
    );
    this.playerRig.bodyTilt.rotation.x = THREE.MathUtils.damp(
      this.playerRig.bodyTilt.rotation.x,
      braking ? -0.035 : this.boostLeft > 0 ? 0.028 : 0,
      7,
      dt,
    );
    for (const pivot of this.playerRig.frontWheelPivots) {
      pivot.rotation.y = -this.currentSteer * 0.26;
    }

    // Road scroll & spinning slicks
    const worldDeltaZ = actualSpeed * 0.135 * dt;
    this.updateScrollEnvironment(worldDeltaZ);
    this.wheelSpinAngle -= worldDeltaZ * 2.65;
    for (const w of this.playerRig.wheels) w.rotation.x = this.wheelSpinAngle;

    // Speed lines visibility scaled with speed/boost
    const lineAlpha = Math.max(0, (speedRatio - 0.35) * (this.boostLeft > 0 ? 0.62 : 0.36));
    if (this.speedLines.length > 0) {
      (this.speedLines[0].mesh.material as THREE.MeshBasicMaterial).opacity = lineAlpha;
      for (const sl of this.speedLines) {
        sl.mesh.position.z += worldDeltaZ * sl.speedMult;
        if (sl.mesh.position.z > 22) {
          sl.mesh.position.z = -95 - Math.random() * 25;
        }
      }
    }

    // Boost & brake visuals
    this.playerRig.setBrakeVisual(braking);
    if (this.boostLeft > 0) {
      this.boostLeft = Math.max(0, this.boostLeft - dt);
      this.playerRig.setBoostVisual(Math.min(1, this.boostLeft), this.runTime);
    } else {
      this.playerRig.setBoostVisual(0, this.runTime);
    }

    // Update engine audio
    this.audio.updateEngine(speedRatio, true, braking, this.boostLeft > 0);

    // Spawn traffic & golden boost pickup
    this.spawnClock -= dt;
    if (this.spawnClock <= 0) {
      this.spawnOpponent();
      this.spawnClock = Math.max(0.62, 1.38 - (this.speed - MIN_SPEED) * 0.0038);
    }

    this.boostClock -= dt;
    if (this.boostClock <= 0) {
      this.spawnBoost();
      this.boostClock = BOOST_INTERVAL;
    }

    // Update oncoming opponents
    const px = this.playerRig.root.position.x;
    const pz = this.playerRig.root.position.z;
    for (let i = this.opponents.length - 1; i >= 0; i--) {
      const o = this.opponents[i];
      const dzMove = worldDeltaZ + o.extraSpeed * dt;
      o.rig.root.position.z += dzMove;
      for (const w of o.rig.wheels) w.rotation.x -= dzMove * 2.5;

      const oz = o.rig.root.position.z;
      const ox = o.rig.root.position.x;
      const dx = Math.abs(ox - px);
      const dz = Math.abs(oz - pz);

      // Passed check (+20) & Near-Miss bonus (+35)
      if (!o.passed && oz > pz + 2.75) {
        o.passed = true;
        this.passedCount += 1;
        this.score += 20;
        if (!o.nearMissed && dx < 2.55) {
          o.nearMissed = true;
          this.nearMissCount += 1;
          this.score += 35;
          this.audio.playNearMiss();
          _vec3.set((ox + px) * 0.5, 0.75, pz);
          this.spawnBurst(_vec3, 'nearmiss');
          this.showBanner('NEAR MISS', '+35', 'cyan');
        }
      }

      if (oz > 24) {
        this.scene.remove(o.rig.root);
        this.opponents.splice(i, 1);
        continue;
      }

      // Tight, fair open-wheel collision box
      if (dx < 1.62 && dz < 3.15) {
        if (this.boostLeft > 0) {
          _vec3.set(ox, 1.0, oz);
          this.spawnBurst(_vec3, 'smash');
          this.scene.remove(o.rig.root);
          this.opponents.splice(i, 1);
          this.smashCount += 1;
          this.score += 100;
          this.cameraShake = 0.55;
          this.hitstopTimer = 0.028;
          this.audio.playSmash();
          this.showBanner('SMASH!', '+100', 'gold');
        } else {
          this.triggerGameOver();
          break;
        }
      }
    }

    // Update golden boost pickups
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.rig.root.position.z += worldDeltaZ + 11 * dt;
      p.phase += dt * 3.4;
      p.rig.root.position.y = p.baseY + Math.sin(p.phase) * 0.18;
      p.rig.outerRing.rotation.y += dt * 2.6;
      p.rig.outerRing.rotation.x += dt * 1.1;
      p.rig.innerRing.rotation.z -= dt * 3.5;
      p.rig.core.rotation.y -= dt * 4.2;
      p.rig.core.rotation.x += dt * 2.1;

      if (p.rig.root.position.z > 20) {
        this.scene.remove(p.rig.root);
        this.pickups.splice(i, 1);
        continue;
      }

      if (
        Math.abs(p.rig.root.position.x - px) < 1.65 &&
        Math.abs(p.rig.root.position.z - pz) < 2.65
      ) {
        this.boostLeft = BOOST_DURATION;
        this.spawnBurst(p.rig.root.position.clone(), 'boost');
        this.scene.remove(p.rig.root);
        this.pickups.splice(i, 1);
        this.audio.playBoostPickup();
        this.cameraShake = 0.32;
        this.showBanner('UNSTOPPABLE', '5.0s', 'gold');
      }
    }

    // Dynamic Camera Choreography
    const shakeX = (Math.random() - 0.5) * this.cameraShake * 0.45;
    const shakeY = (Math.random() - 0.5) * this.cameraShake * 0.32;

    if (this.cameraMode === 'chase') {
      const targetX = px * 0.48 + shakeX;
      const targetY = 5.45 + speedRatio * 0.35 + shakeY;
      const targetZ = 12.6 + (this.boostLeft > 0 ? 0.55 : 0);
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, targetX, 5.5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, targetY, 5.5, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, targetZ, 4.0, dt);
      const targetFov = 60 + speedRatio * 14 + (this.boostLeft > 0 ? 7 : 0);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4.0, dt);
      this.camera.rotation.z = THREE.MathUtils.damp(this.camera.rotation.z, -this.currentSteer * 0.032, 6, dt);
      this.camera.updateProjectionMatrix();
      _lookAt.set(px * 0.32, 0.95, -14);
      this.camera.lookAt(_lookAt);
    } else if (this.cameraMode === 'cockpit') {
      this.camera.position.x = px + shakeX * 0.4;
      this.camera.position.y = 1.48 + shakeY * 0.4;
      this.camera.position.z = pz - 0.15;
      const targetFov = 70 + speedRatio * 16 + (this.boostLeft > 0 ? 8 : 0);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4.5, dt);
      this.camera.updateProjectionMatrix();
      _lookAt.set(px + this.currentSteer * 1.4, 0.95, -24);
      this.camera.lookAt(_lookAt);
      this.camera.rotation.z = THREE.MathUtils.damp(this.camera.rotation.z, -this.currentSteer * 0.045, 7, dt);
    } else {
      // High broadcast cam
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, px * 0.25 + shakeX, 3.8, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 12.8 + shakeY, 3.8, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, 17.5, 3.8, dt);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 54 + speedRatio * 8, 4.0, dt);
      this.camera.updateProjectionMatrix();
      _lookAt.set(px * 0.18, 0.5, -16);
      this.camera.lookAt(_lookAt);
    }

    // Throttled HUD updates (~20Hz smooth without React churn)
    const now = performance.now();
    if (now - this.lastHudPush >= 50) {
      this.pushHud(false);
    }
  }

  private pushHud(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastHudPush < 45) return;
    this.lastHudPush = now;

    const braking = this.phase === 'playing' && this.isBraking();
    const boostBonus = this.boostLeft > 0 ? 1.18 : 1.0;
    const actualSpeed = this.phase === 'playing' ? this.speed * (braking ? 0.48 : 1.0) * boostBonus : 0;
    const speedKmh = Math.round(actualSpeed * SPEED_DISPLAY_MULT);
    const maxDisplayKmh = Math.round(MAX_SPEED * 1.18 * SPEED_DISPLAY_MULT);
    const speedRatio = Math.max(0, Math.min(1, speedKmh / maxDisplayKmh));
    const gear = speedKmh === 0 ? 1 : Math.min(8, Math.max(1, Math.floor((speedKmh / 430) * 7) + 1));

    this.onHudUpdate({
      phase: this.phase,
      speedKmh,
      speedRatio,
      gear,
      score: Math.floor(this.score),
      bestScore: Math.max(this.stats.bestScore, Math.floor(this.score)),
      nextBoostSec: Math.max(0, Math.ceil(this.boostClock)),
      nextBoostProgress: Math.max(0, Math.min(1, 1 - this.boostClock / BOOST_INTERVAL)),
      boostLeft: this.boostLeft,
      boostDuration: BOOST_DURATION,
      passedCount: this.passedCount,
      smashCount: this.smashCount,
      nearMissCount: this.nearMissCount,
      newRecord: this.newRecord,
      braking,
      cameraMode: this.cameraMode,
      muted: this.audio.isMuted(),
      liveryId: this.stats.liveryId,
      contextLost: this.contextLost,
      webglUnavailable: this.webglUnavailable,
      eventBanner: this.eventBanner,
    });
  }

  private afterDraw(cb: () => void): void {
    if (!this.renderer) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const poll = () => {
      if (this.isDisposed) {
        gl.deleteSync(sync);
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.isDisposed || !this.renderer) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    if (!this.contextLost) {
      this.update(dt);
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = window.requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.isDisposed = true;
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);

    this.audio.dispose();

    if (this.renderer) {
      this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
      this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
      if (this.renderer.domElement.parentNode === this.container) {
        this.container.removeChild(this.renderer.domElement);
      }
      this.renderer.dispose();
    }

    this.textures?.dispose();
    this.debrisGeo?.dispose();
    this.sparkGeo?.dispose();
    this.particleMats.forEach((m) => m.dispose());
  }
}
