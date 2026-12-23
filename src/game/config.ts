export const WORLD = {
  size: 512,
  gridSize: 128,
  cellSize: 4,
  cells: 16384,
  campMin: 48,
  campMax: 79,
  earsPerCell: 100_000_000,
  wheatCells: 15360,
  totalEars: 1_536_000_000_000,
  chunkCells: 16,
  chunksPerSide: 8,
  fixedStep: 1 / 60,
  maxSteps: 5,
  hudHz: 8,
  autosaveSeconds: 10,
  harvestHealthHoldSeconds: 5,
  harvestHealthFadeSeconds: 1,
} as const;

export const CONTROLS = {
  walkSpeed: 4.5,
  runSpeed: 7,
  reaperSpeed: 4,
  jumpSpeed: 5,
  gravity: 14,
  playerRadius: 0.35,
  eyeHeight: 1.7,
  interactDistance: 3,
  vehicleInteractDistance: 6,
  returnCooldown: 60,
} as const;

export interface ToolConfig {
  id: number;
  nameKey: string;
  price: number;
  rate: number;
  actionAmount: number;
  actionDuration: number;
  shape: 'point' | 'sector' | 'rectangle';
  radius: number;
  angle: number;
  width: number;
  length: number;
  speed: number;
  requiredOrder: number;
  requiredProduction: number;
}

export const TOOLS: ToolConfig[] = [
  { id: 0, nameKey: 'tool.hands', price: 0, rate: 1.25, actionAmount: 1, actionDuration: 0.8, shape: 'point', radius: 2.2, angle: 0, width: 0, length: 0, speed: 0, requiredOrder: -1, requiredProduction: 0 },
  { id: 1, nameKey: 'tool.knife', price: 10, rate: 20, actionAmount: 12, actionDuration: 0.6, shape: 'sector', radius: 1.8, angle: 45, width: 0, length: 0, speed: 0, requiredOrder: -1, requiredProduction: 0 },
  { id: 2, nameKey: 'tool.sickle', price: 350, rate: 250, actionAmount: 150, actionDuration: 0.6, shape: 'sector', radius: 2.6, angle: 100, width: 0, length: 0, speed: 0, requiredOrder: 1, requiredProduction: 2 },
  { id: 3, nameKey: 'tool.scythe', price: 9000, rate: 3000, actionAmount: 1800, actionDuration: 0.6, shape: 'sector', radius: 3.5, angle: 140, width: 0, length: 0, speed: 0, requiredOrder: 2, requiredProduction: 3 },
  { id: 4, nameKey: 'tool.reaper', price: 180000, rate: 50000, actionAmount: 0, actionDuration: 0, shape: 'rectangle', radius: 0, angle: 0, width: 3, length: 3, speed: 4, requiredOrder: 3, requiredProduction: 4 },
  { id: 5, nameKey: 'tool.combine', price: 4800000, rate: 2000000, actionAmount: 0, actionDuration: 0, shape: 'rectangle', radius: 0, angle: 0, width: 6, length: 5, speed: 8, requiredOrder: 4, requiredProduction: 5 },
  { id: 6, nameKey: 'tool.heavyCombine', price: 240000000, rate: 100000000, actionAmount: 0, actionDuration: 0, shape: 'rectangle', radius: 0, angle: 0, width: 12, length: 7, speed: 10, requiredOrder: 5, requiredProduction: 6 },
  { id: 7, nameKey: 'tool.breadFactory', price: 12000000000, rate: 5000000000, actionAmount: 0, actionDuration: 0, shape: 'rectangle', radius: 0, angle: 0, width: 24, length: 9, speed: 12, requiredOrder: 6, requiredProduction: 7 },
];

export interface CarrierConfig { id: number; nameKey: string; capacity: number; price: number; requiredOrder: number }
export const CARRIERS: CarrierConfig[] = [
  { id: 0, nameKey: 'carrier.hands', capacity: 25, price: 0, requiredOrder: -1 },
  { id: 1, nameKey: 'carrier.apron', capacity: 250, price: 1, requiredOrder: -1 },
  { id: 2, nameKey: 'carrier.basket', capacity: 5000, price: 50, requiredOrder: 1 },
  { id: 3, nameKey: 'carrier.sack', capacity: 60000, price: 500, requiredOrder: 2 },
  { id: 4, nameKey: 'carrier.wheelbarrow', capacity: 1000000, price: 10000, requiredOrder: 3 },
  { id: 5, nameKey: 'carrier.trailer', capacity: 100000000, price: 300000, requiredOrder: 4 },
  { id: 6, nameKey: 'carrier.industrial', capacity: 20000000000, price: 10000000, requiredOrder: 5 },
];

export interface ProductionConfig { id: number; nameKey: string; capacity: number; price: number; requiredOrder: number }
export const PRODUCTION: ProductionConfig[] = [
  { id: 0, nameKey: 'production.camp', capacity: 2, price: 0, requiredOrder: -1 },
  { id: 1, nameKey: 'production.thresher', capacity: 30, price: 5, requiredOrder: 0 },
  { id: 2, nameKey: 'production.windmill', capacity: 400, price: 100, requiredOrder: 1 },
  { id: 3, nameKey: 'production.bakery', capacity: 5000, price: 1000, requiredOrder: 2 },
  { id: 4, nameKey: 'production.market', capacity: 80000, price: 20000, requiredOrder: 3 },
  { id: 5, nameKey: 'production.workshop', capacity: 3000000, price: 500000, requiredOrder: 4 },
  { id: 6, nameKey: 'production.plant', capacity: 150000000, price: 20000000, requiredOrder: 5 },
  { id: 7, nameKey: 'production.cityFactory', capacity: 7500000000, price: 2000000000, requiredOrder: 6 },
];

