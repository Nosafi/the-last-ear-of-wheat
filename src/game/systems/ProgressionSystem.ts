import { CARRIERS, FESTIVAL_PRICE, PRODUCTION, TOOLS } from '../config';
import type { GameData } from '../types';

export type PurchaseStatus = 'bought' | 'owned' | 'coins' | 'order' | 'production' | 'previous';

export function buyTool(data: GameData, id: number): PurchaseStatus {
  const tool = TOOLS[id];
  if (!tool || id > 4) return 'owned';
  if (data.ownedTools.includes(id)) return 'owned';
  if (data.highestCompletedOrder < tool.requiredOrder) return 'order';
  if (data.productionTier < tool.requiredProduction) return 'production';
  if (data.coins < tool.price) return 'coins';
  data.coins -= tool.price;
  data.ownedTools.push(id);
  data.ownedTools.sort((a, b) => a - b);
  data.selectedHandTool = id;
  data.purchaseCount++;
  return 'bought';
}

export function buyVehicle(data: GameData, id: number): PurchaseStatus {
  const tool = TOOLS[id];
  const vehicle = data.vehicleStates.find(v => v.toolId === id);
  if (!tool || id < 5 || !vehicle) return 'owned';
  if (vehicle.purchased) return 'owned';
  if (data.highestCompletedOrder < tool.requiredOrder) return 'order';
  if (data.productionTier < tool.requiredProduction) return 'production';
  if (data.coins < tool.price) return 'coins';
  data.coins -= tool.price;
  vehicle.purchased = true;
  data.ownedTools.push(id);
  data.ownedTools.sort((a, b) => a - b);
  data.purchaseCount++;
  return 'bought';
}

export function buyCarrier(data: GameData, id: number): PurchaseStatus {
  const carrier = CARRIERS[id];
  if (!carrier) return 'owned';
  if (id <= data.highestCarrier) return 'owned';
  if (id !== data.highestCarrier + 1) return 'previous';
  if (data.highestCompletedOrder < carrier.requiredOrder) return 'order';
  if (data.coins < carrier.price) return 'coins';
  data.coins -= carrier.price;
  data.highestCarrier = id;
  data.purchaseCount++;
  return 'bought';
}

export function buyProduction(data: GameData, id: number): PurchaseStatus {
  const production = PRODUCTION[id];
  if (!production) return 'owned';
  if (id <= data.productionTier) return 'owned';
  if (id !== data.productionTier + 1) return 'previous';
  if (data.highestCompletedOrder < production.requiredOrder) return 'order';
  if (data.coins < production.price) return 'coins';
  data.coins -= production.price;
  data.productionTier = id;
  data.purchaseCount++;
  return 'bought';
}

export function buyFestival(data: GameData): PurchaseStatus {
  if (data.festivalSquareBuilt) return 'owned';
  if (data.highestCompletedOrder < 7) return 'order';
  if (data.coins < FESTIVAL_PRICE) return 'coins';
  data.coins -= FESTIVAL_PRICE;
  data.festivalSquareBuilt = true;
  data.purchaseCount++;
  return 'bought';
}

export function discoveryReward(data: GameData): number {
  const next = TOOLS.find(tool => !data.ownedTools.includes(tool.id));
  return next ? Math.min(20_000_000, Math.max(1, Math.ceil(0.02 * next.price))) : 1000;
}
