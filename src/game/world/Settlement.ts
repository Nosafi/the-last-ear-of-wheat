import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LANDMARKS, POSITIONS, SECRETS, TOOLS } from '../config';
import type { GameData } from '../types';

const materials = {
  wood: new THREE.MeshStandardMaterial({ color: 0x6e4228, roughness: 0.9 }),
  darkWood: new THREE.MeshStandardMaterial({ color: 0x3d2a24, roughness: 0.95 }),
  cream: new THREE.MeshStandardMaterial({ color: 0xf2d9a6, roughness: 0.82 }),
  teal: new THREE.MeshStandardMaterial({ color: 0x267d7a, roughness: 0.65, metalness: 0.12 }),
  blue: new THREE.MeshStandardMaterial({ color: 0x265669, roughness: 0.65 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x73827e, roughness: 0.55, metalness: 0.5 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xe8b84b, roughness: 0.45, metalness: 0.25 }),
  terra: new THREE.MeshStandardMaterial({ color: 0xb85f3f, roughness: 0.9 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x192d2c, roughness: 0.75 }),
  bread: new THREE.MeshStandardMaterial({ color: 0xd7953e, roughness: 0.9 }),
  glow: new THREE.MeshStandardMaterial({ color: 0xffc95e, emissive: 0xff8a24, emissiveIntensity: 1.4 }),
};

function collapseStaticMeshes(root: THREE.Group, excluded = new Set<THREE.Object3D>()): void {
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert();
  const groups = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const originals: THREE.Mesh[] = [];
  const isExcluded = (object: THREE.Object3D): boolean => {
    let current: THREE.Object3D | null = object;
    while (current && current !== root) { if (excluded.has(current)) return true; current = current.parent; }
    return false;
  };
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh) || Array.isArray(object.material) || isExcluded(object)) return;
    const transform = inverse.clone().multiply(object.matrixWorld);
    const geometry = object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone();
    geometry.applyMatrix4(transform);
    const list = groups.get(object.material) ?? [];
    list.push(geometry); groups.set(object.material, list); originals.push(object);
  });
  for (const original of originals) { original.removeFromParent(); original.geometry.dispose(); }
  for (const [material, geometries] of groups) {
    const geometry = mergeGeometries(geometries, false);
    geometries.forEach(item => item.dispose());
    if (!geometry) continue;
    const combined = new THREE.Mesh(geometry, material);
    combined.castShadow = true; combined.receiveShadow = true;
    root.add(combined);
  }
}

export function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  object.castShadow = true;
  object.receiveShadow = true;
  return object;
}

export function box(w: number, h: number, d: number, material: THREE.Material, x = 0, y = h / 2, z = 0): THREE.Mesh {
  return mesh(new THREE.BoxGeometry(w, h, d), material, x, y, z);
}

export function cylinder(rt: number, rb: number, h: number, material: THREE.Material, x = 0, y = h / 2, z = 0, _segments = 8): THREE.Mesh {
  const radius = (rt + rb) / 2;
  return box(radius * 2, h, radius * 2, material, x, y, z);
}

export function voxelRing(radius: number, thickness: number, material: THREE.Material): THREE.Group {
  const ring = new THREE.Group();
  ring.add(box(radius * 2 + thickness, thickness, thickness, material, 0, radius, 0));
  ring.add(box(radius * 2 + thickness, thickness, thickness, material, 0, -radius, 0));
  ring.add(box(thickness, radius * 2 - thickness, thickness, material, -radius, 0, 0));
  ring.add(box(thickness, radius * 2 - thickness, thickness, material, radius, 0, 0));
  return ring;
}

function roof(group: THREE.Group, width: number, y: number, z = 0, material = materials.terra): void {
  group.add(box(width, 0.65, width * 0.82, material, 0, y, z));
  group.add(box(width * 0.78, 0.65, width * 0.64, material, 0, y + 0.55, z));
  group.add(box(width * 0.5, 0.65, width * 0.42, material, 0, y + 1.1, z));
}

function house(scale = 1): THREE.Group {
  const group = new THREE.Group();
  group.userData.footprint = { w: 8 * scale, d: 7 * scale };
  group.add(box(8 * scale, 5 * scale, 7 * scale, materials.cream));
  roof(group, 9 * scale, 6.4 * scale, 0);
  group.add(box(1.8 * scale, 3 * scale, 0.25, materials.darkWood, 0, 1.5 * scale, 3.55 * scale));
  for (const x of [-2.5, 2.5]) group.add(box(1.25 * scale, 1.4 * scale, 0.2, materials.glow, x * scale, 3 * scale, 3.58 * scale));
  return group;
}

