export type GamePhase = 'menu' | 'playing' | 'paused' | 'gameover';

export type CameraMode = 'chase' | 'cockpit' | 'high';

export type PlayerLiveryId = 'crimson' | 'cobalt' | 'papaya' | 'emerald';

export interface PlayerLivery {
  id: PlayerLiveryId;
  label: string;
  primary: number;
  secondary: number;
  accent: number;
  swatchHex: string;
}

export const PLAYER_LIVERIES: readonly PlayerLivery[] = [
  {
    id: 'crimson',
    label: 'Scuderia Red',
    primary: 0xe31835,
    secondary: 0x151a22,
    accent: 0xffd21c,
    swatchHex: '#e31835',
  },
  {
    id: 'cobalt',
    label: 'Alpine Blue',
    primary: 0x0f6ef2,
    secondary: 0x0e1928,
    accent: 0x38bdf8,
    swatchHex: '#0f6ef2',
  },
  {
    id: 'papaya',
    label: 'Papaya Orange',
    primary: 0xf97316,
    secondary: 0x171b21,
    accent: 0xfef08a,
    swatchHex: '#f97316',
  },
  {
    id: 'emerald',
    label: 'British Green',
    primary: 0x0d7a56,
    secondary: 0x11171a,
    accent: 0xf5c518,
    swatchHex: '#0d7a56',
  },
];

export interface EventBanner {
  id: number;
  label: string;
  points: string;
  tone: 'gold' | 'cyan' | 'red';
}

export interface HudSnapshot {
  phase: GamePhase;
  speedKmh: number;
  speedRatio: number; // 0..1 relative to max speed
  gear: number;
  score: number;
  bestScore: number;
  nextBoostSec: number;
  nextBoostProgress: number; // 0..1 approaching next boost
  boostLeft: number; // 0..5
  boostDuration: number;
  passedCount: number;
  smashCount: number;
  nearMissCount: number;
  newRecord: boolean;
  braking: boolean;
  cameraMode: CameraMode;
  muted: boolean;
  liveryId: PlayerLiveryId;
  contextLost: boolean;
  webglUnavailable: boolean;
  eventBanner: EventBanner | null;
}

export interface PersistedStats {
  bestScore: number;
  bestSmashes: number;
  liveryId: PlayerLiveryId;
  muted: boolean;
}
