import * as THREE from 'three';

export class Effects {
  readonly points: THREE.Points;
  private positions = new Float32Array(1200 * 3);
  private velocities = new Float32Array(1200 * 3);
  private life = new Float32Array(1200);
  private cursor = 0;
  private seed = 1536;
  private bread: THREE.Mesh[] = [];
  private breadLife = new Float32Array(24);
  private breadCursor = 0;
  activeParticles = 0;

  constructor(scene: THREE.Scene) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.points = new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0xf4bd42, size: 0.18, transparent: true, opacity: 0.85, depthWrite: false }));
    this.points.frustumCulled = false;
    scene.add(this.points);
    const breadGeometry = new THREE.CapsuleGeometry(0.28, 0.6, 3, 6);
    const breadMaterial = new THREE.MeshStandardMaterial({ color: 0xe0a34d, roughness: 0.9 });
    for (let i = 0; i < 24; i++) {
      const loaf = new THREE.Mesh(breadGeometry, breadMaterial);
      loaf.rotation.z = Math.PI / 2; loaf.visible = false; scene.add(loaf); this.bread.push(loaf);
    }
  }

  private random(): number { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }

  harvest(x: number, y: number, z: number, amount: number): void {
    const count = Math.min(18, Math.max(2, Math.ceil(Math.log10(amount + 1) * 2)));
    for (let n = 0; n < count; n++) {
      const i = this.cursor++ % 1200;
      this.positions[i * 3] = x + (this.random() - 0.5) * 2;
      this.positions[i * 3 + 1] = y + this.random();
      this.positions[i * 3 + 2] = z + (this.random() - 0.5) * 2;
      this.velocities[i * 3] = (this.random() - 0.5) * 1.8;
      this.velocities[i * 3 + 1] = 1.2 + this.random() * 1.8;
      this.velocities[i * 3 + 2] = (this.random() - 0.5) * 1.8;
      this.life[i] = 0.55 + this.random() * 0.35;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }

  loaves(x: number, y: number, z: number): void {
    const i = this.breadCursor++ % this.bread.length;
    this.bread[i].position.set(x + (this.random() - 0.5) * 3, y, z + (this.random() - 0.5) * 2);
    this.bread[i].visible = true; this.breadLife[i] = 1.5;
  }

  update(dt: number, reducedMotion: boolean): void {
    this.activeParticles = 0;
    for (let i = 0; i < 1200; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.positions[i * 3 + 1] = -100; continue; }
      this.activeParticles++;
      this.velocities[i * 3 + 1] -= dt * 5;
      this.positions[i * 3] += this.velocities[i * 3] * dt * (reducedMotion ? 0.3 : 1);
      this.positions[i * 3 + 1] += this.velocities[i * 3 + 1] * dt * (reducedMotion ? 0.3 : 1);
      this.positions[i * 3 + 2] += this.velocities[i * 3 + 2] * dt * (reducedMotion ? 0.3 : 1);
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    for (let i = 0; i < this.bread.length; i++) {
      if (this.breadLife[i] <= 0) continue;
      this.breadLife[i] -= dt;
      this.bread[i].position.y += dt * 0.6;
      this.bread[i].rotation.y += dt;
      this.bread[i].visible = this.breadLife[i] > 0;
    }
  }
}