export interface OrderConfig { id: number; nameKey: string; threshold: number; reward: number }
export const ORDERS: OrderConfig[] = [
  { id: 0, nameKey: 'order.first', threshold: 1, reward: 5 },
  { id: 1, nameKey: 'order.breakfast', threshold: 20, reward: 100 },
  { id: 2, nameKey: 'order.bakery', threshold: 500, reward: 3000 },
  { id: 3, nameKey: 'order.weekend', threshold: 10000, reward: 80000 },
  { id: 4, nameKey: 'order.city', threshold: 250000, reward: 2000000 },
  { id: 5, nameKey: 'order.plant', threshold: 10000000, reward: 100000000 },
  { id: 6, nameKey: 'order.golden', threshold: 400000000, reward: 5000000000 },
  { id: 7, nameKey: 'order.feast', threshold: 12000000000, reward: 0 },
];

export const FESTIVAL_PRICE = 25_000_000_000;
export const EARS_PER_BREAD = 100;
export const COINS_PER_BREAD = 20;

export interface SecretConfig { id: string; nameKey: string; descriptionKey: string; cellX: number; cellZ: number }
export const SECRETS: SecretConfig[] = [
  { id: 'spoon', nameKey: 'secret.spoon', descriptionKey: 'secret.spoon.desc', cellX: 44, cellZ: 62 },
  { id: 'button', nameKey: 'secret.button', descriptionKey: 'secret.button.desc', cellX: 30, cellZ: 42 },
  { id: 'samovar', nameKey: 'secret.samovar', descriptionKey: 'secret.samovar.desc', cellX: 91, cellZ: 55 },
  { id: 'bell', nameKey: 'secret.bell', descriptionKey: 'secret.bell.desc', cellX: 104, cellZ: 30 },
  { id: 'tractor', nameKey: 'secret.tractor', descriptionKey: 'secret.tractor.desc', cellX: 72, cellZ: 25 },
  { id: 'gramophone', nameKey: 'secret.gramophone', descriptionKey: 'secret.gramophone.desc', cellX: 39, cellZ: 100 },
  { id: 'goldenEar', nameKey: 'secret.goldenEar', descriptionKey: 'secret.goldenEar.desc', cellX: 67, cellZ: 109 },
  { id: 'sign', nameKey: 'secret.sign', descriptionKey: 'secret.sign.desc', cellX: 112, cellZ: 92 },
  { id: 'crown', nameKey: 'secret.crown', descriptionKey: 'secret.crown.desc', cellX: 16, cellZ: 76 },
  { id: 'suitcase', nameKey: 'secret.suitcase', descriptionKey: 'secret.suitcase.desc', cellX: 89, cellZ: 116 },
  { id: 'door', nameKey: 'secret.door', descriptionKey: 'secret.door.desc', cellX: 22, cellZ: 18 },
  { id: 'firstGrain', nameKey: 'secret.firstGrain', descriptionKey: 'secret.firstGrain.desc', cellX: 116, cellZ: 113 },
];

export interface LandmarkConfig { id: string; nameKey: string; descriptionKey: string; cellX: number; cellZ: number; radius: number }
export const LANDMARKS: LandmarkConfig[] = [
  { id: 'oldMill', nameKey: 'landmark.oldMill', descriptionKey: 'landmark.oldMill.desc', cellX: 23, cellZ: 60, radius: 2 },
  { id: 'buriedBakery', nameKey: 'landmark.buriedBakery', descriptionKey: 'landmark.buriedBakery.desc', cellX: 99, cellZ: 69, radius: 2 },
  { id: 'ovenDoor', nameKey: 'landmark.ovenDoor', descriptionKey: 'landmark.ovenDoor.desc', cellX: 62, cellZ: 17, radius: 2 },
  { id: 'breadMonument', nameKey: 'landmark.breadMonument', descriptionKey: 'landmark.breadMonument.desc', cellX: 75, cellZ: 111, radius: 2 },
];

export const QUALITY = {
  High: { pixelRatio: 2, renderScale: 0.75, shadows: true, viewDistance: 300, particles: 1200, wheatDetailDistance: 48, wheatMediumDistance: 125 },
  Medium: { pixelRatio: 1.5, renderScale: 0.65, shadows: true, viewDistance: 240, particles: 700, wheatDetailDistance: 44, wheatMediumDistance: 110 },
  Low: { pixelRatio: 1, renderScale: 0.55, shadows: false, viewDistance: 180, particles: 350, wheatDetailDistance: 36, wheatMediumDistance: 90 },
} as const;

export const PERFORMANCE_BUDGETS = {
  High: { drawCalls: 220, triangles: 800000, wheatInstances: 70000 },
  Low: { drawCalls: 140, triangles: 350000, wheatInstances: 30000 },
} as const;

export const POSITIONS = {
  playerStart: { x: 0, y: 0, z: 63 },
  hopper: { x: 0, y: 0, z: 0 },
  shop: { x: 12, y: 0, z: 6 },
  garage: { x: 28, y: 0, z: 24 },
  museum: { x: -18, y: 0, z: 12 },
  festival: { x: 0, y: 0, z: -31 },
} as const;
