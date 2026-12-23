import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { DiscoveryRenderer, Settlement, createToolModel, createVehicle, voxelRing } from './world/Settlement';
import { FieldRenderer, createVoxelWheatGeometry, wheatCellPosition, wheatVisualRatio } from './world/FieldRenderer';
import { FieldGrid } from './world/FieldGrid';
import { createNewData } from './state';
import type { HarvestShape } from './types';

describe('procedural model assembly', () => {
  it('builds every vehicle and hand tool with merged geometry', () => {
    for (let id = 5; id <= 7; id++) {
      const vehicle = createVehicle(id);
      expect(vehicle.children.length).toBeGreaterThan(0);
      vehicle.traverse(object => { if (object instanceof THREE.Mesh) expect(object.geometry.attributes.position.count).toBeGreaterThan(0); });
    }
    for (let id = 0; id <= 4; id++) expect(createToolModel(id).children.length).toBeGreaterThan(0);
  });

  it('builds square markers from four voxel segments', () => {
    const ring = voxelRing(1, 0.1, new THREE.MeshBasicMaterial());
    expect(ring.children).toHaveLength(4);
    ring.traverse(object => { if (object instanceof THREE.Mesh) expect(object.geometry.type).toBe('BoxGeometry'); });
  });

  it('rebuilds every settlement tier and the festival without errors', () => {
    const settlement = new Settlement(new THREE.Scene());
    const data = createNewData();
    for (let tier = 0; tier <= 7; tier++) {
      data.productionTier = tier;
      data.highestCompletedOrder = Math.min(7, tier);
      settlement.update(data);
      expect(settlement.dynamic.children.length).toBeGreaterThan(0);
    }
    data.festivalSquareBuilt = true;
    data.foundSecrets = ['spoon', 'button'];
    expect(() => settlement.update(data)).not.toThrow();
  });

  it('creates all discovery and landmark models', () => {
    const discoveries = new DiscoveryRenderer(new THREE.Scene());
    expect(discoveries.secrets.size).toBe(12);
    expect(discoveries.landmarks.size).toBe(4);
  });

  it('assembles colored voxel wheat with a lighter distant model', () => {
    const detailed = createVoxelWheatGeometry();
    const distant = createVoxelWheatGeometry(false);
    const singleDetailed = createVoxelWheatGeometry(true, true);
    const singleDistant = createVoxelWheatGeometry(false, true);
    detailed.computeBoundingBox();
    expect(detailed.attributes.color.count).toBe(detailed.attributes.position.count);
    expect(distant.attributes.color.count).toBe(distant.attributes.position.count);
    expect(detailed.index!.count).toBe(singleDetailed.index!.count * 4);
    expect(distant.index!.count).toBe(singleDistant.index!.count * 2);
    expect(detailed.boundingBox!.max.y).toBeGreaterThan(2.5);
    expect(detailed.boundingBox!.min.y).toBeCloseTo(0, 6);
    detailed.dispose();
    distant.dispose();
    singleDetailed.dispose();
    singleDistant.dispose();
  });

  it('thins the cluster and pulls a picked ear toward the hand', () => {
    const grid = new FieldGrid();
    const renderer = new FieldRenderer(grid, new THREE.Scene());
    const shape: HarvestShape = { kind: 'point', x: 0, z: 63, yaw: Math.PI, radius: 2.2, angle: 0, width: 0, length: 0 };
    const first = grid.harvest(shape, 1, 25);
    const index = first.changedCells[0];
    const staticPosition = wheatCellPosition(index, grid.remaining[index]);
    const firstRatio = wheatVisualRatio(grid.remaining[index]);
    expect(first.amount).toBe(1);
    expect(staticPosition).toEqual(wheatCellPosition(index, grid.remaining[index] + 1));
    expect(firstRatio).toBeLessThan(1);

    const handTarget = new THREE.Vector3(0.4, 1.3, 62);
    renderer.animateHandHarvest(index, first.amount, 10, handTarget);
    const picked = renderer.group.getObjectByName('Hand-harvested ear') as THREE.Mesh;
    const initialDistance = picked.position.distanceTo(handTarget);
    expect(picked.visible).toBe(true);
    renderer.update(new THREE.Vector3(0, 1.7, 63), 10.18, false);
    expect(picked.scale.x).toBeGreaterThan(0);
    expect(picked.scale.x).toBeLessThan(1);
    expect(picked.position.distanceTo(handTarget)).toBeLessThan(initialDistance);
    renderer.update(new THREE.Vector3(0, 1.7, 63), 10.4, false);
    expect(picked.visible).toBe(false);

    renderer.setHarvestTarget(index);
    expect(renderer.group.getObjectByName('Hand harvest target')!.visible).toBe(true);
    renderer.setHarvestTarget(-1);
    expect(renderer.group.getObjectByName('Hand harvest target')!.visible).toBe(false);

    const second = grid.harvest(shape, 1, 24);
    expect(second.changedCells[0]).toBe(index);
    expect(wheatCellPosition(index, grid.remaining[index])).toEqual(staticPosition);
    expect(wheatVisualRatio(grid.remaining[index])).toBeLessThan(firstRatio);
    expect(renderer.group.children.filter(object => object.name === 'Hand-harvested ear')).toHaveLength(1);
    renderer.dispose();
  });
});
