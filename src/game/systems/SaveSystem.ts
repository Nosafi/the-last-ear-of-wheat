import { CARRIERS, LANDMARKS, PRODUCTION, SECRETS, TOOLS, WORLD } from '../config';
import type { GameData, GameSave } from '../types';
import type { FieldGrid } from '../world/FieldGrid';
import { isCampCell } from '../world/FieldGrid';

const DB_NAME = 'the-last-ear-of-wheat';
const STORE = 'saves';
const CURRENT = 'current';
const BACKUP = 'backup';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('IndexedDB blocked'));
  });
}

function transaction(store: IDBObjectStore): Promise<void> {
  return new Promise((resolve, reject) => {
    store.transaction.oncomplete = () => resolve();
    store.transaction.onerror = () => reject(store.transaction.error);
    store.transaction.onabort = () => reject(store.transaction.error);
  });
}

function finite(value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

export function validateSave(save: GameSave | null | undefined): save is GameSave {
  if (!save || save.version !== 1 || !(save.fieldRemaining instanceof Uint32Array) || save.fieldRemaining.length !== WORLD.cells) return false;
  for (let i = 0; i < WORLD.cells; i++) {
    const value = save.fieldRemaining[i];
    if (!Number.isInteger(value) || value < 0 || value > WORLD.earsPerCell) return false;
    const x = i % WORLD.gridSize;
    const z = Math.floor(i / WORLD.gridSize);
    if (isCampCell(x, z) && value !== 0) return false;
  }
  const numbers: unknown[] = [save.playTimeSeconds, save.carriedEars, save.hopperEars, save.grainBuffer, save.flourBuffer,
    save.directEarsRemainder, save.coins, save.lifetimeCoins, save.breadDelivered, save.harvestedEars, save.unloadCount, save.purchaseCount];
  if (!numbers.every(n => finite(n))) return false;
  if (!finite(save.productionTier, 0, PRODUCTION.length - 1) || !Number.isInteger(save.productionTier)) return false;
  if (!finite(save.highestCarrier, 0, CARRIERS.length - 1) || !Number.isInteger(save.highestCarrier)) return false;
  if (!finite(save.highestCompletedOrder, -1, 7) || !Number.isInteger(save.highestCompletedOrder)) return false;
  if (save.carriedEars > CARRIERS[save.highestCarrier].capacity) return false;
  if (!Array.isArray(save.ownedTools) || save.ownedTools.some(id => !Number.isInteger(id) || !TOOLS[id]) || new Set(save.ownedTools).size !== save.ownedTools.length) return false;
  if (!Array.isArray(save.foundSecrets) || !Array.isArray(save.activatedLandmarks) || !Array.isArray(save.vehicleStates)) return false;
  const secretIds = new Set(SECRETS.map(secret => secret.id));
  const landmarkIds = new Set(LANDMARKS.map(landmark => landmark.id));
  if (save.foundSecrets.some(id => typeof id !== 'string' || !secretIds.has(id)) || new Set(save.foundSecrets).size !== save.foundSecrets.length) return false;
  if (save.activatedLandmarks.some(id => typeof id !== 'string' || !landmarkIds.has(id)) || new Set(save.activatedLandmarks).size !== save.activatedLandmarks.length) return false;
  if (save.vehicleStates.length !== 3 || save.vehicleStates.some(vehicle => !vehicle || !Number.isInteger(vehicle.toolId) || vehicle.toolId < 5 || vehicle.toolId > 7 ||
    !finite(vehicle.x, -300, 300) || !finite(vehicle.y, -10, 100) || !finite(vehicle.z, -300, 300) || !finite(vehicle.yaw, -100000, 100000) || typeof vehicle.purchased !== 'boolean')) return false;
  if (!Number.isInteger(save.selectedHandTool) || save.selectedHandTool < 0 || save.selectedHandTool > 4 || !save.ownedTools.includes(save.selectedHandTool)) return false;
  if (save.activeVehicle !== null && (!Number.isInteger(save.activeVehicle) || !save.vehicleStates.some(vehicle => vehicle.toolId === save.activeVehicle && vehicle.purchased))) return false;
  if (!finite(save.updatedAt)) return false;
  if (!save.playerTransform || !finite(save.playerTransform.x, -300, 300) || !finite(save.playerTransform.y, -10, 100) || !finite(save.playerTransform.z, -300, 300)) return false;
  if (!Object.values(save.productionRemainders ?? {}).every(v => finite(v, 0, 1))) return false;
  return true;
}

function copySave(data: GameData, grid: FieldGrid): GameSave {
  return {
    ...structuredClone(data), fieldRemaining: new Uint32Array(grid.remaining), updatedAt: Date.now(),
  };
}

export class SaveSystem {
  async save(data: GameData, grid: FieldGrid): Promise<void> {
    const db = await openDatabase();
    try {
      const previous = await this.get(db, CURRENT);
      const next = copySave(data, grid);
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      if (validateSave(previous)) store.put(previous, BACKUP);
      store.put(next, CURRENT);
      await transaction(store);
    } finally { db.close(); }
  }

  private get(db: IDBDatabase, key: string): Promise<GameSave | undefined> {
    return new Promise((resolve, reject) => {
      const request = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
      request.onsuccess = () => resolve(request.result as GameSave | undefined);
      request.onerror = () => reject(request.error);
    });
  }

  async load(): Promise<{ save: GameSave | null; recovered: boolean }> {
    const db = await openDatabase();
    try {
      const current = await this.get(db, CURRENT);
      if (validateSave(current)) return { save: current, recovered: false };
      const backup = await this.get(db, BACKUP);
      if (validateSave(backup)) return { save: backup, recovered: true };
      return { save: null, recovered: false };
    } finally { db.close(); }
  }

  async hasSave(): Promise<boolean> {
    try { return (await this.load()).save !== null; } catch { return false; }
  }

  async clear(): Promise<void> {
    const db = await openDatabase();
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).clear();
      await transaction(tx.objectStore(STORE));
    } finally { db.close(); }
  }
}
