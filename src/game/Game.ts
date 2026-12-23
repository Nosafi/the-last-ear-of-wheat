import * as THREE from 'three';
import { AudioSystem } from './systems/AudioSystem';
import { SaveSystem } from './systems/SaveSystem';
import { processDirectEars, stepProduction, type ProductionEvents } from './systems/ProductionSystem';
import { buyCarrier, buyFestival, buyProduction, buyTool, buyVehicle, discoveryReward, type PurchaseStatus } from './systems/ProgressionSystem';
import { CARRIERS, LANDMARKS, ORDERS, POSITIONS, PRODUCTION, QUALITY, SECRETS, TOOLS, WORLD } from './config';
import { createNewData, harvestHealthOpacity, loadSettings, saveSettings } from './state';
import { compactNumber, number, t } from './i18n';
import { InputController } from './Input';
import { FieldGrid, cellCenter } from './world/FieldGrid';
import { FieldRenderer } from './world/FieldRenderer';
import { DiscoveryRenderer, Settlement, box, createToolModel, createVehicle, cylinder, mesh, voxelRing } from './world/Settlement';
import { Effects } from './world/Effects';
import type { GameMode, GameSave, GameSnapshot, HarvestShape, InteractionData, Language, NotificationData, Panel, QualitySetting, Settings } from './types';

interface DebugApi {
  snapshot: () => GameSave;
  giveCoins: (amount: number) => void;
  unlockTool: (id: number) => void;
  setProductionTier: (id: number) => void;
  clearCell: (x: number, z: number) => void;
  clearSector: (x: number, z: number, radius: number) => void;
  addHopper: (amount: number) => void;
  advanceProduction: (seconds: number) => void;
  teleport: (point: string) => void;
  prepareScene: (scene: string) => void;
}

declare global {
  interface Window {
    __GAME_READY__: boolean;
    __gameProbe: () => ReturnType<Game['probe']>;
    __gameDebug?: DebugApi;
  }
}

const angleDelta = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const distance2D = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

export class Game {
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(80, 1, 0.08, 650);
  private renderer: THREE.WebGLRenderer;
  private grid = new FieldGrid();
  private fieldRenderer: FieldRenderer;
  private settlement: Settlement;
  private discoveryRenderer: DiscoveryRenderer;
  private effects: Effects;
  private detectorMarker = voxelRing(0.9, 0.12, new THREE.MeshBasicMaterial({ color: 0xffd76b, transparent: true, opacity: 0.85 }));
  private input: InputController;
  private audio: AudioSystem;
  private saves = new SaveSystem();
  private settings = loadSettings();
  private data = createNewData();
  private mode: GameMode = 'BOOT';
  private panel: Panel = 'none';
  private shopTab: GameSnapshot['shopTab'] = 'tools';
  private ready = false;
  private hasSave = false;
  private saveStatus: GameSnapshot['saveStatus'] = 'idle';
  private lastTime = 0;
  private accumulator = 0;
  private lastEmit = 0;
  private autosaveTimer = 0;
  private saving = false;
  private saveQueued = false;
  private notification: NotificationData | null = null;
  private notificationTime = 0;
  private notifications: NotificationData[] = [];
  private notificationId = 0;
  private toolCooldown = 0;
  private harvestAccumulator = 0;
  private pendingHarvestClick = false;
  private lastHarvestCell = -1;
  private lastHarvestAt = -1;
  private currentHarvestCell = -1;
  private swing = 0;
  private fullNotified = false;
  private pitch = -0.12;
  private viewYaw = Math.PI;
  private jumpHeight = 0;
  private jumpVelocity = 0;
  private walkingTime = 0;
  private returnCooldown = 0;
  private revealedSecrets = new Set<string>();
  private vehicleMeshes = new Map<number, THREE.Group>();
  private toolRig = new THREE.Group();
  private toolModels = new Map<number, THREE.Group>();
  private carrierRig = new THREE.Group();
  private handWorldPosition = new THREE.Vector3();
  private carrierTier = -1;
  private cinematicTime = 0;
  private cinematicDone = false;
  private fps = 60;
  private fpsFrames = 0;
  private fpsTime = 0;
  private effectiveQuality: Exclude<QualitySetting, 'Auto'> = 'High';
  private lowFpsTime = 0;
  private rendererString = 'WebGL2';
  private debug = new URLSearchParams(location.search).get('debug') === '1';
  private disposed = false;