export function createVehicle(toolId: number): THREE.Group {
  const group = new THREE.Group();
  const tool = TOOLS[toolId];
  const size = toolId === 5 ? 0.8 : toolId === 6 ? 1.15 : 1.4;
  group.add(box(5 * size, 2.4 * size, 7 * size, materials.teal, 0, 2.2 * size, 0));
  group.add(box(3.8 * size, 2.8 * size, 3.2 * size, materials.cream, 0, 4.5 * size, 0.8 * size));
  group.add(box(3.2 * size, 1.5 * size, 0.12, materials.blue, 0, 4.8 * size, 2.43 * size));
  group.add(box(tool.width, 0.55, 2.2, materials.gold, 0, 0.8, 4.8 * size));
  for (let x = -tool.width / 2 + 0.4; x < tool.width / 2; x += 0.8) {
    const tooth = box(0.18, 1.3, 0.18, materials.metal, x, 0.6, 6.1 * size);
    tooth.rotation.x = Math.PI / 2;
    group.add(tooth);
  }
  for (const x of [-2.5, 2.5]) for (const z of [-2.2, 2.2]) {
    const wheel = cylinder(1.25 * size, 1.25 * size, 0.75, materials.dark, x * size, 1.25 * size, z * size, 12);
    wheel.rotation.z = Math.PI / 2;
    group.add(wheel);
  }
  if (toolId === 7) {
    group.add(cylinder(0.65, 0.8, 5, materials.dark, -1.6, 8, -1.5));
    group.add(box(3.5, 1.2, 3.5, materials.terra, 0, 6.8, -1));
    for (const x of [-1, 0, 1]) group.add(box(0.55, 0.55, 0.55, materials.glow, x, 6.8, 0.8));
  }
  group.userData.toolId = toolId;
  collapseStaticMeshes(group);
  return group;
}

export function createToolModel(toolId: number): THREE.Group {
  const group = new THREE.Group();
  if (toolId === 0) {
    const hand = box(0.18, 0.18, 0.5, new THREE.MeshStandardMaterial({ color: 0xdca57c, roughness: 1 }), 0, 0, 0);
    hand.rotation.x = -0.4;
    group.add(hand);
  } else if (toolId === 1) {
    group.add(box(0.1, 0.1, 0.45, materials.wood));
    const blade = box(0.07, 0.24, 0.65, materials.metal, 0, 0.1, -0.48);
    blade.rotation.x = -0.18;
    group.add(blade);
  } else if (toolId === 2 || toolId === 3) {
    group.add(cylinder(0.04, 0.05, toolId === 3 ? 1.7 : 0.75, materials.wood));
    const blade = new THREE.Group();
    blade.position.set(0.2, toolId === 3 ? 0.82 : 0.35, 0);
    for (let i = 0; i < 4; i++) {
      const segment = box(toolId === 3 ? 0.32 : 0.2, 0.06, 0.09, materials.metal, i * (toolId === 3 ? 0.24 : 0.14), Math.sin(i * 0.8) * 0.16, 0);
      segment.rotation.z = -i * 0.28;
      blade.add(segment);
    }
    blade.rotation.z = 0.8;
    group.add(blade);
  } else {
    group.add(box(2.2, 0.35, 1.3, materials.teal, 0, -0.3, -0.5));
    group.add(box(3, 0.18, 0.35, materials.gold, 0, -0.2, -1.2));
    for (const x of [-0.8, 0.8]) {
      const wheel = cylinder(0.38, 0.38, 0.18, materials.dark, x, -0.35, 0);
      wheel.rotation.z = Math.PI / 2;
      group.add(wheel);
    }
  }
  collapseStaticMeshes(group);
  return group;
}

