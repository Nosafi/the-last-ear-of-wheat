import { DEFAULT_SETTINGS } from './types';
import type { GameData, Settings } from './types';
import { POSITIONS, TOOLS, WORLD } from './config';

export function createNewData(): GameData {
  return {
    version: 1, seed: 1536, playTimeSeconds: 0, carriedEars: 0, hopperEars: 0,
    grainBuffer: 0, flourBuffer: 0,
    productionRemainders: { thresher: 0, mill: 0, bakery: 0 }, directEarsRemainder: 0,
    coins: 0, lifetimeCoins: 0, breadDelivered: 0, highestCompletedOrder: -1,
    ownedTools: [0], highestCarrier: 0, productionTier: 0, selectedHandTool: 0,
    foundSecrets: [], activatedLandmarks: [], detectorUnlocked: false, detectorEnabled: false,
    festivalSquareBuilt: false, victorySeen: false, unloadCount: 0, purchaseCount: 0, harvestedEars: 0,
    playerTransform: { ...POSITIONS.playerStart, yaw: Math.PI },
    vehicleStates: TOOLS.filter(tool => tool.id >= 5).map(tool => ({
      toolId: tool.id, purchased: false, x: POSITIONS.garage.x + (tool.id - 5) * 9, y: 0, z: POSITIONS.garage.z, yaw: Math.PI,
    })),
    activeVehicle: null, updatedAt: Date.now(),
  };
}

export function harvestHealthOpacity(age: number): number {
  if (age <= WORLD.harvestHealthHoldSeconds) return 1;
  const progress = (age - WORLD.harvestHealthHoldSeconds) / WORLD.harvestHealthFadeSeconds;
  return Math.max(0, 1 - progress);
}

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem('last-ear-settings');
    if (!raw) return { ...DEFAULT_SETTINGS };
    const value = JSON.parse(raw) as Partial<Settings>;
    return {
      ...DEFAULT_SETTINGS, ...value,
      language: value.language === 'en' ? 'en' : 'ru',
      masterVolume: finiteRange(value.masterVolume, 0, 1, DEFAULT_SETTINGS.masterVolume),
      musicVolume: finiteRange(value.musicVolume, 0, 1, DEFAULT_SETTINGS.musicVolume),
      effectsVolume: finiteRange(value.effectsVolume, 0, 1, DEFAULT_SETTINGS.effectsVolume),
      sensitivity: finiteRange(value.sensitivity, 0.0005, 0.006, DEFAULT_SETTINGS.sensitivity),
      fov: finiteRange(value.fov, 70, 100, DEFAULT_SETTINGS.fov),
      uiScale: value.uiScale === 125 || value.uiScale === 150 ? value.uiScale : 100,
      quality: ['Auto', 'High', 'Medium', 'Low'].includes(value.quality ?? '') ? value.quality! : 'Auto',
    };
  } catch { return { ...DEFAULT_SETTINGS }; }
}

function finiteRange(value: number | undefined, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
}

export function saveSettings(settings: Settings): void {
  try { localStorage.setItem('last-ear-settings', JSON.stringify(settings)); } catch { /* Settings remain active for this session. */ }
}
