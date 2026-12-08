import * as THREE from 'three';

interface Flake {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  spin: THREE.Vector3;
  life: number;
}

interface Flight {
  card: THREE.Mesh;
  from: THREE.Vector3;
  to: THREE.Vector3;
  /** How high the page rises at the middle of its flight. */
  rise: number;
  seconds: number;
  age: number;
}

const FLAKE = new THREE.PlaneGeometry(0.09, 0.05);
const PAGE = new THREE.BoxGeometry(0.42, 0.015, 0.56);

/**
 * Short-lived things in the air: confetti when a team saves its work, and the page that
 * hops onto a desk when a hand-off is delivered. Each removes itself when it is done.
 */
export class Effects {
  private readonly scene: THREE.Scene;
  private readonly flakes: Flake[] = [];
  private readonly flights: Flight[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  confetti(at: THREE.Vector3, colour: string): void {
    const tints = [colour, '#fdfbf6', '#e9c46a', new THREE.Color(colour).offsetHSL(0, 0, 0.2).getStyle()];
    for (let i = 0; i < 36; i++) {
      const mesh = new THREE.Mesh(FLAKE, new THREE.MeshBasicMaterial({ color: tints[i % tints.length] ?? colour, side: THREE.DoubleSide }));
      mesh.position.copy(at);
      const angle = Math.random() * Math.PI * 2;
      const outward = 0.6 + Math.random() * 1.6;
      this.flakes.push({
        mesh,
        velocity: new THREE.Vector3(Math.cos(angle) * outward, 3 + Math.random() * 2, Math.sin(angle) * outward),
        spin: new THREE.Vector3(Math.random() * 10, Math.random() * 10, Math.random() * 10),
        life: 1.5 + Math.random() * 0.5,
      });
      this.scene.add(mesh);
    }
  }

  /** Sends a page through the air from one place to another, arcing `rise` high, in `seconds`. */
  page(from: THREE.Vector3, to: THREE.Vector3, rise: number, seconds = 0.8): void {
    const card = new THREE.Mesh(PAGE, new THREE.MeshStandardMaterial({ color: '#fdfbf6', roughness: 0.9 }));
    card.castShadow = true;
    this.scene.add(card);
    card.position.copy(from);
    this.flights.push({ card, from, to, rise, seconds, age: 0 });
  }

  update(dt: number): void {
    for (const flake of [...this.flakes]) {
      flake.life -= dt;
      flake.velocity.y -= 7 * dt;
      // Air drag, so the pieces flutter down rather than fall like stones.
      flake.velocity.multiplyScalar(1 - 1.4 * dt);
      flake.mesh.position.addScaledVector(flake.velocity, dt);
      flake.mesh.rotation.x += flake.spin.x * dt;
      flake.mesh.rotation.y += flake.spin.y * dt;
      flake.mesh.rotation.z += flake.spin.z * dt;
      if (flake.life <= 0 || flake.mesh.position.y < 0.05) {
        this.scene.remove(flake.mesh);
        (flake.mesh.material as THREE.Material).dispose();
        this.flakes.splice(this.flakes.indexOf(flake), 1);
      }
    }

    for (const flight of [...this.flights]) {
      flight.age += dt / flight.seconds;
      const t = Math.min(flight.age, 1);
      const eased = t * t * (3 - 2 * t);
      flight.card.position.lerpVectors(flight.from, flight.to, eased);
      flight.card.position.y += Math.sin(Math.PI * eased) * flight.rise;
      flight.card.rotation.set(Math.sin(t * 6) * 0.3, t * Math.PI * 2, 0);
      if (t >= 1) {
        this.scene.remove(flight.card);
        this.flights.splice(this.flights.indexOf(flight), 1);
      }
    }
  }
}