function createSecretModel(index: number): THREE.Group {
  const group = new THREE.Group();
  const gold = materials.gold;
  switch (index) {
    case 0: {
      group.add(cylinder(0.05, 0.05, 1.3, materials.metal));
      group.add(box(0.45, 0.15, 0.4, materials.metal, 0, 0.8, 0)); break;
    }
    case 1: group.add(cylinder(0.65, 0.65, 0.18, materials.blue)); break;
    case 2: group.add(box(0.85, 0.9, 0.7, gold)); group.add(cylinder(0.18, 0.24, 0.4, gold, 0, 0.65)); break;
    case 3: group.add(box(0.85, 0.65, 0.85, gold)); group.add(box(0.45, 0.35, 0.45, gold, 0, 0.55)); break;
    case 4: group.add(box(1, 0.45, 0.6, materials.teal)); for (const x of [-0.4, 0.4]) group.add(cylinder(0.25, 0.25, 0.15, materials.dark, x, 0, 0)); break;
    case 5: { group.add(box(0.8, 0.25, 0.8, materials.wood)); const horn = box(0.9, 0.8, 0.9, gold, 0, 0.85); horn.rotation.x = Math.PI; group.add(horn); break; }
    case 6: group.add(box(0.18, 1.5, 0.18, gold)); for (let i = 0; i < 4; i++) group.add(box(0.5, 0.2, 0.24, gold, 0, 0.65 + i * 0.22)); break;
    case 7: group.add(box(1.8, 0.8, 0.12, materials.teal)); group.add(box(0.12, 1.8, 0.12, materials.wood, 0, -0.8)); break;
    case 8: { const crown = voxelRing(0.5, 0.16, gold); crown.rotation.x = Math.PI / 2; group.add(crown); for (let i = 0; i < 4; i++) group.add(box(0.16, 0.6, 0.16, gold, i < 2 ? -0.45 : 0.45, 0.35, i % 2 ? -0.45 : 0.45)); break; }
    case 9: group.add(box(1.2, 0.75, 0.4, materials.terra)); break;
    case 10: group.add(box(1.2, 2.2, 0.15, materials.darkWood)); group.add(box(0.14, 0.14, 0.14, gold, 0.4, 0, 0.12)); break;
    default: group.add(box(0.5, 0.5, 0.5, gold));
  }
  const ring = voxelRing(1, 0.05, new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.7 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -0.35;
  group.add(ring);
  collapseStaticMeshes(group);
  return group;
}

function createLandmarkModel(index: number): THREE.Group {
  const group = new THREE.Group();
  if (index === 0) {
    group.add(cylinder(3, 4, 10, materials.cream));
    roof(group, 7, 11);
    const rotor = new THREE.Group(); rotor.position.set(0, 7, 4);
    for (let i = 0; i < 4; i++) { const blade = box(0.5, 7, 0.15, materials.wood, 0, 3.2); blade.rotation.z = i * Math.PI / 2; rotor.add(blade); }
    group.add(rotor); group.userData.rotor = rotor;
  } else if (index === 1) {
    const building = house(1.6); group.add(building); group.add(cylinder(0.7, 0.8, 7, materials.terra, 3, 7));
  } else if (index === 2) {
    group.add(box(14, 17, 1.4, materials.dark, 0, 8.5));
    group.add(box(11.5, 13.5, 1.6, materials.terra, 0, 8.5));
    group.add(box(0.5, 4, 0.5, materials.gold, 4.5, 8));
  } else {
    const loaf = box(6, 4, 12, materials.bread, 0, 3);
    loaf.rotation.z = Math.PI / 2; group.add(loaf);
    for (let x = -3; x <= 3; x += 2) { const cut = box(0.25, 0.4, 4, materials.cream, x, 5.3); cut.rotation.z = -0.5; group.add(cut); }
  }
  const rotor = group.userData.rotor as THREE.Object3D | undefined;
  collapseStaticMeshes(group, rotor ? new Set([rotor]) : undefined);
  return group;
}

export class Settlement {
  readonly group = new THREE.Group();
  readonly colliders: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [];
  private dynamic = new THREE.Group();
  private key = '';
  private permanentColliderCount = 0;
  private rotors: THREE.Object3D[] = [];
  private residents: THREE.Object3D[] = [];
  private marker = voxelRing(2.2, 0.16, materials.glow);

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    this.group.add(this.dynamic);
    this.buildPermanent();
    this.permanentColliderCount = this.colliders.length;
    collapseStaticMeshes(this.group, new Set([this.marker]));
  }

  private buildPermanent(): void {
    this.marker.position.set(POSITIONS.hopper.x, 0.15, POSITIONS.hopper.z);
    this.marker.rotation.x = Math.PI / 2;
    this.group.add(this.marker);
    const hopper = new THREE.Group();
    hopper.position.set(POSITIONS.hopper.x, 0, POSITIONS.hopper.z);
    hopper.add(cylinder(2.7, 1.5, 3.5, materials.gold));
    hopper.add(cylinder(1.1, 1.1, 2.5, materials.metal, 0, -0.5));
    hopper.add(box(5, 0.25, 0.3, materials.darkWood, 0, 4, 0));
    this.group.add(hopper);
    this.colliders.push({ minX: -2.4, maxX: 2.4, minZ: -2.4, maxZ: 2.4 });
    const shop = house(0.7); shop.position.set(POSITIONS.shop.x, 0, POSITIONS.shop.z); shop.rotation.y = -Math.PI / 2;
    const sign = box(4, 0.8, 0.2, materials.teal, 0, 5.7, 2.8); shop.add(sign); this.group.add(shop);
    const garage = new THREE.Group(); garage.position.set(POSITIONS.garage.x, 0, POSITIONS.garage.z);
    garage.add(box(24, 0.4, 18, materials.dark, 0, 0.2));
    for (const x of [-11, 11]) garage.add(box(0.5, 5, 18, materials.cream, x, 2.5));
    garage.add(box(24, 0.5, 18, materials.terra, 0, 5.5)); this.group.add(garage);
    const museum = house(0.8); museum.position.set(POSITIONS.museum.x, 0, POSITIONS.museum.z); museum.rotation.y = Math.PI / 2; this.group.add(museum);
    this.colliders.push(
      { minX: POSITIONS.shop.x - 2.5, maxX: POSITIONS.shop.x + 2.5, minZ: POSITIONS.shop.z - 3, maxZ: POSITIONS.shop.z + 3 },
      { minX: POSITIONS.museum.x - 3, maxX: POSITIONS.museum.x + 3, minZ: POSITIONS.museum.z - 3.5, maxZ: POSITIONS.museum.z + 3.5 },
    );
    for (let i = 0; i < 3; i++) this.group.add(box(5, 0.25, 1.2, materials.wood, -22 + i * 4, 1.2, 18));
  }

  update(data: GameData): void {
    const key = `${data.productionTier}:${data.highestCompletedOrder}:${data.festivalSquareBuilt}:${data.foundSecrets.length}`;
    if (key === this.key) return;
    this.key = key;
    this.dynamic.traverse(object => { if (object instanceof THREE.Mesh) object.geometry.dispose(); });
    this.dynamic.clear();
    this.rotors = [];
    this.residents = [];
    this.colliders.length = this.permanentColliderCount;
    const add = (object: THREE.Object3D, x: number, z: number, rotation = 0) => {
      object.position.set(x, 0, z); object.rotation.y = rotation; this.dynamic.add(object);
      const footprint = object.userData.footprint as { w: number; d: number } | undefined;
      if (footprint) {
        const swap = Math.abs(Math.sin(rotation)) > 0.5;
        const w = swap ? footprint.d : footprint.w; const d = swap ? footprint.w : footprint.d;
        this.colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
      }
    };
    add(box(5, 1, 2.5, materials.wood), -7, 0);
    add(cylinder(0.8, 0.8, 1.2, materials.terra), -8, -4);
    if (data.productionTier >= 1) { add(box(4, 3, 3, materials.teal), -12, -6); for (let i = 0; i < 5; i++) add(box(1, 1.3, 0.8, materials.cream), -15 + i, -10); }
    if (data.productionTier >= 2) {
      const mill = new THREE.Group(); mill.userData.footprint = { w: 8, d: 8 }; mill.add(cylinder(3, 4, 10, materials.cream)); roof(mill, 7, 11);
      const rotor = new THREE.Group(); rotor.position.set(0, 7, 3.6);
      for (let i = 0; i < 4; i++) { const blade = box(0.55, 7, 0.18, materials.wood, 0, 3.2); blade.rotation.z = i * Math.PI / 2; rotor.add(blade); }
      mill.add(rotor); this.rotors.push(rotor); add(mill, -34, -24);
    }
    if (data.productionTier >= 3) { const bakery = house(1.1); bakery.add(cylinder(0.6, 0.7, 6, materials.terra, 3, 7)); add(bakery, 32, -20); }
    if (data.productionTier >= 4) { add(house(1.5), 36, 22); for (let i = 0; i < 3; i++) { const stall = new THREE.Group(); stall.add(box(5, 0.5, 3, materials.wood)); stall.add(box(5, 0.25, 3, i % 2 ? materials.teal : materials.terra, 0, 3)); add(stall, -34 + i * 8, 32); } }
    if (data.productionTier >= 5) { const workshop = house(1.8); workshop.add(box(12, 1, 2, materials.metal, 0, 2, 8)); add(workshop, 6, 42); }
    if (data.productionTier >= 6) for (let i = 0; i < 3; i++) add(cylinder(3, 3, 14, materials.metal), -44 + i * 8, 42);
    if (data.productionTier >= 7) { const factory = house(2); for (const x of [-5, 0, 5]) factory.add(box(2, 1, 0.2, materials.glow, x, 4, 7.2)); add(factory, 42, -43); }
    if (data.highestCompletedOrder >= 0) for (let i = 0; i < 10; i++) add(cylinder(0.12, 0.15, 4, materials.darkWood), -45 + i * 10, 12);
    if (data.highestCompletedOrder >= 1) { add(house(), -45, -3); add(house(), 45, 2); }
    if (data.highestCompletedOrder >= 3) { add(house(0.9), -42, -44); add(house(), 17, -44); }
    if (data.highestCompletedOrder >= 6) {
      for (let i = 0; i < 8; i++) {
        const person = new THREE.Group(); person.add(cylinder(0.28, 0.4, 1.2, i % 2 ? materials.teal : materials.terra)); person.add(box(0.55, 0.55, 0.55, materials.cream, 0, 1));
        person.userData.phase = i; this.residents.push(person); add(person, -10 + i * 3, -17 - (i % 2) * 4);
      }
    }
    if (data.festivalSquareBuilt) {
      add(box(38, 0.18, 27, materials.cream), 0, -32);
      for (const x of [-10, 0, 10]) {
        add(box(4, 0.4, 17, materials.wood), x, -32);
        for (let z = -38; z <= -26; z += 4) { const loaf = box(0.7, 0.35, 1.1, materials.bread); add(loaf, x, z); loaf.position.y = 0.9; }
      }
      add(box(12, 1, 6, materials.teal), 0, -49);
      for (let i = 0; i < 18; i++) { const light = box(0.2, 0.2, 0.2, materials.glow); add(light, -17 + i * 2, -22); light.position.y = 4; }
    }
    data.foundSecrets.forEach((id, i) => { const index = SECRETS.findIndex(s => s.id === id); if (index >= 0) { const object = createSecretModel(index); object.scale.setScalar(0.5); add(object, -22 + (i % 3) * 4, 18); } });
    collapseStaticMeshes(this.dynamic, new Set([...this.rotors, ...this.residents]));
  }

  animate(time: number, active: boolean, reducedMotion: boolean): void {
    for (const rotor of this.rotors) rotor.rotation.z = time * (active && !reducedMotion ? 0.55 : 0.08);
    this.marker.rotation.z = time * 0.35;
    this.marker.position.y = 0.2 + Math.sin(time * 2) * (reducedMotion ? 0 : 0.08);
    this.residents.forEach((person, i) => {
      if (!reducedMotion) { person.position.x += Math.sin(time * 0.4 + i) * 0.002; person.rotation.y = Math.sin(time * 0.3 + i) * 0.5; }
    });
  }
}

