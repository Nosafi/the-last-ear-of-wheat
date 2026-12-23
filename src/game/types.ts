export type Language = 'ru' | 'en';
export type GameMode = 'BOOT' | 'TITLE' | 'LOADING' | 'PLAYING' | 'PAUSED' | 'VICTORY';
export type Panel = 'none' | 'shop' | 'map' | 'settings' | 'help' | 'museum';
export type QualitySetting = 'Auto' | 'High' | 'Medium' | 'Low';

export interface Vec3Data { x: number; y: number; z: number }
export interface SerializedTransform extends Vec3Data { yaw: number }
export interface SerializedVehicleState extends SerializedTransform { toolId: number; purchased: boolean }

export interface Settings {
  language: Language;
  masterVolume: number;
  musicVolume: number;
  effectsVolume: number;
  muted: boolean;
  sensitivity: number;
  invertY: boolean;
  fov: number;
  quality: QualitySetting;
  cameraBob: boolean;
  reducedMotion: boolean;
  uiScale: 100 | 125 | 150;
}

export interface GameData {
  version: number;
  seed: number;
  playTimeSeconds: number;
  carriedEars: number;
  hopperEars: number;
  grainBuffer: number;
  flourBuffer: number;
  productionRemainders: { thresher: number; mill: number; bakery: number };
  directEarsRemainder: number;
  coins: number;
  lifetimeCoins: number;
  breadDelivered: number;
  highestCompletedOrder: number;
  ownedTools: number[];
  highestCarrier: number;
  productionTier: number;
  selectedHandTool: number;
  foundSecrets: string[];
  activatedLandmarks: string[];
  detectorUnlocked: boolean;
  detectorEnabled: boolean;
  festivalSquareBuilt: boolean;
  victorySeen: boolean;
  unloadCount: number;
  purchaseCount: number;
  harvestedEars: number;
  playerTransform: SerializedTransform;
  vehicleStates: SerializedVehicleState[];
  activeVehicle: number | null;
  updatedAt: number;
}

export interface GameSave extends GameData { fieldRemaining: Uint32Array }

export interface NotificationData { id: number; key: string; values?: Record<string, string | number>; kind: 'info' | 'success' | 'warning' }
export interface InteractionData { key: string; values?: Record<string, string | number> }

export interface GameSnapshot {
  ready: boolean;
  mode: GameMode;
  panel: Panel;
  shopTab: 'tools' | 'carriers' | 'production' | 'settlement';
  hasSave: boolean;
  saveStatus: 'idle' | 'saving' | 'saved' | 'recovered' | 'error';
  fieldRemainingEars: number;
  clearedPercent: number;
  carriedEars: number;
  carrierCapacity: number;
  hopperEars: number;
  grainBuffer: number;
  flourBuffer: number;
  coins: number;
  lifetimeCoins: number;
  breadDelivered: number;
  orderIndex: number;
  productionTier: number;
  productionCapacity: number;
  ownedTools: number[];
  highestCarrier: number;
  selectedTool: number;
  foundSecrets: string[];
  revealedSecrets: string[];
  activatedLandmarks: string[];
  detectorUnlocked: boolean;
  detectorEnabled: boolean;
  detectorTarget: { id: string; distance: number; angle: number } | null;
  festivalSquareBuilt: boolean;
  victorySeen: boolean;
  cinematicDone: boolean;
  playTimeSeconds: number;
  harvestedEars: number;
  unloadCount: number;
  purchaseCount: number;
  playerPosition: Vec3Data;
  activeVehicle: number | null;
  vehicles: SerializedVehicleState[];
  settings: Settings;
  notification: NotificationData | null;
  interaction: InteractionData | null;
  hint: string | null;
  wheatHealth: { remainingEars: number; maxEars: number; opacity: number } | null;
  mapCells: Uint8Array;
  fps: number;
  drawCalls: number;
  triangles: number;
  wheatInstances: number;
  particles: number;
  dirtyChunks: number;
  renderer: string;
  debug: boolean;
}

export interface HarvestShape {
  kind: 'point' | 'sector' | 'rectangle';
  x: number;
  z: number;
  yaw: number;
  radius: number;
  angle: number;
  width: number;
  length: number;
}

export interface HarvestResult {
  amount: number;
  changedCells: number[];
  changedChunks: Set<number>;
}

export const DEFAULT_SETTINGS: Settings = {
  language: 'ru', masterVolume: 0.75, musicVolume: 0.35, effectsVolume: 0.75,
  muted: false, sensitivity: 0.0022, invertY: false, fov: 80, quality: 'Auto',
  cameraBob: true, reducedMotion: false, uiScale: 100,
};
