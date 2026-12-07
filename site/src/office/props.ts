import * as THREE from 'three';
import { INK, WOOD } from '../theme.ts';

/**
 * The furniture of a room. Each function returns a group standing on y = 0 at the origin;
 * the scene places it. Shapes are kept to a few boxes and cylinders so the whole office is
 * light to draw.
 */

const wood = new THREE.MeshStandardMaterial({ color: WOOD, roughness: 0.8 });
const paper = new THREE.MeshStandardMaterial({ color: '#fdfbf6', roughness: 0.9 });
const dark = new THREE.MeshStandardMaterial({ color: '#3a3d47', roughness: 0.6 });

function box(width: number, height: number, depth: number, material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** A low desk with a laptop set to one side, so it does not hide the face of whoever stands behind it. */
export function desk(): THREE.Group {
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
  const screen = box(0.3, 0.2, 0.015, dark);
  screen.position.set(-0.26, 0.55, 0.13);
  screen.rotation.x = 0.25;
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.08, 12), paper);
  mug.position.set(0.3, 0.49, 0.08);
  mug.castShadow = true;
  group.add(base, screen, mug);
  return group;
}

/** A small round table, for the checker, with a stack of pages to go through. */
export function reviewTable(): THREE.Group {
  const group = new THREE.Group();
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 24), wood);
  top.position.y = 0.44;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 0.42, 12), wood);
  stem.position.y = 0.21;
  top.castShadow = stem.castShadow = true;
  group.add(top, stem);
  for (let i = 0; i < 3; i++) {
    const page = box(0.24, 0.012, 0.31, paper);
    page.position.set(0.02 * i, 0.475 + i * 0.013, 0);
    page.rotation.y = 0.2 * i;
    group.add(page);
  }
  return group;
}

/** A plant in a pot, for a corner. */
export function plant(): THREE.Group {
  const group = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.26, 14), paper);
  pot.position.y = 0.13;
  pot.castShadow = true;
  group.add(pot);
  const leaf = new THREE.MeshStandardMaterial({ color: '#7f9c7a', roughness: 0.9 });
  for (let i = 0; i < 5; i++) {
    const blade = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), leaf);
    const angle = (i / 5) * Math.PI * 2;
    blade.scale.set(0.55, 1.9, 0.3);
    blade.position.set(Math.cos(angle) * 0.07, 0.42, Math.sin(angle) * 0.07);
    blade.rotation.set(Math.sin(angle) * 0.45, -angle, Math.cos(angle) * 0.45);
    blade.castShadow = true;
    group.add(blade);
  }
  return group;
}

/**
 * A pinboard for the back wall. Cards appear on it as the team saves work, so a look at the
 * wall shows how much a team has done. Returns the board and a function that sets the count.
 */
export function pinboard(colour: string): { board: THREE.Group; setCards: (count: number) => void } {
  const board = new THREE.Group();
  const frame = box(1.5, 0.82, 0.04, new THREE.MeshStandardMaterial({ color: '#efe8da', roughness: 1 }));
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

/** A shelf of books and boxes, for a side wall. */
export function shelf(colour: string): THREE.Group {
  const group = new THREE.Group();
  const side = new THREE.MeshStandardMaterial({ color: '#f1ebdf', roughness: 1 });
  for (let level = 0; level < 3; level++) {
    const plank = box(0.3, 0.04, 1.3, side);
    plank.position.set(0, 0.3 + level * 0.42, 0);
    group.add(plank);
    for (let i = 0; i < 6; i++) {
      // Skips a slot here and there so the shelf does not look stamped out.
      if ((level * 7 + i * 3) % 5 === 0) continue;
      const tint = (level + i) % 3 === 0 ? colour : (level + i) % 3 === 1 ? INK : '#d9d2c3';
      const book = box(0.2, 0.22 + ((i * 5) % 3) * 0.04, 0.09, new THREE.MeshStandardMaterial({ color: tint, roughness: 0.9 }));
      book.position.set(0, 0.43 + level * 0.42 + ((i * 5) % 3) * 0.02, -0.5 + i * 0.2);
      group.add(book);
    }
  }
  return group;
}

/** A lamp hanging on a cord above the middle of a room. */
export function pendantLamp(): THREE.Group {
  const group = new THREE.Group();
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.26, 20, 1, true), new THREE.MeshStandardMaterial({ color: '#fffdf8', roughness: 0.7, side: THREE.DoubleSide, emissive: '#fff4d6', emissiveIntensity: 0.35 }));
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1.5, 6), new THREE.MeshBasicMaterial({ color: INK }));
  cord.position.y = 0.85;
  group.add(shade, cord);
  return group;
}
