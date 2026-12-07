import * as THREE from 'three';

/**
 * The office cat. It walks the front of the office from one end to the other, sits for a
 * while, and walks back. It has nothing to do with the work; it is there so the office is
 * never completely still.
 */
export class Cat {
  readonly group = new THREE.Group();
  private readonly tail = new THREE.Group();
  private readonly ends: [THREE.Vector3, THREE.Vector3];
  private heading: 0 | 1 = 1;
  private sitting = 2;

  constructor(from: THREE.Vector3, to: THREE.Vector3) {
    this.ends = [from, to];
    const fur = new THREE.MeshStandardMaterial({ color: '#8f8c88', roughness: 0.95 });
    const pale = new THREE.MeshStandardMaterial({ color: '#efece6', roughness: 0.95 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), fur);
    body.scale.set(0.85, 0.8, 1.7);
    body.position.y = 0.19;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), fur);
    head.position.set(0, 0.3, 0.2);
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), pale);
    muzzle.position.set(0, 0.275, 0.28);
    this.group.add(body, head, muzzle);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.07, 4), fur);
      ear.position.set(side * 0.055, 0.4, 0.19);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), new THREE.MeshBasicMaterial({ color: '#2a2422' }));
      eye.position.set(side * 0.04, 0.32, 0.285);
      this.group.add(ear, eye);
      for (const end of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.14, 8), end > 0 ? pale : fur);
        leg.position.set(side * 0.06, 0.07, end * 0.13);
        this.group.add(leg);
      }
    }

    // The tail pivots where it joins the body, so rotating the pivot wags it.
    const tailEnd = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.24, 4, 8), fur);
    tailEnd.position.y = 0.14;
    this.tail.add(tailEnd);
    this.tail.position.set(0, 0.24, -0.2);
    this.tail.rotation.x = -0.5;
    this.group.add(this.tail);

    for (const mesh of this.group.children) mesh.castShadow = true;
    this.group.position.copy(from);
  }

  update(dt: number, time: number, still: boolean): void {
    if (still) return;
    this.tail.rotation.z = Math.sin(time * (this.sitting > 0 ? 2 : 5)) * 0.35;

    if (this.sitting > 0) {
      this.sitting -= dt;
      return;
    }
    const target = this.ends[this.heading];
    const step = target.clone().sub(this.group.position);
    const distance = step.length();
    if (distance < 0.05) {
      this.heading = this.heading === 0 ? 1 : 0;
      this.sitting = 5 + Math.random() * 8;
      return;
    }
    this.group.position.addScaledVector(step.normalize(), Math.min(distance, dt * 0.7));
    this.group.rotation.y = Math.atan2(step.x, step.z);
    this.group.position.y = target.y + Math.abs(Math.sin(time * 10)) * 0.015;
  }
}
