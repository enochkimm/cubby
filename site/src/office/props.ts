import * as THREE from 'three';
import { INK, WOOD } from '../theme.ts';

/**
 * The furniture every room has. Each function returns a group standing on y = 0 at the
 * origin; the room builder places it. Shapes are kept to a few boxes and cylinders so the
 * whole office is light to draw.
 */

export const wood = new THREE.MeshStandardMaterial({ color: WOOD, roughness: 0.8 });
export const paper = new THREE.MeshStandardMaterial({ color: '#fdfbf6', roughness: 0.9 });
export const dark = new THREE.MeshStandardMaterial({ color: '#3a3d47', roughness: 0.6 });

export function box(width: number, height: number, depth: number, material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

export function cylinder(top: number, bottom: number, height: number, material: THREE.Material, segments = 16): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, height, segments), material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/**
 * A low desk with a laptop set to one side, so it does not hide the face of whoever stands
 * behind it, and a small lamp. The lamp's shade is returned separately: it lights up while
 * the desk's owner is working, which shows from any angle.
 */
export function desk(): { group: THREE.Group; light: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  const top = box(1.05, 0.06, 0.58, wood);
  top.position.y = 0.42;
  group.add(top);
  for (const side of [-1, 1]) {
    const leg = box(0.06, 0.4, 0.5, wood);
    leg.position.set(side * 0.46, 0.2, 0);
    group.add(leg);
  }

  const base = box(0.3, 0.02, 0.2, dark);
  base.position.set(-0.26, 0.46, 0.02);
  const lid = box(0.3, 0.2, 0.015, dark);
  lid.position.set(-0.26, 0.55, 0.13);
  lid.rotation.x = 0.25;
  const mug = cylinder(0.045, 0.04, 0.08, paper, 12);
  mug.position.set(0.12, 0.49, 0.1);

  const light = new THREE.MeshStandardMaterial({ color: '#fffdf8', emissive: '#ffd98a', emissiveIntensity: 0, roughness: 0.7, side: THREE.DoubleSide });
  const stand = cylinder(0.012, 0.012, 0.24, dark, 6);
  stand.position.set(0.38, 0.57, 0.14);
  const foot = cylinder(0.06, 0.07, 0.02, dark, 12);
  foot.position.set(0.38, 0.46, 0.14);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.12, 14, 1, true), light);
  shade.position.set(0.38, 0.72, 0.14);
  group.add(base, lid, mug, stand, foot, shade);
  return { group, light };
}

/** A small round table, for the checker, with a stack of pages to go through. */
export function reviewTable(): THREE.Group {
  const group = new THREE.Group();
  const top = cylinder(0.36, 0.36, 0.05, wood, 24);
  top.position.y = 0.44;
  const stem = cylinder(0.05, 0.12, 0.42, wood, 12);
  stem.position.y = 0.21;
  group.add(top, stem);
  for (let i = 0; i < 3; i++) {
    const page = box(0.24, 0.012, 0.31, paper);
    page.position.set(0.02 * i, 0.475 + i * 0.013, 0);
    page.rotation.y = 0.2 * i;
    group.add(page);
  }
  return group;
}

/** A plant in a pot. `tall` gives a floor plant with long leaves; otherwise a small bushy one. */
export function plant(tall = false): THREE.Group {
  const group = new THREE.Group();
  const pot = cylinder(0.17, 0.13, 0.26, paper, 14);
  pot.position.y = 0.13;
  group.add(pot);
  const leaf = new THREE.MeshStandardMaterial({ color: tall ? '#6f9273' : '#86a47f', roughness: 0.9 });
  const count = tall ? 7 : 5;
  for (let i = 0; i < count; i++) {
    const blade = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), leaf);
    const angle = (i / count) * Math.PI * 2;
    blade.scale.set(0.55, tall ? 3.4 : 1.9, 0.3);
    blade.position.set(Math.cos(angle) * 0.07, tall ? 0.58 : 0.42, Math.sin(angle) * 0.07);
    blade.rotation.set(Math.sin(angle) * 0.45, -angle, Math.cos(angle) * 0.45);
    blade.castShadow = true;
    group.add(blade);
  }
  // The leaves sway a little; the scene looks this group up by name.
  group.name = 'sways';
  return group;
}

/**
 * A pinboard for the back wall. Cards appear on it as the team saves work, so a look at the
 * wall shows how much a team has done. Returns the board and a function that sets the count.
 */
export function pinboard(colour: string): { board: THREE.Group; setCards: (count: number) => void } {
  const board = new THREE.Group();
  const frame = box(1.5, 0.82, 0.04, new THREE.MeshStandardMaterial({ color: '#f6f1e6', roughness: 1 }));
  board.add(frame);

  const cards: THREE.Mesh[] = [];
  const tints = [colour, '#fdfbf6', new THREE.Color(colour).offsetHSL(0, -0.1, 0.2).getStyle()];
  for (let i = 0; i < 6; i++) {
    const card = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.012), new THREE.MeshStandardMaterial({ color: tints[i % tints.length] ?? colour, roughness: 0.9 }));
    card.position.set(-0.45 + (i % 3) * 0.45, 0.17 - Math.floor(i / 3) * 0.33, 0.03);
    card.rotation.z = ((i * 37) % 7) * 0.012 - 0.04;
    card.visible = false;
    cards.push(card);
    board.add(card);
  }
  return { board, setCards: (count) => cards.forEach((card, i) => (card.visible = i < count)) };
}

/**
 * A lamp hanging on a cord. The group's origin is the top of the cord, so rotating the group
 * swings the lamp. The shade's material is returned so the room can brighten it.
 */
export function pendantLamp(drop = 1.5): { lamp: THREE.Group; shade: THREE.MeshStandardMaterial } {
  const lamp = new THREE.Group();
  const shade = new THREE.MeshStandardMaterial({ color: '#fffdf8', roughness: 0.7, side: THREE.DoubleSide, emissive: '#ffe9b8', emissiveIntensity: 0.3 });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.26, 20, 1, true), shade);
  cone.position.y = -drop;
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, drop, 6), new THREE.MeshBasicMaterial({ color: INK }));
  cord.position.y = -drop / 2;
  lamp.add(cone, cord);
  return { lamp, shade };
}