  constructor(private canvas: HTMLCanvasElement, private onSnapshot: (snapshot: GameSnapshot) => void) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.background = new THREE.Color(0x8fd3df);
    this.scene.fog = new THREE.Fog(0xb7d9d2, 115, 350);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);
    this.buildEnvironment();
    this.fieldRenderer = new FieldRenderer(this.grid, this.scene);
    this.settlement = new Settlement(this.scene);
    this.discoveryRenderer = new DiscoveryRenderer(this.scene);
    this.effects = new Effects(this.scene);
    this.detectorMarker.rotation.x = Math.PI / 2; this.detectorMarker.visible = false; this.scene.add(this.detectorMarker);
    this.audio = new AudioSystem(this.settings);
    this.camera.add(this.toolRig, this.carrierRig);
    for (let id = 0; id <= 4; id++) {
      const model = createToolModel(id);
      model.visible = false;
      this.toolModels.set(id, model);
      this.toolRig.add(model);
    }
    this.toolRig.position.set(0.48, -0.48, -0.9);
    this.toolRig.rotation.set(-0.2, -0.25, -0.1);
    this.input = new InputController(canvas, () => this.mode === 'PLAYING' && this.panel === 'none', key => this.handleAction(key), () => { this.pendingHarvestClick = true; }, direction => this.cycleTool(direction), locked => {
      if (!locked && this.mode === 'PLAYING' && this.panel === 'none' && this.ready) this.pause();
    });
    window.addEventListener('resize', this.resize);
    document.addEventListener('visibilitychange', this.visibility);
    window.addEventListener('beforeunload', this.beforeUnload);
    this.resize();
    this.applyQuality();
    this.updateVehicles();
    this.settlement.update(this.data);
    this.installProbe();
    this.renderer.setAnimationLoop(time => this.frame(time));
  }

  async init(): Promise<void> {
    this.hasSave = await this.saves.hasSave();
    this.mode = 'TITLE';
    this.ready = true;
    window.__GAME_READY__ = true;
    this.emit();
  }

  private buildEnvironment(): void {
    const hemi = new THREE.HemisphereLight(0xd9f3ff, 0x715431, 2.25);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffe0a0, 3.1);
    sun.position.set(-75, 120, 45);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -90; sun.shadow.camera.right = 90; sun.shadow.camera.top = 90; sun.shadow.camera.bottom = -90;
    sun.shadow.camera.near = 10; sun.shadow.camera.far = 260; sun.shadow.bias = -0.00025;
    this.scene.add(sun);
    const ground = mesh(new THREE.PlaneGeometry(1100, 1100), new THREE.MeshStandardMaterial({ color: 0x86a85e, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.04; ground.receiveShadow = true; this.scene.add(ground);
    const camp = mesh(new THREE.PlaneGeometry(128, 128), new THREE.MeshStandardMaterial({ color: 0xb79a6b, roughness: 1 }));
    camp.rotation.x = -Math.PI / 2; camp.position.y = 0.025; camp.receiveShadow = true; this.scene.add(camp);
    const roadMaterial = new THREE.MeshStandardMaterial({ color: 0xd4bd8f, roughness: 1 });
    for (const rotation of [0, Math.PI / 2]) {
      const road = mesh(new THREE.PlaneGeometry(128, 9), roadMaterial);
      road.rotation.set(-Math.PI / 2, 0, rotation); road.position.y = 0.035; this.scene.add(road);
    }
    const blockGeometry = new THREE.BoxGeometry(1, 1, 1);
    const hillMaterial = new THREE.MeshStandardMaterial({ color: 0x6f9658, roughness: 1, flatShading: true });
    const hills = new THREE.InstancedMesh(blockGeometry, hillMaterial, 28 * 3);
    const matrix = new THREE.Matrix4();
    let hillIndex = 0;
    for (let i = 0; i < 28; i++) {
      const angle = i / 28 * Math.PI * 2;
      const radius = 310 + (i % 4) * 15;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const width = 26 + (i % 3) * 8;
      for (let tier = 0; tier < 3; tier++) {
        const size = width * (1 - tier * 0.24);
        matrix.makeScale(size, 7, size);
        matrix.setPosition(x, 3.5 + tier * 7, z);
        hills.setMatrixAt(hillIndex++, matrix);
      }
    }
    this.scene.add(hills);
    const postGeometry = new THREE.BoxGeometry(0.35, 2.2, 0.35);
    const posts = new THREE.InstancedMesh(postGeometry, new THREE.MeshStandardMaterial({ color: 0x72503a, roughness: 1 }), 256);
    let index = 0;
    for (let i = 0; i < 64; i++) for (const side of [0, 1, 2, 3]) {
      const p = -252 + i * 8;
      const x = side < 2 ? p : side === 2 ? -258 : 258;
      const z = side >= 2 ? p : side === 0 ? -258 : 258;
      matrix.makeTranslation(x, 1.1, z); posts.setMatrixAt(index++, matrix);
    }
    this.scene.add(posts);
    const cloudMaterial = new THREE.MeshStandardMaterial({ color: 0xfff4d8, roughness: 1, flatShading: true });
    const clouds = new THREE.InstancedMesh(blockGeometry, cloudMaterial, 12 * 4);
    let cloudIndex = 0;
    for (let i = 0; i < 12; i++) {
      const x = -240 + i * 43;
      const y = 65 + (i % 3) * 9;
      const z = -180 + (i % 4) * 110;
      const puffs = [[0, 0, 0, 12, 4, 6], [8, 2, 0, 8, 6, 5], [-8, 1, 0, 7, 5, 5], [2, 5, 0, 6, 3, 4]];
      for (const [dx, dy, dz, w, h, d] of puffs) {
        matrix.makeScale(w, h, d);
        matrix.setPosition(x + dx, y + dy, z + dz);
        clouds.setMatrixAt(cloudIndex++, matrix);
      }
    }
    clouds.castShadow = false;
    this.scene.add(clouds);
    const trunks = new THREE.InstancedMesh(blockGeometry, new THREE.MeshStandardMaterial({ color: 0x795638, roughness: 1 }), 24);
    const crowns = new THREE.InstancedMesh(blockGeometry, new THREE.MeshStandardMaterial({ color: 0x5f8c50, roughness: 1, flatShading: true }), 24 * 3);
    for (let i = 0; i < 24; i++) {
      const angle = i / 24 * Math.PI * 2 + 0.1;
      const radius = 274 + (i % 3) * 9;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      matrix.makeScale(1.6, 7, 1.6); matrix.setPosition(x, 3.5, z); trunks.setMatrixAt(i, matrix);
      for (let tier = 0; tier < 3; tier++) {
        const size = 10 - tier * 2.4;
        matrix.makeScale(size, 4.5, size);
        matrix.setPosition(x, 8 + tier * 4, z);
        crowns.setMatrixAt(i * 3 + tier, matrix);
      }
    }
    this.scene.add(trunks, crowns);
    const beacon = cylinder(0.12, 0.6, 14, new THREE.MeshBasicMaterial({ color: 0xffd76b, transparent: true, opacity: 0.25 }), 0, 7, 0, 12);
    beacon.castShadow = false; this.scene.add(beacon);
  }

  private installProbe(): void {
    window.__GAME_READY__ = false;
    window.__gameProbe = () => this.probe();
    if (this.debug) window.__gameDebug = {
      snapshot: () => ({ ...structuredClone(this.data), fieldRemaining: new Uint32Array(this.grid.remaining) }),
      giveCoins: amount => { if (Number.isFinite(amount) && amount > 0) { this.data.coins += amount; this.data.lifetimeCoins += amount; this.emit(); } },
      unlockTool: id => this.debugUnlockTool(id),
      setProductionTier: id => { if (id >= 0 && id < PRODUCTION.length) { this.data.productionTier = id; this.settlement.update(this.data); this.emit(); } },
      clearCell: (x, z) => { const amount = this.grid.clearCell(x + z * WORLD.gridSize); this.data.harvestedEars += amount; this.checkDiscoveries(); this.checkVictory(); },
      clearSector: (x, z, radius) => {
        const shape: HarvestShape = { kind: 'sector', x, z, yaw: 0, radius, angle: 360, width: 0, length: 0 };
        const result = this.grid.harvest(shape, WORLD.totalEars, WORLD.totalEars);
        this.data.harvestedEars += result.amount; this.checkDiscoveries(); this.checkVictory();
      },
      addHopper: amount => { if (Number.isFinite(amount) && amount > 0) { this.data.hopperEars += amount; this.emit(); } },
      advanceProduction: seconds => { for (let i = 0; i < Math.min(3600 * 60, Math.ceil(seconds * 60)); i++) this.handleProduction(stepProduction(this.data, 1 / 60)); this.checkVictory(); this.emit(); },
      teleport: point => this.debugTeleport(point),
      prepareScene: scene => this.debugPrepare(scene),
    };
  }

  private probe() {
    const position = this.currentPosition();
    return {
      state: this.mode, playerPosition: { x: position.x, y: position.y, z: position.z },
      fieldRemainingEars: this.grid.totalRemaining, carriedEars: this.data.carriedEars,
      coins: this.data.coins, breadDelivered: this.data.breadDelivered,
      orderIndex: this.data.highestCompletedOrder, productionTier: this.data.productionTier,
      selectedTool: this.data.activeVehicle ?? this.data.selectedHandTool, fps: this.fps, drawCalls: this.renderer.info.render.calls,
    };
  }

  async startNew(): Promise<void> {
    this.mode = 'LOADING'; this.panel = 'none'; this.emit();
    void this.audio.unlock().catch(() => undefined);
    try { await this.saves.clear(); } catch { this.saveStatus = 'error'; }
    this.data = createNewData();
    this.grid.reset();
    this.afterLoad();
    this.hasSave = false;
    this.mode = 'PLAYING';
    this.queueSave();
    this.input.requestLock();
    this.emit();
  }

  async continueGame(): Promise<void> {
    this.mode = 'LOADING'; this.panel = 'none'; this.emit();
    void this.audio.unlock().catch(() => undefined);
    try {
      const { save, recovered } = await this.saves.load();
      if (!save) { this.mode = 'TITLE'; this.saveStatus = 'error'; this.emit(); return; }
      this.data = { ...createNewData(), ...structuredClone(save) };
      this.grid.remaining.set(save.fieldRemaining);
      this.grid.totalRemaining = this.grid.remaining.reduce((sum, value) => sum + value, 0);
      this.grid.dirtyChunks.clear(); for (let i = 0; i < 64; i++) this.grid.dirtyChunks.add(i);
      this.afterLoad();
      this.mode = this.data.victorySeen ? 'VICTORY' : 'PLAYING';
      this.cinematicDone = this.data.victorySeen;
      if (recovered) { this.saveStatus = 'recovered'; this.notify('error.recovered', undefined, 'warning'); }
      if (this.mode === 'PLAYING') this.input.requestLock();
    } catch { this.mode = 'TITLE'; this.saveStatus = 'error'; }
    this.emit();
  }

  private afterLoad(): void {
    this.viewYaw = this.data.playerTransform.yaw;
    this.pitch = -0.12;
    this.jumpHeight = 0; this.jumpVelocity = 0;
    this.revealedSecrets.clear();
    this.checkDiscoveries(false);
    this.updateVehicles();
    this.settlement.update(this.data);
    this.carrierTier = -1;
    this.notification = null; this.notifications = [];
    this.cinematicTime = 0; this.cinematicDone = false;
    this.autosaveTimer = 0; this.returnCooldown = 0;
    this.accumulator = 0; this.harvestAccumulator = 0;
    this.lastHarvestCell = -1; this.lastHarvestAt = -1; this.currentHarvestCell = -1;
    this.input.clear();
  }

  pause(): void {
    if (this.mode !== 'PLAYING') return;
    this.mode = 'PAUSED'; this.panel = 'none'; this.input.clear(); this.input.releaseLock();
    this.queueSave(); this.emit();
  }

  resume(): void {
    if (this.mode !== 'PAUSED') return;
    this.mode = 'PLAYING'; this.panel = 'none'; this.lastTime = performance.now(); this.accumulator = 0;
    this.input.requestLock(); this.emit();
  }

  openPanel(panel: Panel): void {
    if (!['PLAYING', 'PAUSED', 'TITLE'].includes(this.mode)) return;
    this.panel = panel; this.input.clear();
    if (this.mode === 'PLAYING') this.input.releaseLock();
    this.emit();
  }

  closePanel(): void {
    this.panel = 'none';
    if (this.mode === 'PLAYING') this.input.requestLock();
    this.emit();
  }

  setShopTab(tab: GameSnapshot['shopTab']): void { this.shopTab = tab; this.emit(); }

  async returnTitle(): Promise<void> {
    if (this.mode === 'PLAYING' || this.mode === 'PAUSED' || this.mode === 'VICTORY') await this.queueSave();
    this.mode = 'TITLE'; this.panel = 'none'; this.input.clear(); this.input.releaseLock();
    this.hasSave = await this.saves.hasSave(); this.emit();
  }

  private handleAction(key: string): void {
    if (key === 'Escape') { if (this.panel !== 'none') this.closePanel(); else this.pause(); return; }
    if (this.mode !== 'PLAYING') return;
    if (key === 'KeyE') this.interact();
    else if (key === 'KeyM') this.openPanel('map');
    else if (key === 'KeyF') this.toggleDetector();
    else if (/^Digit[1-5]$/.test(key)) this.selectTool(Number(key.at(-1)) - 1);
  }

  selectTool(id: number): void {
    if (this.data.activeVehicle !== null || id < 0 || id > 4 || !this.data.ownedTools.includes(id)) return;
    this.data.selectedHandTool = id; this.harvestAccumulator = 0; this.emit();
  }

  private cycleTool(direction: number): void {
    const tools = this.data.ownedTools.filter(id => id <= 4);
    const current = tools.indexOf(this.data.selectedHandTool);
    this.selectTool(tools[(current + direction + tools.length) % tools.length]);
  }

  toggleDetector(): void {
    if (!this.data.detectorUnlocked) return;
    this.data.detectorEnabled = !this.data.detectorEnabled;
    this.audio.play('ui'); this.emit();
  }

  private currentPosition(): { x: number; y: number; z: number } {
    if (this.data.activeVehicle !== null) {
      const vehicle = this.data.vehicleStates.find(v => v.toolId === this.data.activeVehicle)!;
      return { x: vehicle.x, y: vehicle.y, z: vehicle.z };
    }
    return this.data.playerTransform;
  }

  private interaction(): InteractionData | null {
    const position = this.currentPosition();
    if (this.data.activeVehicle !== null) {
      if (this.data.carriedEars > 0 && distance2D(position, POSITIONS.hopper) <= 6) return { key: 'interact.unload', values: { amount: compactNumber(this.settings.language, this.data.carriedEars) } };
      return { key: 'interact.exit' };
    }
    for (const secret of SECRETS) {
      if (!this.revealedSecrets.has(secret.id) || this.data.foundSecrets.includes(secret.id)) continue;
      const p = cellCenter(secret.cellX, secret.cellZ);
      if (distance2D(position, p) <= 3) return { key: 'interact.secret', values: { name: t(this.settings.language, secret.nameKey) } };
    }
    if (distance2D(position, POSITIONS.hopper) <= 3.4 && this.data.carriedEars > 0) return { key: 'interact.unload', values: { amount: number(this.settings.language, this.data.carriedEars) } };
    if (distance2D(position, POSITIONS.shop) <= 5) return { key: 'interact.shop' };
    if (distance2D(position, POSITIONS.museum) <= 5) return { key: 'interact.museum' };
    let nearest: { id: number; distance: number } | null = null;
    for (const vehicle of this.data.vehicleStates) {
      if (!vehicle.purchased) continue;
      const distance = distance2D(position, vehicle);
      if (distance <= 5.5 && (!nearest || distance < nearest.distance)) nearest = { id: vehicle.toolId, distance };
    }
    if (nearest) return { key: 'interact.enter', values: { name: t(this.settings.language, TOOLS[nearest.id].nameKey) } };
    return null;
  }

  interact(): void {
    if (this.mode !== 'PLAYING' || this.panel !== 'none') return;
    const position = this.currentPosition();
    if (this.data.activeVehicle !== null) {
      if (this.data.carriedEars > 0 && distance2D(position, POSITIONS.hopper) <= 6) this.unload();
      else this.exitVehicle();
      return;
    }
    for (const secret of SECRETS) {
      if (!this.revealedSecrets.has(secret.id) || this.data.foundSecrets.includes(secret.id)) continue;
      if (distance2D(position, cellCenter(secret.cellX, secret.cellZ)) <= 3) { this.collectSecret(secret.id); return; }
    }
    if (distance2D(position, POSITIONS.hopper) <= 3.4 && this.data.carriedEars > 0) { this.unload(); return; }
    if (distance2D(position, POSITIONS.shop) <= 5) { this.openPanel('shop'); return; }
    if (distance2D(position, POSITIONS.museum) <= 5) { this.openPanel('museum'); return; }
    for (const vehicle of this.data.vehicleStates) if (vehicle.purchased && distance2D(position, vehicle) <= 5.5) { this.enterVehicle(vehicle.toolId); return; }
  }

  private unload(): void {
    if (this.data.carriedEars <= 0) return;
    const amount = this.data.carriedEars;
    this.data.hopperEars += amount; this.data.carriedEars = 0; this.data.unloadCount++;
    this.fullNotified = false; this.audio.play('unload');
    this.notify('notify.unload', { amount: number(this.settings.language, amount) });
    this.effects.harvest(POSITIONS.hopper.x, 2.5, POSITIONS.hopper.z, Math.min(amount, 10000));
    this.queueSave(); this.emit();
  }

  private enterVehicle(id: number): void {
    const vehicle = this.data.vehicleStates.find(v => v.toolId === id);
    if (!vehicle?.purchased) return;
    this.data.activeVehicle = id; this.viewYaw = vehicle.yaw; this.pitch = -0.06;
    this.audio.play('ui'); this.notify('tutorial.vehicle'); this.emit();
  }

  private exitVehicle(): void {
    const vehicle = this.data.vehicleStates.find(v => v.toolId === this.data.activeVehicle);
    if (!vehicle) { this.data.activeVehicle = null; return; }
    const side = vehicle.yaw + Math.PI / 2;
    let x = vehicle.x + Math.sin(side) * 5;
    let z = vehicle.z + Math.cos(side) * 5;
    if (this.isBlocked(x, z)) { x = vehicle.x - Math.sin(side) * 5; z = vehicle.z - Math.cos(side) * 5; }
    this.data.playerTransform = { x: THREE.MathUtils.clamp(x, -250, 250), y: 0, z: THREE.MathUtils.clamp(z, -250, 250), yaw: vehicle.yaw };
    this.data.activeVehicle = null; this.viewYaw = vehicle.yaw; this.input.clear(); this.queueSave(); this.emit();
  }

  returnCamp(): void {
    if (this.returnCooldown > 0) { this.notify('notify.returnCooldown', { seconds: Math.ceil(this.returnCooldown) }, 'warning'); return; }
    this.data.playerTransform = { x: 0, y: 0, z: 9, yaw: Math.PI };
    if (this.data.activeVehicle !== null) {
      const vehicle = this.data.vehicleStates.find(v => v.toolId === this.data.activeVehicle)!;
      vehicle.x = POSITIONS.garage.x + (vehicle.toolId - 5) * 9; vehicle.z = POSITIONS.garage.z; vehicle.yaw = Math.PI;
    }
    this.returnCooldown = 60; this.viewYaw = Math.PI; this.notify('notify.return');
    if (this.mode === 'PAUSED') this.resume();
  }

  buy(kind: 'tool' | 'carrier' | 'production' | 'festival', id: number): void {
    let status: PurchaseStatus;
    if (kind === 'tool') status = id >= 5 ? buyVehicle(this.data, id) : buyTool(this.data, id);
    else if (kind === 'carrier') status = buyCarrier(this.data, id);
    else if (kind === 'production') status = buyProduction(this.data, id);
    else status = buyFestival(this.data);
    if (status === 'owned') return;
    if (status !== 'bought') {
      this.audio.play('error');
      this.notify(status === 'coins' ? 'notify.noCoins' : 'notify.locked', undefined, 'warning'); this.emit(); return;
    }
    const nameKey = kind === 'tool' ? TOOLS[id].nameKey : kind === 'carrier' ? CARRIERS[id].nameKey : kind === 'production' ? PRODUCTION[id].nameKey : 'shop.festival';
    this.audio.play('purchase'); this.notify('notify.purchase', { name: t(this.settings.language, nameKey) }, 'success');
    if (kind === 'tool' && id === 7) this.notify('notify.factory', undefined, 'success');
    this.updateVehicles(); this.settlement.update(this.data); this.queueSave(); this.checkVictory(); this.emit();
  }

  private updateVehicles(): void {
    for (const vehicle of this.data.vehicleStates) {
      let object = this.vehicleMeshes.get(vehicle.toolId);
      if (vehicle.purchased && !object) { object = createVehicle(vehicle.toolId); this.vehicleMeshes.set(vehicle.toolId, object); this.scene.add(object); }
      if (object) { object.visible = vehicle.purchased; object.position.set(vehicle.x, vehicle.y, vehicle.z); object.rotation.y = vehicle.yaw; }
    }
  }

  private collectSecret(id: string): void {
    if (this.data.foundSecrets.includes(id)) return;
    const secret = SECRETS.find(item => item.id === id);
    if (!secret) return;
    this.data.foundSecrets.push(id);
    const reward = discoveryReward(this.data);
    this.data.coins += reward; this.data.lifetimeCoins += reward;
    const first = !this.data.detectorUnlocked;
    this.data.detectorUnlocked = true; this.data.detectorEnabled = first;
    this.audio.play('secret'); this.notify('notify.secret', { name: t(this.settings.language, secret.nameKey), reward: number(this.settings.language, reward) }, 'success');
    if (first) this.notify('notify.detector');
    this.settlement.update(this.data); this.queueSave(); this.emit();
  }

  private checkDiscoveries(showNotifications = true): void {
    for (const secret of SECRETS) {
      const index = secret.cellX + secret.cellZ * WORLD.gridSize;
      if (this.grid.remaining[index] <= WORLD.earsPerCell * 0.2) this.revealedSecrets.add(secret.id);
    }
    for (const landmark of LANDMARKS) {
      if (this.data.activatedLandmarks.includes(landmark.id)) continue;
      let cells = 0; let ratio = 0;
      for (let dz = -landmark.radius; dz <= landmark.radius; dz++) for (let dx = -landmark.radius; dx <= landmark.radius; dx++) {
        const x = landmark.cellX + dx; const z = landmark.cellZ + dz;
        if (x < 0 || z < 0 || x >= 128 || z >= 128) continue;
        ratio += 1 - this.grid.remaining[x + z * 128] / WORLD.earsPerCell; cells++;
      }
      if (cells && ratio / cells >= 0.9) {
        this.data.activatedLandmarks.push(landmark.id);
        if (showNotifications) { this.audio.play('landmark'); this.notify('notify.landmark', { name: t(this.settings.language, landmark.nameKey) }, 'success'); this.queueSave(); }
      }
    }
  }

  private detectorTarget(): GameSnapshot['detectorTarget'] {
    if (!this.data.detectorEnabled || !this.data.detectorUnlocked || this.data.foundSecrets.length === SECRETS.length) return null;
    const position = this.currentPosition();
    let target: { id: string; distance: number; angle: number } | null = null;
    for (const secret of SECRETS) {
      if (this.data.foundSecrets.includes(secret.id)) continue;
      const p = cellCenter(secret.cellX, secret.cellZ);
      const distance = distance2D(position, p);
      if (distance > 80 || (target && distance >= target.distance)) continue;
      const worldAngle = Math.atan2(-(p.x - position.x), -(p.z - position.z));
      target = { id: secret.id, distance, angle: angleDelta(worldAngle, this.viewYaw) };
    }
    return target;
  }

  private shapeForTool(id: number): HarvestShape {
    const tool = TOOLS[id];
    const position = this.currentPosition();
    const yaw = this.data.activeVehicle !== null ? this.data.vehicleStates.find(v => v.toolId === id)!.yaw : this.data.playerTransform.yaw;
    return { kind: tool.shape, x: position.x, z: position.z, yaw, radius: tool.radius, angle: tool.angle, width: tool.width, length: tool.length };
  }

  private attemptHarvest(manualAction: boolean): void {
    const id = this.data.activeVehicle ?? this.data.selectedHandTool;
    const tool = TOOLS[id];
    if (manualAction && id <= 3) {
      if (this.toolCooldown > 0) return;
      this.toolCooldown = tool.actionDuration;
    }
    const shape = this.shapeForTool(id);
    if (id >= 4 && !this.grid.hasWheat(shape)) return;
    let budget: number;
    if (id <= 3) budget = tool.actionAmount;
    else {
      budget = Math.floor(this.harvestAccumulator);
      if (budget <= 0) return;
      this.harvestAccumulator -= budget;
    }
    const capacity = id === 7 ? WORLD.totalEars : CARRIERS[this.data.highestCarrier].capacity - this.data.carriedEars;
    if (capacity <= 0) {
      this.harvestAccumulator = 0;
      if (!this.fullNotified) { this.fullNotified = true; this.audio.play('full'); this.notify('tutorial.full', undefined, 'warning'); }
      return;
    }
    const result = this.grid.harvest(shape, budget, capacity);
    if (!result.amount) return;
    this.data.harvestedEars += result.amount;
    if (id === 7) {
      const events = processDirectEars(this.data, result.amount);
      this.handleProduction(events);
      if (events.bread > 0 && this.effects.activeParticles < 1000) {
        const fx = -Math.sin(shape.yaw); const fz = -Math.cos(shape.yaw);
        this.effects.loaves(shape.x - fx * 4, 3, shape.z - fz * 4);
      }
    } else this.data.carriedEars += result.amount;
    if (id <= 3) {
      this.lastHarvestCell = result.changedCells[0];
      this.lastHarvestAt = this.data.playTimeSeconds;
    }
    if (id === 0 && result.changedCells.length === 1) {
      this.camera.updateMatrixWorld();
      this.handWorldPosition.set(0.42, -0.34, -0.72);
      this.camera.localToWorld(this.handWorldPosition);
      this.fieldRenderer.animateHandHarvest(result.changedCells[0], result.amount, performance.now() / 1000, this.handWorldPosition);
    }
    const fx = -Math.sin(shape.yaw); const fz = -Math.cos(shape.yaw);
    this.effects.harvest(shape.x + fx * 1.5, 1.1, shape.z + fz * 1.5, result.amount);
    this.swing = 1; this.audio.play(id === 0 ? 'pluck' : `tool${Math.min(id, 4)}`);
    if (id !== 7 && this.data.carriedEars >= CARRIERS[this.data.highestCarrier].capacity && !this.fullNotified) {
      this.fullNotified = true; this.audio.play('full'); this.notify('tutorial.full', undefined, 'warning');
    }
    this.checkDiscoveries(); this.checkVictory();
  }

  private handleProduction(events: ProductionEvents): void {
    if (events.bread > 0 && this.data.breadDelivered === events.bread) {
      this.audio.play('bread'); this.notify('notify.bread', { coins: 20 }, 'success');
    }
    for (const id of events.orders) {
      const order = ORDERS[id];
      this.audio.play('order');
      this.notify('notify.order', { name: t(this.settings.language, order.nameKey), reward: number(this.settings.language, order.reward) }, 'success');
      this.queueSave();
    }
  }

  private fixedUpdate(dt: number): void {
    this.data.playTimeSeconds += dt;
    this.autosaveTimer += dt;
    this.returnCooldown = Math.max(0, this.returnCooldown - dt);
    this.toolCooldown = Math.max(0, this.toolCooldown - dt);
    this.swing = Math.max(0, this.swing - dt * 3.2);
    if (this.notificationTime > 0) {
      this.notificationTime -= dt;
      if (this.notificationTime <= 0) this.notification = null;
    }
    if (!this.notification && this.notifications.length) { this.notification = this.notifications.shift()!; this.notificationTime = 3.4; }
    if (this.panel === 'none') {
      this.move(dt);
      const id = this.data.activeVehicle ?? this.data.selectedHandTool;
      if (id >= 4) this.harvestAccumulator = Math.min(TOOLS[id].rate * 0.2, this.harvestAccumulator + TOOLS[id].rate * dt);
      if (this.input.harvesting || this.pendingHarvestClick) {
        if (id <= 3) this.attemptHarvest(true);
        else if (this.data.activeVehicle === null || this.movingVehicle() || this.grid.hasWheat(this.shapeForTool(id))) this.attemptHarvest(false);
      }
      this.pendingHarvestClick = false;
    }
    this.handleProduction(stepProduction(this.data, dt));
    this.checkVictory();
    if (this.autosaveTimer >= WORLD.autosaveSeconds) { this.autosaveTimer = 0; this.queueSave(); }
  }

  private movingVehicle(): boolean {
    return this.input.keys.has('KeyW') || this.input.keys.has('KeyS') || this.input.keys.has('KeyA') || this.input.keys.has('KeyD');
  }

  private move(dt: number): void {
    if (this.data.activeVehicle !== null) {
      const vehicle = this.data.vehicleStates.find(v => v.toolId === this.data.activeVehicle)!;
      const throttle = (this.input.keys.has('KeyW') ? 1 : 0) - (this.input.keys.has('KeyS') ? 1 : 0);
      const steering = (this.input.keys.has('KeyA') ? 1 : 0) - (this.input.keys.has('KeyD') ? 1 : 0);
      vehicle.yaw += steering * dt * (throttle < 0 ? -1 : 1) * 1.25;
      const speed = TOOLS[vehicle.toolId].speed;
      const nextX = THREE.MathUtils.clamp(vehicle.x - Math.sin(vehicle.yaw) * throttle * speed * dt, -250, 250);
      const nextZ = THREE.MathUtils.clamp(vehicle.z - Math.cos(vehicle.yaw) * throttle * speed * dt, -250, 250);
      if (!this.isBlocked(nextX, vehicle.z)) vehicle.x = nextX;
      if (!this.isBlocked(vehicle.x, nextZ)) vehicle.z = nextZ;
      this.viewYaw = vehicle.yaw + THREE.MathUtils.clamp(angleDelta(this.viewYaw, vehicle.yaw), -1.15, 1.15);
      return;
    }
    const player = this.data.playerTransform;
    let forward = (this.input.keys.has('KeyW') ? 1 : 0) - (this.input.keys.has('KeyS') ? 1 : 0);
    let right = (this.input.keys.has('KeyD') ? 1 : 0) - (this.input.keys.has('KeyA') ? 1 : 0);
    const length = Math.hypot(forward, right) || 1; forward /= length; right /= length;
    let speed = this.input.keys.has('ShiftLeft') || this.input.keys.has('ShiftRight') ? 7 : 4.5;
    if (this.data.selectedHandTool === 4) speed = Math.min(speed, 4);
    const fx = -Math.sin(player.yaw); const fz = -Math.cos(player.yaw);
    const rx = Math.cos(player.yaw); const rz = -Math.sin(player.yaw);
    const dx = (fx * forward + rx * right) * speed * dt;
    const dz = (fz * forward + rz * right) * speed * dt;
    const nextX = THREE.MathUtils.clamp(player.x + dx, -254, 254);
    const nextZ = THREE.MathUtils.clamp(player.z + dz, -254, 254);
    if (!this.isBlocked(nextX, player.z)) player.x = nextX;
    if (!this.isBlocked(player.x, nextZ)) player.z = nextZ;
    if (this.jumpHeight <= 0 && this.input.keys.has('Space')) this.jumpVelocity = 5;
    this.jumpVelocity -= 14 * dt; this.jumpHeight += this.jumpVelocity * dt;
    if (this.jumpHeight < 0) { this.jumpHeight = 0; this.jumpVelocity = 0; }
    if (Math.abs(forward) + Math.abs(right) > 0) this.walkingTime += dt * speed;
  }

  private isBlocked(x: number, z: number): boolean {
    for (const collider of this.settlement.colliders) if (x + 0.35 > collider.minX && x - 0.35 < collider.maxX && z + 0.35 > collider.minZ && z - 0.35 < collider.maxZ) return true;
    for (const landmark of LANDMARKS) {
      if (!this.data.activatedLandmarks.includes(landmark.id)) continue;
      const center = cellCenter(landmark.cellX, landmark.cellZ);
      const radius = landmark.id === 'ovenDoor' ? 7 : landmark.id === 'buriedBakery' ? 6 : 4.5;
      if (Math.hypot(x - center.x, z - center.z) < radius + 0.35) return true;
    }
    return false;
  }

  private checkVictory(): void {
    if (this.data.victorySeen || this.mode !== 'PLAYING') return;
    if (this.grid.totalRemaining === 0 && this.data.breadDelivered >= ORDERS[7].threshold && this.data.festivalSquareBuilt) {
      this.data.victorySeen = true; this.mode = 'VICTORY'; this.panel = 'none';
      this.cinematicTime = 0; this.cinematicDone = false;
      this.input.clear(); this.input.releaseLock(); this.audio.play('victory'); this.queueSave(); this.emit();
    }
  }

  skipVictory(): void { if (this.mode === 'VICTORY') { this.cinematicDone = true; this.cinematicTime = 35; this.emit(); } }
  continueAfterVictory(): void { if (this.mode === 'VICTORY') { this.mode = 'PLAYING'; this.cinematicDone = true; this.input.requestLock(); this.emit(); } }

  updateSettings(patch: Partial<Settings>): void {
    this.settings = { ...this.settings, ...patch };
    saveSettings(this.settings); this.audio.applySettings(this.settings);
    this.camera.fov = this.settings.fov; this.camera.updateProjectionMatrix();
    this.applyQuality(); this.emit();
  }

  setLanguage(language: Language): void { this.updateSettings({ language }); document.documentElement.lang = language; }

  private applyQuality(): void {
    const quality = this.settings.quality === 'Auto' ? this.effectiveQuality : this.settings.quality;
    const config = QUALITY[quality];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, config.pixelRatio, config.renderScale));
    this.renderer.shadowMap.enabled = config.shadows;
    this.fieldRenderer?.setQuality(this.settings.quality, this.effectiveQuality);
    this.resize();
  }

  private resize = (): void => {
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height); this.camera.updateProjectionMatrix();
  };

  private visibility = (): void => {
    if (document.hidden && this.mode === 'PLAYING') this.pause();
    this.lastTime = performance.now(); this.accumulator = 0;
  };
  private beforeUnload = (): void => { if (this.mode === 'PLAYING' || this.mode === 'PAUSED') void this.queueSave(); };

  private async queueSave(): Promise<void> {
    if (this.saving) { this.saveQueued = true; return; }
    this.saving = true; this.saveStatus = 'saving';
    try { await this.saves.save(this.data, this.grid); this.saveStatus = 'saved'; this.hasSave = true; }
    catch { this.saveStatus = 'error'; }
    finally {
      this.saving = false;
      if (this.saveQueued) { this.saveQueued = false; void this.queueSave(); }
    }
  }

  private notify(key: string, values?: Record<string, string | number>, kind: NotificationData['kind'] = 'info'): void {
    this.notifications.push({ id: ++this.notificationId, key, values, kind });
    if (this.notifications.length > 12) this.notifications.shift();
    if (!this.notification) { this.notification = this.notifications.shift()!; this.notificationTime = 3.4; }
  }

  private hint(): string | null {
    if (this.data.activeVehicle === 7 && this.grid.totalRemaining > 0) return 'tutorial.factory';
    if (this.data.harvestedEars === 0) return 'tutorial.first';
    if (this.data.breadDelivered === 0) {
      if (this.data.hopperEars + this.data.grainBuffer + this.data.flourBuffer > 0) return 'tutorial.production';
      if (this.data.carriedEars > 0) return 'tutorial.hopper';
      return 'tutorial.carrier';
    }
    if (this.data.highestCompletedOrder >= 0 && !this.data.ownedTools.includes(1)) return 'tutorial.shop';
    if (this.grid.totalRemaining === 0 && this.data.breadDelivered < ORDERS[7].threshold) return 'tutorial.production';
    if (this.data.breadDelivered >= ORDERS[7].threshold && !this.data.festivalSquareBuilt) return 'hud.finalTask';
    return null;
  }

  private wheatHealth(): GameSnapshot['wheatHealth'] {
    if (this.currentHarvestCell >= 0) {
      return { remainingEars: this.grid.remaining[this.currentHarvestCell], maxEars: WORLD.earsPerCell, opacity: 1 };
    }
    if (this.lastHarvestCell < 0 || this.lastHarvestAt < 0) return null;
    const opacity = harvestHealthOpacity(this.data.playTimeSeconds - this.lastHarvestAt);
    if (opacity <= 0) return null;
    return { remainingEars: this.grid.remaining[this.lastHarvestCell], maxEars: WORLD.earsPerCell, opacity };
  }

  private snapshot(): GameSnapshot {
    const position = this.currentPosition();
    return {
      ready: this.ready, mode: this.mode, panel: this.panel, shopTab: this.shopTab, hasSave: this.hasSave, saveStatus: this.saveStatus,
      fieldRemainingEars: this.grid.totalRemaining, clearedPercent: (1 - this.grid.totalRemaining / WORLD.totalEars) * 100,
      carriedEars: this.data.carriedEars, carrierCapacity: CARRIERS[this.data.highestCarrier].capacity,
      hopperEars: this.data.hopperEars, grainBuffer: this.data.grainBuffer, flourBuffer: this.data.flourBuffer,
      coins: this.data.coins, lifetimeCoins: this.data.lifetimeCoins, breadDelivered: this.data.breadDelivered,
      orderIndex: this.data.highestCompletedOrder, productionTier: this.data.productionTier, productionCapacity: PRODUCTION[this.data.productionTier].capacity,
      ownedTools: [...this.data.ownedTools], highestCarrier: this.data.highestCarrier, selectedTool: this.data.activeVehicle ?? this.data.selectedHandTool,
      foundSecrets: [...this.data.foundSecrets], revealedSecrets: [...this.revealedSecrets], activatedLandmarks: [...this.data.activatedLandmarks],
      detectorUnlocked: this.data.detectorUnlocked, detectorEnabled: this.data.detectorEnabled, detectorTarget: this.detectorTarget(),
      festivalSquareBuilt: this.data.festivalSquareBuilt, victorySeen: this.data.victorySeen, cinematicDone: this.cinematicDone,
      playTimeSeconds: this.data.playTimeSeconds, harvestedEars: this.data.harvestedEars, unloadCount: this.data.unloadCount, purchaseCount: this.data.purchaseCount,
      playerPosition: { x: position.x, y: position.y, z: position.z }, activeVehicle: this.data.activeVehicle,
      vehicles: structuredClone(this.data.vehicleStates), settings: { ...this.settings }, notification: this.notification,
      interaction: this.interaction(), hint: this.hint(), wheatHealth: this.wheatHealth(), mapCells: this.grid.mapSnapshot(),
      fps: this.fps, drawCalls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles,
      wheatInstances: this.fieldRenderer.activeInstances, particles: this.effects.activeParticles, dirtyChunks: this.fieldRenderer.lastDirtyCount,
      renderer: this.rendererString, debug: this.debug,
    };
  }

  private emit(): void { if (this.ready) this.onSnapshot(this.snapshot()); }

  private applyLook(): void {
    if (this.mode !== 'PLAYING' || this.panel !== 'none') { this.input.consumeLook(); return; }
    const look = this.input.consumeLook();
    this.viewYaw -= look.x * this.settings.sensitivity;
    this.pitch -= look.y * this.settings.sensitivity * (this.settings.invertY ? -1 : 1);
    this.pitch = THREE.MathUtils.clamp(this.pitch, -1.45, 1.45);
    if (this.data.activeVehicle === null) this.data.playerTransform.yaw = this.viewYaw;
  }

  private updateCamera(time: number): void {
    if (this.mode === 'TITLE' || this.mode === 'BOOT' || this.mode === 'LOADING') {
      const angle = time * 0.035;
      this.camera.position.set(Math.cos(angle) * 108, 66, Math.sin(angle) * 108);
      this.camera.lookAt(0, 2, 0); this.toolRig.visible = false; this.carrierRig.visible = false; return;
    }
    if (this.mode === 'VICTORY' && !this.cinematicDone) {
      const phase = this.cinematicTime / 35;
      const angle = phase * Math.PI * 1.4;
      const radius = 110 - phase * 55;
      this.camera.position.set(Math.cos(angle) * radius, 30 + Math.sin(phase * Math.PI) * 55, Math.sin(angle) * radius - phase * 25);
      this.camera.lookAt(0, 3, -20); this.toolRig.visible = false; this.carrierRig.visible = false; return;
    }
    const position = this.currentPosition();
    if (this.data.activeVehicle !== null) {
      const scale = this.data.activeVehicle === 5 ? 0.8 : this.data.activeVehicle === 6 ? 1.15 : 1.4;
      this.camera.position.set(position.x, this.data.activeVehicle === 7 ? 7.6 : 4.6 * scale, position.z);
      this.toolRig.visible = false; this.carrierRig.visible = false;
    } else {
      const moving = this.input.keys.has('KeyW') || this.input.keys.has('KeyA') || this.input.keys.has('KeyS') || this.input.keys.has('KeyD');
      const bob = moving && this.settings.cameraBob && !this.settings.reducedMotion ? Math.sin(this.walkingTime * 1.8) * 0.025 : 0;
      this.camera.position.set(position.x, 1.7 + this.jumpHeight + bob, position.z);
      this.toolRig.visible = true; this.carrierRig.visible = true;
    }
    this.camera.rotation.set(this.pitch, this.viewYaw, 0);
    this.camera.fov = this.settings.fov; this.camera.updateProjectionMatrix();
    const selected = this.data.selectedHandTool;
    for (const [id, model] of this.toolModels) model.visible = id === selected && this.data.activeVehicle === null;
    const swing = this.settings.reducedMotion ? 0 : Math.sin(this.swing * Math.PI) * 0.65;
    this.toolRig.rotation.x = -0.2 - swing;
    this.toolRig.rotation.z = -0.1 - swing * 0.3;
    if (this.carrierTier !== this.data.highestCarrier) {
      this.carrierTier = this.data.highestCarrier; this.carrierRig.clear();
      if (this.carrierTier > 0) {
        const size = 0.16 + this.carrierTier * 0.035;
        const carrier = box(size * 1.4, size, size, new THREE.MeshStandardMaterial({ color: this.carrierTier % 2 ? 0x9a603a : 0x337e79, roughness: 0.9 }));
        carrier.rotation.z = 0.2; this.carrierRig.add(carrier);
      }
      this.carrierRig.position.set(-0.5, -0.55, -0.9);
    }
  }

  private frame(timeMs: number): void {
    if (this.disposed) return;
    const delta = this.lastTime ? Math.min(0.1, (timeMs - this.lastTime) / 1000) : 0;
    this.lastTime = timeMs;
    this.applyLook();
    if (this.mode === 'PLAYING') {
      this.accumulator += delta;
      let steps = 0;
      while (this.accumulator >= WORLD.fixedStep && steps < WORLD.maxSteps) { this.fixedUpdate(WORLD.fixedStep); this.accumulator -= WORLD.fixedStep; steps++; }
      if (steps === WORLD.maxSteps) this.accumulator = 0;
    } else this.accumulator = 0;
    if (this.mode === 'VICTORY' && !this.cinematicDone) {
      this.cinematicTime += delta;
      if (this.cinematicTime >= 35) this.cinematicDone = true;
    }
    const seconds = timeMs / 1000;
    this.updateCamera(seconds);
    this.updateVehicles();
    this.currentHarvestCell = this.mode === 'PLAYING' && this.panel === 'none' && this.data.activeVehicle === null && this.data.selectedHandTool <= 3
      ? this.grid.harvestTarget(this.shapeForTool(this.data.selectedHandTool)) : -1;
    this.fieldRenderer.setHarvestTarget(this.currentHarvestCell);
    this.fieldRenderer.update(this.camera.position, seconds, this.settings.reducedMotion);
    this.settlement.animate(seconds, this.data.hopperEars + this.data.grainBuffer + this.data.flourBuffer > 0, this.settings.reducedMotion);
    this.discoveryRenderer.update(this.data, this.revealedSecrets, seconds, this.settings.reducedMotion);
    const detectorTarget = this.detectorTarget();
    const detectorSecret = detectorTarget && detectorTarget.distance <= 30 ? SECRETS.find(secret => secret.id === detectorTarget.id) : undefined;
    this.detectorMarker.visible = this.mode === 'PLAYING' && !!detectorSecret;
    if (detectorSecret) {
      const point = cellCenter(detectorSecret.cellX, detectorSecret.cellZ);
      this.detectorMarker.position.set(point.x, 3 + (this.settings.reducedMotion ? 0 : Math.sin(seconds * 3) * 0.2), point.z);
      this.detectorMarker.rotation.z = seconds;
    }
    this.effects.update(delta, this.settings.reducedMotion);
    this.audio.update(this.mode === 'PLAYING', this.data.productionTier, this.data.activeVehicle, this.input.harvesting);
    this.renderer.render(this.scene, this.camera);
    this.trackPerformance(delta);
    if (timeMs - this.lastEmit >= 1000 / WORLD.hudHz) { this.lastEmit = timeMs; this.emit(); }
  }

  private trackPerformance(delta: number): void {
    this.fpsFrames++; this.fpsTime += delta;
    if (this.fpsTime >= 1) {
      this.fps = Math.round(this.fpsFrames / this.fpsTime); this.fpsFrames = 0; this.fpsTime = 0;
      const gl = this.renderer.getContext();
      const extension = gl.getExtension('WEBGL_debug_renderer_info');
      this.rendererString = extension ? String(gl.getParameter(extension.UNMASKED_RENDERER_WEBGL)) : 'WebGL2';
      if (this.settings.quality === 'Auto' && this.mode === 'PLAYING') {
        this.lowFpsTime = this.fps < 30 ? this.lowFpsTime + 1 : Math.max(0, this.lowFpsTime - 1);
        if (this.lowFpsTime >= 5 && this.effectiveQuality !== 'Low') {
          this.effectiveQuality = this.effectiveQuality === 'High' ? 'Medium' : 'Low'; this.lowFpsTime = 0; this.applyQuality();
        }
      }
    }
  }

  private debugUnlockTool(id: number): void {
    if (!TOOLS[id]) return;
    if (id >= 5) { const vehicle = this.data.vehicleStates.find(v => v.toolId === id)!; vehicle.purchased = true; }
    if (!this.data.ownedTools.includes(id)) this.data.ownedTools.push(id);
    if (id <= 4) this.data.selectedHandTool = id;
    this.updateVehicles(); this.emit();
  }

  private debugTeleport(point: string): void {
    const targets: Record<string, { x: number; z: number; yaw: number }> = {
      hopper: { x: 0, z: 4, yaw: 0 }, shop: { x: 8, z: 6, yaw: -Math.PI / 2 },
      garage: { x: 28, z: 15, yaw: Math.PI }, field: { x: 0, z: 63, yaw: Math.PI }, museum: { x: -13, z: 12, yaw: Math.PI / 2 },
    };
    const target = targets[point] ?? targets.field;
    this.data.activeVehicle = null; this.data.playerTransform = { ...target, y: 0 }; this.viewYaw = target.yaw; this.emit();
  }

  private debugPrepare(scene: string): void {
    if (scene === 'early') {
      this.data = createNewData(); this.data.coins = 40; this.data.highestCompletedOrder = 0; this.data.breadDelivered = 1; this.data.ownedTools = [0, 1];
      this.grid.reset(); this.afterLoad(); this.mode = 'PLAYING';
    } else if (scene === 'busy') {
      this.data = createNewData(); this.data.coins = 500_000_000; this.data.lifetimeCoins = 500_000_000;
      this.data.highestCompletedOrder = 5; this.data.breadDelivered = 10_000_000; this.data.productionTier = 6; this.data.highestCarrier = 6;
      this.data.ownedTools = [0, 1, 2, 3, 4, 5, 6];
      for (const vehicle of this.data.vehicleStates) if (vehicle.toolId <= 6) vehicle.purchased = true;
      this.data.hopperEars = 300_000_000; this.data.harvestedEars = 1_000_000_000; this.data.playerTransform = { x: 0, y: 0, z: 30, yaw: Math.PI };
      const heavy = this.data.vehicleStates.find(vehicle => vehicle.toolId === 6)!;
      heavy.x = 0; heavy.z = 60; heavy.yaw = Math.PI;
      this.grid.reset(); this.afterLoad(); this.mode = 'PLAYING'; this.enterVehicle(6);
    } else if (scene === 'factory') {
      this.data = createNewData(); this.data.coins = 50_000_000_000; this.data.lifetimeCoins = 50_000_000_000;
      this.data.highestCompletedOrder = 6; this.data.breadDelivered = 400_000_000; this.data.productionTier = 7; this.data.highestCarrier = 6;
      this.data.ownedTools = TOOLS.map(tool => tool.id); this.data.harvestedEars = 40_000_000_000;
      for (const vehicle of this.data.vehicleStates) vehicle.purchased = true;
      const factory = this.data.vehicleStates.find(vehicle => vehicle.toolId === 7)!;
      factory.x = 0; factory.z = 60; factory.yaw = Math.PI;
      this.grid.reset(); this.afterLoad(); this.mode = 'PLAYING'; this.enterVehicle(7);
    } else if (scene === 'discovery') {
      this.data = createNewData(); this.data.ownedTools = [0, 1];
      const secret = SECRETS[0]; const point = cellCenter(secret.cellX, secret.cellZ);
      this.data.playerTransform = { x: point.x, y: 0, z: point.z + 2, yaw: 0 };
      const index = secret.cellX + secret.cellZ * WORLD.gridSize;
      this.grid.reset(); this.grid.remaining[index] = WORLD.earsPerCell * 0.2; this.grid.totalRemaining -= WORLD.earsPerCell * 0.8;
      this.grid.dirtyChunks.add(this.grid.chunkForIndex(index)); this.data.harvestedEars = WORLD.earsPerCell * 0.8;
      this.afterLoad(); this.mode = 'PLAYING';
    } else if (scene === 'final') {
      this.data = createNewData(); this.data.coins = 50_000_000_000; this.data.lifetimeCoins = 307_200_000_000;
      this.data.highestCompletedOrder = 7; this.data.breadDelivered = 12_000_000_000; this.data.productionTier = 7; this.data.highestCarrier = 6;
      this.data.ownedTools = TOOLS.map(tool => tool.id); for (const vehicle of this.data.vehicleStates) vehicle.purchased = true;
      this.data.festivalSquareBuilt = true; this.data.harvestedEars = WORLD.totalEars;
      this.grid.remaining.fill(0); this.grid.totalRemaining = 0; this.grid.dirtyChunks.clear(); for (let i = 0; i < 64; i++) this.grid.dirtyChunks.add(i);
      this.afterLoad(); this.mode = 'PLAYING'; this.checkVictory();
    }
    this.emit();
  }

  dispose(): void {
    this.disposed = true; this.renderer.setAnimationLoop(null); this.input.dispose();
    window.removeEventListener('resize', this.resize); document.removeEventListener('visibilitychange', this.visibility);
    window.removeEventListener('beforeunload', this.beforeUnload); this.renderer.dispose();
  }
}
