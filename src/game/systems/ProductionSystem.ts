import { COINS_PER_BREAD, EARS_PER_BREAD, ORDERS, PRODUCTION } from '../config';
import type { GameData } from '../types';

export interface ProductionEvents { bread: number; orders: number[] }

const WORK_EPSILON = 1e-9;

function completedWork(work: number): number {
  return Math.max(0, Math.floor(work + WORK_EPSILON));
}

function remainingWork(work: number, completed: number): number {
  const remainder = work - completed;
  return Number.isFinite(remainder) && remainder > 0 ? Math.min(remainder, 1 - WORK_EPSILON) : 0;
}

export function addBread(data: GameData, amount: number): void {
  const bread = Math.max(0, Math.floor(amount));
  if (!bread) return;
  data.breadDelivered += bread;
  const coins = bread * COINS_PER_BREAD;
  data.coins += coins;
  data.lifetimeCoins += coins;
}

export function processOrders(data: GameData): number[] {
  const completed: number[] = [];
  while (data.highestCompletedOrder + 1 < ORDERS.length) {
    const order = ORDERS[data.highestCompletedOrder + 1];
    if (data.breadDelivered < order.threshold) break;
    data.highestCompletedOrder = order.id;
    data.coins += order.reward;
    data.lifetimeCoins += order.reward;
    completed.push(order.id);
  }
  return completed;
}

export function stepProduction(data: GameData, dt: number): ProductionEvents {
  const capacity = PRODUCTION[data.productionTier].capacity;
  const r = data.productionRemainders;

  const threshWork = capacity * dt + r.thresher;
  const threshed = Math.min(data.hopperEars, completedWork(threshWork));
  data.hopperEars -= threshed;
  data.grainBuffer += threshed;
  r.thresher = remainingWork(threshWork, threshed);

  const millWork = capacity * dt + r.mill;
  const milled = Math.min(data.grainBuffer, completedWork(millWork));
  data.grainBuffer -= milled;
  data.flourBuffer += milled / EARS_PER_BREAD;
  r.mill = remainingWork(millWork, milled);

  const bakeryWork = capacity / EARS_PER_BREAD * dt + r.bakery;
  const baked = Math.min(completedWork(data.flourBuffer), completedWork(bakeryWork));
  data.flourBuffer = Math.max(0, data.flourBuffer - baked);
  if (data.flourBuffer < WORK_EPSILON) data.flourBuffer = 0;
  r.bakery = remainingWork(bakeryWork, baked);
  addBread(data, baked);
  return { bread: baked, orders: processOrders(data) };
}

export function processDirectEars(data: GameData, ears: number): ProductionEvents {
  const total = data.directEarsRemainder + ears;
  const bread = Math.floor(total / EARS_PER_BREAD);
  data.directEarsRemainder = total % EARS_PER_BREAD;
  addBread(data, bread);
  return { bread, orders: processOrders(data) };
}
