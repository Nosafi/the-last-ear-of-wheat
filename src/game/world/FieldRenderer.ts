import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { QUALITY, WORLD } from '../config';
import type { QualitySetting } from '../types';
import { cellCenter, type FieldGrid } from './FieldGrid';

interface Chunk {
  root: THREE.Group;
  wheat: THREE.InstancedMesh;
  distantWheat: THREE.InstancedMesh;
  surface: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  center: THREE.Vector3;
  index: number;
  activeCount: number;
}

export function createVoxelWheatGeometry(detailed = true): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const add = (width: number, height: number, depth: number, x: number, y: number, z: number, color: number, rotationZ = 0): void => {
    const geometry = new THREE.BoxGeometry(width, height, depth);
    if (rotationZ) geometry.rotateZ(rotationZ);
    geometry.translate(x, y, z);
    const tint = new THREE.Color(color);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < geometry.attributes.position.count; i++) tint.toArray(colors, i * 3);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(geometry);
  };

  add(0.12, 1.55, 0.12, 0, 0.775, 0, 0xa7a647);
  if (detailed) {
    add(0.48, 0.1, 0.14, -0.2, 0.62, 0, 0x92973b, 0.38);
    add(0.44, 0.1, 0.14, 0.18, 1.02, 0, 0xa4a33d, -0.4);
    add(0.1, 0.94, 0.1, 0, 1.91, 0, 0xd6a630);
    for (let tier = 0; tier < 4; tier++) for (const side of [-1, 1]) {
      add(0.25, 0.22, 0.24, side * 0.16, 1.52 + tier * 0.22, tier % 2 ? 0.035 : -0.035,
        (tier + (side > 0 ? 1 : 0)) % 2 ? 0xf0bd45 : 0xdfa532, side * -0.2);
    }
    add(0.22, 0.26, 0.22, 0, 2.37, 0, 0xf2c44f);
    for (const side of [-1, 0, 1]) add(0.045, 0.44, 0.045, side * 0.17, 2.62, 0, 0xf5d576, side * -0.2);
  } else {
    add(0.32, 0.82, 0.26, 0, 1.86, 0, 0xdca733);
    add(0.25, 0.64, 0.28, -0.18, 1.86, 0, 0xeab83f, 0.12);
    add(0.25, 0.64, 0.28, 0.18, 1.86, 0, 0xf0c04b, -0.12);
    add(0.2, 0.26, 0.2, 0, 2.37, 0, 0xf3cb5c);
  }
  const geometry = mergeGeometries(parts, false);
  parts.forEach(part => part.dispose());
  if (!geometry) throw new Error('Failed to assemble voxel wheat');
  geometry.computeBoundingSphere();
  return geometry;
}

export function wheatCellPosition(index: number, remaining: number): { x: number; z: number } {
  const gx = index % WORLD.gridSize;
  const gz = Math.floor(index / WORLD.gridSize);
  const center = cellCenter(gx, gz);
  const harvested = WORLD.earsPerCell - remaining;
  if (harvested <= 0) return center;
  const angle = harvested * 2.399963229728653 + (gx * 31 + gz * 47) * 0.17;
  const radius = 0.7 + ((harvested * 17 + gx * 13 + gz * 7) % 80) / 100;
  return { x: center.x + Math.cos(angle) * radius, z: center.z + Math.sin(angle) * radius };
}

export class FieldRenderer {
  readonly group = new THREE.Group();
  private chunks: Chunk[] = [];
  private matrix = new THREE.Matrix4();
  private position = new THREE.Vector3();
  private scale = new THREE.Vector3();
  private quaternion = new THREE.Quaternion();
  private upAxis = new THREE.Vector3(0, 1, 0);
  private wheatMaterial: THREE.MeshStandardMaterial;
  private pickedEar: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private pickedEarScale = new THREE.Vector3();
  private pickedEarStarted = -1;
  private timeUniform = { value: 0 };
  activeInstances = 0;
  lastDirtyCount = 0;
  private quality: Exclude<QualitySetting, 'Auto'> = 'High';

