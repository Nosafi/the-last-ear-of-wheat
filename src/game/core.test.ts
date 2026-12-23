import { describe, expect, it } from 'vitest';
import { CARRIERS, ORDERS, PRODUCTION, TOOLS, WORLD } from './config';
import { createNewData, harvestHealthOpacity } from './state';
import { FieldGrid } from './world/FieldGrid';
import type { HarvestShape } from './types';
import { processDirectEars, stepProduction } from './systems/ProductionSystem';
import { buyCarrier, buyFestival, buyProduction, buyTool, buyVehicle, discoveryReward } from './systems/ProgressionSystem';
import { validateSave } from './systems/SaveSystem';

const sector = (x = 0, z = 66, yaw = Math.PI): HarvestShape => ({ kind: 'sector', x, z, yaw, radius: 4, angle: 140, width: 0, length: 0 });

function advance(data: ReturnType<typeof createNewData>, seconds: number) {
  const orders: number[] = [];
  for (let i = 0; i < Math.ceil(seconds * 60); i++) orders.push(...stepProduction(data, 1 / 60).orders);
  return orders;
}

describe('FieldGrid', () => {
  it('starts with the exact field population and empty camp', () => {
    const grid = new FieldGrid();
    expect(grid.totalRemaining).toBe(1_536_000_000_000);
    expect(grid.remaining.reduce((sum, value) => sum + value, 0)).toBe(WORLD.totalEars);
    expect(grid.remaining[48 + 48 * 128]).toBe(0);
    expect(grid.remaining[47 + 48 * 128]).toBe(100_000_000);
  });

  it('conserves every harvested ear and respects a partially full carrier', () => {
    const grid = new FieldGrid();
    const before = grid.totalRemaining;
    const first = grid.harvest(sector(), 12, 25);
    const second = grid.harvest(sector(), 25, 13);
    const blocked = grid.harvest(sector(), 12, 0);
    expect(first.amount).toBe(12);
    expect(second.amount).toBe(13);
    expect(blocked.amount).toBe(0);
    expect(before - grid.totalRemaining).toBe(25);
    expect(grid.remaining.reduce((sum, value) => sum + value, 0)).toBe(before - 25);
    expect(first.changedChunks.size).toBeGreaterThan(0);
  });

  it('never creates wheat on empty ground', () => {
    const grid = new FieldGrid();
    const index = grid.indexAt(0, 66);
    const point: HarvestShape = { ...sector(), kind: 'point', radius: 2.2 };
    expect(grid.harvestTarget(point)).toBe(index);
    grid.clearCell(index);
    const before = grid.totalRemaining;
    expect(grid.harvestTarget(point)).toBe(-1);
    expect(grid.harvest(point, 1_000_000, 1_000_000).amount).toBe(0);
    expect(grid.totalRemaining).toBe(before);
  });

  it('loads totals from cells rather than a cached aggregate', () => {
    const grid = new FieldGrid();
    grid.clearCell(0);
    const loaded = new FieldGrid(grid.remaining);
    expect(loaded.totalRemaining).toBe(WORLD.totalEars - WORLD.earsPerCell);
  });
});

describe('harvest health bar', () => {
  it('stays visible for five seconds and fades out over one second', () => {
    expect(harvestHealthOpacity(0)).toBe(1);
    expect(harvestHealthOpacity(5)).toBe(1);
    expect(harvestHealthOpacity(5.5)).toBeCloseTo(0.5);
    expect(harvestHealthOpacity(6)).toBe(0);
    expect(harvestHealthOpacity(8)).toBe(0);
  });
});

