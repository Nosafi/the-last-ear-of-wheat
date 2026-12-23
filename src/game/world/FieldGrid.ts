import { WORLD } from '../config';
import type { HarvestResult, HarvestShape } from '../types';

interface Candidate { index: number; weight: number; remaining: number }
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export function cellCenter(x: number, z: number): { x: number; z: number } {
  return { x: (x - WORLD.gridSize / 2 + 0.5) * WORLD.cellSize, z: (z - WORLD.gridSize / 2 + 0.5) * WORLD.cellSize };
}

export function isCampCell(x: number, z: number): boolean {
  return x >= WORLD.campMin && x <= WORLD.campMax && z >= WORLD.campMin && z <= WORLD.campMax;
}

export class FieldGrid {
  readonly remaining = new Uint32Array(WORLD.cells);
  totalRemaining: number = WORLD.totalEars;
  readonly dirtyChunks = new Set<number>();

  constructor(saved?: Uint32Array) {
    if (saved) {
      this.remaining.set(saved);
      this.totalRemaining = this.remaining.reduce((sum, value) => sum + value, 0);
      for (let i = 0; i < WORLD.cells; i++) if (this.remaining[i] !== WORLD.earsPerCell) this.dirtyChunks.add(this.chunkForIndex(i));
    } else this.reset();
  }

  reset(): void {
    for (let z = 0; z < WORLD.gridSize; z++) for (let x = 0; x < WORLD.gridSize; x++) {
      this.remaining[x + z * WORLD.gridSize] = isCampCell(x, z) ? 0 : WORLD.earsPerCell;
    }
    this.totalRemaining = WORLD.totalEars;
    this.dirtyChunks.clear();
    for (let i = 0; i < 64; i++) this.dirtyChunks.add(i);
  }

  indexAt(x: number, z: number): number {
    const cellX = Math.floor((x + WORLD.size / 2) / WORLD.cellSize);
    const cellZ = Math.floor((z + WORLD.size / 2) / WORLD.cellSize);
    if (cellX < 0 || cellZ < 0 || cellX >= WORLD.gridSize || cellZ >= WORLD.gridSize) return -1;
    return cellX + cellZ * WORLD.gridSize;
  }

  chunkForIndex(index: number): number {
    const x = index % WORLD.gridSize;
    const z = Math.floor(index / WORLD.gridSize);
    return Math.floor(x / WORLD.chunkCells) + Math.floor(z / WORLD.chunkCells) * WORLD.chunksPerSide;
  }

  private candidates(shape: HarvestShape): Candidate[] {
    const candidates: Candidate[] = [];
    const fx = -Math.sin(shape.yaw);
    const fz = -Math.cos(shape.yaw);
    const rx = Math.cos(shape.yaw);
    const rz = -Math.sin(shape.yaw);
    let centerX = shape.x;
    let centerZ = shape.z;
    if (shape.kind === 'point') {
      centerX += fx * Math.min(1.5, shape.radius * 0.7);
      centerZ += fz * Math.min(1.5, shape.radius * 0.7);
      const index = this.indexAt(centerX, centerZ);
      if (index >= 0 && this.remaining[index] > 0) {
        const x = index % WORLD.gridSize;
        const z = Math.floor(index / WORLD.gridSize);
        const p = cellCenter(x, z);
        if (Math.hypot(p.x - shape.x, p.z - shape.z) <= shape.radius + 2.4) candidates.push({ index, weight: 1, remaining: this.remaining[index] });
      }
      return candidates;
    }

    const extent = shape.kind === 'sector' ? shape.radius + 3 : Math.hypot(shape.width / 2, shape.length) + 3;
    const minX = clamp(Math.floor((shape.x - extent + WORLD.size / 2) / WORLD.cellSize), 0, WORLD.gridSize - 1);
    const maxX = clamp(Math.floor((shape.x + extent + WORLD.size / 2) / WORLD.cellSize), 0, WORLD.gridSize - 1);
    const minZ = clamp(Math.floor((shape.z - extent + WORLD.size / 2) / WORLD.cellSize), 0, WORLD.gridSize - 1);
    const maxZ = clamp(Math.floor((shape.z + extent + WORLD.size / 2) / WORLD.cellSize), 0, WORLD.gridSize - 1);
    const halfAngle = shape.angle * Math.PI / 360;

    for (let z = minZ; z <= maxZ; z++) for (let x = minX; x <= maxX; x++) {
      const index = x + z * WORLD.gridSize;
      const remaining = this.remaining[index];
      if (!remaining) continue;
      const p = cellCenter(x, z);
      const dx = p.x - shape.x;
      const dz = p.z - shape.z;
      const forward = dx * fx + dz * fz;
      const lateral = dx * rx + dz * rz;
      let weight = 0;
      if (shape.kind === 'sector') {
        const distance = Math.hypot(dx, dz);
        if (distance > shape.radius + 2.83 || forward < -2.83) continue;
        const angle = Math.atan2(Math.abs(lateral), Math.max(0.001, forward));
        const allowance = Math.atan2(2.83, Math.max(0.5, distance));
        if (angle > halfAngle + allowance) continue;
        weight = clamp(shape.radius + 2 - distance, 0.2, 4) * clamp((halfAngle + allowance - angle) * Math.max(distance, 1), 0.2, 4);
      } else {
        if (forward < -2 || forward > shape.length + 2 || Math.abs(lateral) > shape.width / 2 + 2) continue;
        const overlapX = clamp(shape.width / 2 + 2 - Math.abs(lateral), 0, 4);
        const overlapZ = clamp(shape.length / 2 + 2 - Math.abs(forward - shape.length / 2), 0, 4);
        weight = overlapX * overlapZ;
      }
      if (weight > 0) candidates.push({ index, weight, remaining });
    }
    return candidates;
  }