  constructor(private grid: FieldGrid, scene: THREE.Scene) {
    this.group.name = 'Wheat field — 16,384 exact cells';
    scene.add(this.group);
    const geometry = createVoxelWheatGeometry();
    const distantGeometry = createVoxelWheatGeometry(false);
    this.wheatMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x5a3408, emissiveIntensity: 0.25, roughness: 0.92, metalness: 0, vertexColors: true, flatShading: true });
    this.wheatMaterial.onBeforeCompile = shader => {
      shader.uniforms.uTime = this.timeUniform;
      shader.vertexShader = `uniform float uTime;\n${shader.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed.x += sin(uTime * 1.4 + position.y * 1.7) * 0.045 * position.y;`);
    };
    this.wheatMaterial.customProgramCacheKey = () => 'wheat-sway-v1';
    this.pickedEar = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
      color: 0xffffff, emissive: 0x5a3408, emissiveIntensity: 0.25, roughness: 0.92, vertexColors: true, flatShading: true, transparent: true,
    }));
    this.pickedEar.name = 'Hand-harvested ear';
    this.pickedEar.visible = false;
    this.group.add(this.pickedEar);
    for (let cz = 0; cz < WORLD.chunksPerSide; cz++) for (let cx = 0; cx < WORLD.chunksPerSide; cx++) {
      const index = cx + cz * WORLD.chunksPerSide;
      const root = new THREE.Group();
      const centerX = (cx - 3.5) * 64;
      const centerZ = (cz - 3.5) * 64;
      root.position.set(centerX, 0, centerZ);
      const surfaceMaterial = new THREE.MeshStandardMaterial({ color: 0xb78327, roughness: 1 });
      const surface = new THREE.Mesh(new THREE.PlaneGeometry(64, 64), surfaceMaterial);
      surface.rotation.x = -Math.PI / 2;
      surface.position.y = 0.012;
      surface.receiveShadow = true;
      root.add(surface);
      const wheat = new THREE.InstancedMesh(geometry, this.wheatMaterial, WORLD.chunkCells * WORLD.chunkCells);
      wheat.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      wheat.frustumCulled = true;
      root.add(wheat);
      const distantWheat = new THREE.InstancedMesh(distantGeometry, this.wheatMaterial, WORLD.chunkCells * WORLD.chunkCells);
      distantWheat.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      distantWheat.frustumCulled = true;
      root.add(distantWheat);
      const color = new THREE.Color();
      for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
        const gx = cx * 16 + lx;
        const gz = cz * 16 + lz;
        const variation = ((gx * 73 + gz * 151) % 17) / 17;
        const shade = 0.82 + variation * 0.18;
        color.setRGB(shade, shade, shade);
        wheat.setColorAt(lx + lz * 16, color);
        distantWheat.setColorAt(lx + lz * 16, color);
      }
      wheat.instanceColor!.needsUpdate = true;
      distantWheat.instanceColor!.needsUpdate = true;
      this.chunks.push({ root, wheat, distantWheat, surface, center: new THREE.Vector3(centerX, 0, centerZ), index, activeCount: 0 });
      this.group.add(root);
    }
    this.updateAll();
  }

  private updateChunk(chunk: Chunk): void {
    const cx = chunk.index % 8;
    const cz = Math.floor(chunk.index / 8);
    let totalRatio = 0;
    let wheatCells = 0;
    let activeCount = 0;
    for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
      const gx = cx * 16 + lx;
      const gz = cz * 16 + lz;
      const index = gx + gz * WORLD.gridSize;
      const ratioRaw = this.grid.remaining[index] / WORLD.earsPerCell;
      const ratio = Math.round(ratioRaw * 256) / 256;
      const world = wheatCellPosition(index, this.grid.remaining[index]);
      if (ratio > 0) {
        this.position.set(world.x - chunk.root.position.x, 0, world.z - chunk.root.position.z);
        const width = 0.32 + Math.sqrt(ratio) * 0.68;
        this.scale.set(width, 0.25 + ratio * 0.75, width);
        this.quaternion.setFromAxisAngle(this.upAxis, ((gx * 31 + gz * 47) % 12) * Math.PI / 6);
        this.matrix.compose(this.position, this.quaternion, this.scale);
        chunk.wheat.setMatrixAt(activeCount, this.matrix);
        chunk.distantWheat.setMatrixAt(activeCount++, this.matrix);
      }
      if (!((gx >= WORLD.campMin && gx <= WORLD.campMax) && (gz >= WORLD.campMin && gz <= WORLD.campMax))) {
        totalRatio += ratioRaw;
        wheatCells++;
      }
    }
    chunk.activeCount = activeCount;
    chunk.wheat.count = activeCount;
    chunk.distantWheat.count = activeCount;
    chunk.wheat.visible = activeCount > 0;
    chunk.distantWheat.visible = activeCount > 0;
    chunk.wheat.instanceMatrix.needsUpdate = true;
    chunk.distantWheat.instanceMatrix.needsUpdate = true;
    chunk.wheat.computeBoundingSphere();
    chunk.distantWheat.computeBoundingSphere();
    const average = wheatCells ? totalRatio / wheatCells : 0;
    chunk.surface.material.color.set(0x8d6038).lerp(new THREE.Color(0xc4922e), average * 0.82);
  }

  animateHandHarvest(index: number, amount: number, time: number): void {
    if (index < 0 || index >= WORLD.cells || amount <= 0) return;
    const previousRemaining = this.grid.remaining[index] + amount;
    const world = wheatCellPosition(index, previousRemaining);
    const ratio = Math.round(previousRemaining / WORLD.earsPerCell * 256) / 256;
    const width = 0.32 + Math.sqrt(ratio) * 0.68;
    this.pickedEar.position.set(world.x, 0, world.z);
    this.pickedEar.rotation.y = ((index % WORLD.gridSize * 31 + Math.floor(index / WORLD.gridSize) * 47) % 12) * Math.PI / 6;
    this.pickedEarScale.set(width, 0.25 + ratio * 0.75, width);
    this.pickedEar.scale.copy(this.pickedEarScale);
    this.pickedEar.material.opacity = 1;
    this.pickedEar.visible = true;
    this.pickedEarStarted = time;
  }

  updateAll(): void {
    for (const chunk of this.chunks) this.updateChunk(chunk);
    this.grid.dirtyChunks.clear();
  }

  update(cameraPosition: THREE.Vector3, time: number, reducedMotion: boolean): void {
    this.timeUniform.value = reducedMotion ? 0 : time;
    const pickedAge = time - this.pickedEarStarted;
    if (this.pickedEarStarted < 0 || pickedAge >= 0.28 || reducedMotion) this.pickedEar.visible = false;
    else {
      const scale = Math.max(0, 1 - pickedAge / 0.28);
      this.pickedEar.scale.copy(this.pickedEarScale).multiplyScalar(scale);
      this.pickedEar.material.opacity = scale;
      this.pickedEar.visible = true;
    }
    this.lastDirtyCount = this.grid.dirtyChunks.size;
    let updates = 0;
    for (const index of Array.from(this.grid.dirtyChunks)) {
      if (updates++ >= 8) break;
      this.updateChunk(this.chunks[index]);
      this.grid.dirtyChunks.delete(index);
    }
    const quality = QUALITY[this.quality];
    this.activeInstances = 0;
    for (const chunk of this.chunks) {
      const distance = chunk.center.distanceTo(cameraPosition);
      const visible = distance < quality.viewDistance + 50;
      const detailed = distance < quality.wheatDetailDistance;
      const medium = !detailed && distance < quality.wheatMediumDistance;
      chunk.root.visible = visible;
      chunk.wheat.visible = visible && detailed && chunk.activeCount > 0;
      chunk.distantWheat.visible = visible && medium && chunk.activeCount > 0;
      if (visible && (detailed || medium)) this.activeInstances += chunk.activeCount;
    }
  }

  setQuality(setting: QualitySetting, effective: Exclude<QualitySetting, 'Auto'>): void {
    this.quality = setting === 'Auto' ? effective : setting;
  }

  dispose(): void {
    this.group.traverse(object => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        if (Array.isArray(object.material)) object.material.forEach(m => m.dispose());
      }
    });
    this.wheatMaterial.dispose();
    this.pickedEar.material.dispose();
    this.group.removeFromParent();
  }
}