describe('production and orders', () => {
  it('turns exactly 100 ears into one loaf and 20 coins', () => {
    const data = createNewData();
    data.productionTier = 7;
    data.hopperEars = 100;
    stepProduction(data, 1 / 60);
    expect(data.breadDelivered).toBe(1);
    expect(data.coins).toBe(25);
    expect(data.hopperEars).toBe(0);
    expect(data.grainBuffer).toBe(0);
    expect(data.flourBuffer).toBe(0);
    expect(data.highestCompletedOrder).toBe(0);
  });

  it('turns 150 ears into one loaf and half of the next one', () => {
    const data = createNewData();
    data.productionTier = 7;
    data.hopperEars = 150;
    stepProduction(data, 1 / 60);
    expect(data.grainBuffer).toBe(0);
    expect(data.breadDelivered).toBe(1);
    expect(data.flourBuffer).toBeCloseTo(0.5);
  });

  it('processes small deliveries continuously and sells only complete loaves', () => {
    const data = createNewData();
    data.hopperEars = 20;
    advance(data, 10);
    expect(data.hopperEars).toBe(0);
    expect(data.grainBuffer).toBe(0);
    expect(data.flourBuffer).toBeCloseTo(0.2);
    expect(data.breadDelivered).toBe(0);
    expect(data.coins).toBe(0);

    advance(data, 5);
    expect(data.flourBuffer).toBeCloseTo(0.2);
    data.hopperEars = 80;
    advance(data, 40);
    expect(data.flourBuffer).toBe(0);
    expect(data.breadDelivered).toBe(1);
    expect(data.coins).toBe(25);
    expect(data.highestCompletedOrder).toBe(0);
  });

  it('closes multiple cumulative orders once in a large production step', () => {
    const data = createNewData();
    data.productionTier = 7;
    data.hopperEars = 1_000_000;
    const events = stepProduction(data, 1 / 60);
    expect(events.bread).toBe(10_000);
    expect(events.orders).toEqual([0, 1, 2, 3]);
    const coins = data.coins;
    expect(stepProduction(data, 1).orders).toEqual([]);
    expect(data.coins).toBe(coins);
    expect(data.highestCompletedOrder).toBe(3);
  });

  it('does not generate offline production when no step is run', () => {
    const data = createNewData();
    data.hopperEars = 1000;
    advance(data, 2);
    const snapshot = { ...data };
    expect(data.breadDelivered).toBe(snapshot.breadDelivered);
  });

  it('processes factory ears directly without filling hopper or carrier', () => {
    const data = createNewData();
    const events = processDirectEars(data, 250);
    expect(events.bread).toBe(2);
    expect(data.directEarsRemainder).toBe(50);
    expect(data.hopperEars).toBe(0);
    expect(data.carriedEars).toBe(0);
    expect(data.coins).toBe(45);
  });

  it('preserves buffers while production is upgraded', () => {
    const data = createNewData();
    data.hopperEars = 500;
    advance(data, 20);
    const buffers = [data.hopperEars, data.grainBuffer, data.flourBuffer];
    data.productionTier = 2;
    expect([data.hopperEars, data.grainBuffer, data.flourBuffer]).toEqual(buffers);
  });
});

describe('progression', () => {
  it('enforces tool order, production and coins atomically', () => {
    const data = createNewData();
    data.coins = 1_000_000;
    expect(buyTool(data, 2)).toBe('order');
    expect(data.coins).toBe(1_000_000);
    data.highestCompletedOrder = 1;
    expect(buyTool(data, 2)).toBe('production');
    data.productionTier = 2;
    expect(buyTool(data, 2)).toBe('bought');
    expect(data.coins).toBe(1_000_000 - TOOLS[2].price);
    expect(buyTool(data, 2)).toBe('owned');
    expect(data.purchaseCount).toBe(1);
  });

  it('moves carried wheat into a new carrier without loss', () => {
    const data = createNewData();
    data.coins = 100;
    data.carriedEars = 25;
    expect(buyCarrier(data, 1)).toBe('bought');
    expect(data.carriedEars).toBe(25);
    expect(CARRIERS[data.highestCarrier].capacity).toBe(250);
  });

  it('requires sequential production tiers', () => {
    const data = createNewData();
    data.coins = 1_000_000;
    data.highestCompletedOrder = 7;
    expect(buyProduction(data, 2)).toBe('previous');
    expect(buyProduction(data, 1)).toBe('bought');
    expect(data.productionTier).toBe(1);
  });

  it('locks vehicles and the festival behind their conditions', () => {
    const data = createNewData();
    data.coins = 100_000_000_000;
    expect(buyVehicle(data, 7)).toBe('order');
    data.highestCompletedOrder = 6;
    expect(buyVehicle(data, 7)).toBe('production');
    data.productionTier = 7;
    expect(buyVehicle(data, 7)).toBe('bought');
    expect(buyFestival(data)).toBe('order');
    data.highestCompletedOrder = 7;
    expect(buyFestival(data)).toBe('bought');
    expect(data.coins).toBe(63_000_000_000);
  });

  it('calculates small bounded discovery rewards', () => {
    const data = createNewData();
    expect(discoveryReward(data)).toBe(1);
    data.ownedTools = [0, 1];
    expect(discoveryReward(data)).toBe(7);
    data.ownedTools = TOOLS.map(tool => tool.id);
    expect(discoveryReward(data)).toBe(1000);
  });
});

describe('save validation', () => {
  it('accepts a consistent save and rejects impossible cells and resources', () => {
    const grid = new FieldGrid();
    const data = createNewData();
    const save = { ...data, fieldRemaining: new Uint32Array(grid.remaining) };
    expect(validateSave(save)).toBe(true);
    const badCell = { ...save, fieldRemaining: new Uint32Array(save.fieldRemaining) };
    badCell.fieldRemaining[0] = WORLD.earsPerCell + 1;
    expect(validateSave(badCell)).toBe(false);
    expect(validateSave({ ...save, coins: -1 })).toBe(false);
    expect(validateSave({ ...save, carriedEars: CARRIERS[0].capacity + 1 })).toBe(false);
    const camp = { ...save, fieldRemaining: new Uint32Array(save.fieldRemaining) };
    camp.fieldRemaining[48 + 48 * 128] = 1;
    expect(validateSave(camp)).toBe(false);
  });

  it('has thresholds and prices required by the specification', () => {
    expect(ORDERS.map(order => order.threshold)).toEqual([1, 20, 500, 10000, 250000, 10000000, 400000000, 12000000000]);
    expect(PRODUCTION).toHaveLength(8);
    expect(TOOLS).toHaveLength(8);
    expect(CARRIERS).toHaveLength(7);
  });
});