  hasWheat(shape: HarvestShape): boolean { return this.candidates(shape).length > 0; }

  harvestTarget(shape: HarvestShape): number { return this.candidates(shape)[0]?.index ?? -1; }

  harvest(shape: HarvestShape, requestedBudget: number, capacity: number): HarvestResult {
    const result: HarvestResult = { amount: 0, changedCells: [], changedChunks: new Set<number>() };
    let budget = Math.max(0, Math.min(Math.floor(requestedBudget), Math.floor(capacity)));
    if (budget <= 0 || capacity <= 0) return result;
    const candidates = this.candidates(shape);
    const totalWeight = candidates.reduce((sum, c) => sum + c.weight * c.remaining, 0);
    if (totalWeight <= 0) return result;
    const available = candidates.reduce((sum, c) => sum + c.remaining, 0);
    budget = Math.min(budget, available);
    const amounts = new Map<number, number>();
    let assigned = 0;
    for (const candidate of candidates) {
      const quota = budget * candidate.weight * candidate.remaining / totalWeight;
      const amount = Math.min(candidate.remaining, Math.floor(quota));
      if (amount > 0) { amounts.set(candidate.index, amount); assigned += amount; }
    }
    let left = budget - assigned;
    let cursor = 0;
    while (left > 0 && cursor < candidates.length * 2) {
      const candidate = candidates[cursor % candidates.length];
      const current = amounts.get(candidate.index) ?? 0;
      if (current < candidate.remaining) { amounts.set(candidate.index, current + 1); left--; }
      cursor++;
      if (cursor === candidates.length && left > 0 && !candidates.some(c => (amounts.get(c.index) ?? 0) < c.remaining)) break;
    }
    for (const [index, amount] of amounts) {
      if (amount <= 0) continue;
      this.remaining[index] -= amount;
      result.amount += amount;
      result.changedCells.push(index);
      const chunk = this.chunkForIndex(index);
      result.changedChunks.add(chunk);
      this.dirtyChunks.add(chunk);
    }
    this.totalRemaining -= result.amount;
    return result;
  }

  clearCell(index: number): number {
    if (index < 0 || index >= WORLD.cells) return 0;
    const amount = this.remaining[index];
    if (!amount) return 0;
    this.remaining[index] = 0;
    this.totalRemaining -= amount;
    const chunk = this.chunkForIndex(index);
    this.dirtyChunks.add(chunk);
    return amount;
  }

  mapSnapshot(): Uint8Array {
    const map = new Uint8Array(WORLD.cells);
    for (let z = 0; z < WORLD.gridSize; z++) for (let x = 0; x < WORLD.gridSize; x++) {
      const index = x + z * WORLD.gridSize;
      const value = this.remaining[index];
      map[index] = isCampCell(x, z) ? 3 : value === 0 ? 0 : value === WORLD.earsPerCell ? 1 : 2;
    }
    return map;
  }
}