export class DiscoveryRenderer {
  readonly group = new THREE.Group();
  readonly secrets = new Map<string, THREE.Group>();
  readonly landmarks = new Map<string, THREE.Group>();

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    SECRETS.forEach((secret, i) => {
      const object = createSecretModel(i);
      const x = (secret.cellX - 63.5) * 4;
      const z = (secret.cellZ - 63.5) * 4;
      object.position.set(x, 1.1, z);
      object.visible = false;
      this.secrets.set(secret.id, object); this.group.add(object);
    });
    LANDMARKS.forEach((landmark, i) => {
      const object = createLandmarkModel(i);
      object.position.set((landmark.cellX - 63.5) * 4, 0, (landmark.cellZ - 63.5) * 4);
      object.visible = false;
      this.landmarks.set(landmark.id, object); this.group.add(object);
    });
  }

  update(data: GameData, revealed: Set<string>, time: number, reducedMotion: boolean): void {
    for (const [id, object] of this.secrets) {
      object.visible = revealed.has(id) && !data.foundSecrets.includes(id);
      object.rotation.y = reducedMotion ? 0 : time * 0.45;
      object.position.y = 1.1 + (reducedMotion ? 0 : Math.sin(time * 2 + object.position.x) * 0.12);
    }
    for (const [id, object] of this.landmarks) {
      object.visible = data.activatedLandmarks.includes(id);
      const rotor = object.userData.rotor as THREE.Object3D | undefined;
      if (rotor) rotor.rotation.z = time * 0.2;
    }
  }
}
