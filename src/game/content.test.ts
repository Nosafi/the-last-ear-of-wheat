import { describe, expect, it } from 'vitest';
import { CARRIERS, LANDMARKS, ORDERS, PRODUCTION, SECRETS, TOOLS, WORLD } from './config';
import { plural, t } from './i18n';
import { createNewData } from './state';
import { stepProduction } from './systems/ProductionSystem';
import { validateSave } from './systems/SaveSystem';
import { FieldGrid, cellCenter, isCampCell } from './world/FieldGrid';
import type { HarvestShape } from './types';

describe('content and localization', () => {
  it('has Russian and English names and descriptions for all content', () => {
    const keys = [...TOOLS.map(item => item.nameKey), ...CARRIERS.map(item => item.nameKey),
      ...PRODUCTION.map(item => item.nameKey), ...ORDERS.map(item => item.nameKey),
      ...SECRETS.flatMap(item => [item.nameKey, item.descriptionKey]),
      ...LANDMARKS.flatMap(item => [item.nameKey, item.descriptionKey])];
    for (const language of ['ru', 'en'] as const) for (const key of keys) {
      expect(t(language, key)).not.toBe(key);
      expect(t(language, key).length).toBeGreaterThanOrEqual(3);
    }
  });

  it('uses correct Russian plural forms and consistent English forms', () => {
    expect(plural('ru', 'ears', 1)).toBe('колосок');
    expect(plural('ru', 'ears', 2)).toBe('колоска');
    expect(plural('ru', 'ears', 5)).toBe('колосков');
    expect(plural('ru', 'ears', 11)).toBe('колосков');
    expect(plural('ru', 'ears', 21)).toBe('колосок');
    expect(plural('en', 'bread', 1)).toBe('loaf');
    expect(plural('en', 'bread', 2)).toBe('loaves');
  });

  it('places unique secrets and landmarks on valid wheat cells', () => {
    expect(SECRETS).toHaveLength(12);
    expect(LANDMARKS).toHaveLength(4);
    expect(new Set(SECRETS.map(secret => `${secret.cellX}:${secret.cellZ}`)).size).toBe(12);
    for (const secret of SECRETS) {
      expect(secret.cellX).toBeGreaterThanOrEqual(0); expect(secret.cellX).toBeLessThan(128);
      expect(secret.cellZ).toBeGreaterThanOrEqual(0); expect(secret.cellZ).toBeLessThan(128);
      expect(isCampCell(secret.cellX, secret.cellZ)).toBe(false);
      expect(cellCenter(secret.cellX, secret.cellZ)).toEqual(cellCenter(secret.cellX, secret.cellZ));
    }
    for (const landmark of LANDMARKS) expect(isCampCell(landmark.cellX, landmark.cellZ)).toBe(false);
  });
});

describe('all production tiers', () => {
  it.each(PRODUCTION.map(tier => tier.id))('tier %i changes throughput and conserves material', tier => {
    const data = createNewData();
    const initial = 1_000_000_000_000;
    data.productionTier = tier; data.hopperEars = initial;
    for (let i = 0; i < 60; i++) stepProduction(data, 1 / 60);
    const inSystem = data.hopperEars + data.grainBuffer + data.flourBuffer * 100 + data.breadDelivered * 100;
    expect(inSystem).toBe(initial);
    expect(initial - data.hopperEars).toBeGreaterThanOrEqual(PRODUCTION[tier].capacity - 1);
    if (tier > 0) expect(initial - data.hopperEars).toBeGreaterThan(PRODUCTION[tier - 1].capacity);
  });
});

describe('harvest shapes and validation edge cases', () => {
  it('limits a header to its forward rectangle', () => {
    const grid = new FieldGrid();
    const shape: HarvestShape = { kind: 'rectangle', x: 0, z: 60, yaw: Math.PI, radius: 0, angle: 0, width: 6, length: 5 };
    const result = grid.harvest(shape, 2_000_000, 2_000_000);
    expect(result.amount).toBe(2_000_000);
    for (const index of result.changedCells) {
      const point = cellCenter(index % 128, Math.floor(index / 128));
      expect(Math.abs(point.x)).toBeLessThanOrEqual(5);
      expect(point.z).toBeGreaterThanOrEqual(57);
      expect(point.z).toBeLessThanOrEqual(68);
    }
  });

  it('rejects unknown discovery IDs and invalid active vehicles in saves', () => {
    const grid = new FieldGrid();
    const base = { ...createNewData(), fieldRemaining: new Uint32Array(grid.remaining) };
    expect(validateSave({ ...base, foundSecrets: ['unknown'] })).toBe(false);
    expect(validateSave({ ...base, activatedLandmarks: ['unknown'] })).toBe(false);
    expect(validateSave({ ...base, activeVehicle: 7 })).toBe(false);
  });

  it('can clear every logical cell without a remaining aggregate mismatch', () => {
    const grid = new FieldGrid();
    for (let i = 0; i < WORLD.cells; i++) grid.clearCell(i);
    expect(grid.totalRemaining).toBe(0);
    expect(grid.remaining.some(value => value !== 0)).toBe(false);
  });
});
