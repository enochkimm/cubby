import * as THREE from 'three';
import type { TeamKind } from '../../../src/company/types.ts';
import { INK } from '../theme.ts';
import { boardOnLegs, card, cream, tinted } from './decor.ts';
import { box, cylinder, dark, paper, wood } from './props.ts';

/**
 * Furniture that belongs to one kind of team, so a room shows what its team does: the front
 * desk sorts things into pigeonholes, research has a globe and books, strategy charts its
 * plans, design paints, writing reads, development has screens and a rack, operations tracks.
 *
 * Every builder returns a group standing on y = 0 at the origin, facing +z.
 */

const PAINTS = ['#c97b5a', '#d2a64a', '#4f6d8f', '#6f9a8d', '#8a6f9a'];
const flat = (colour: string) => new THREE.MeshBasicMaterial({ color: colour });

/** A rack of open compartments with letters in some of them. */
export function pigeonholes(colour: string): THREE.Group {
  const group = new THREE.Group();
  const columns = 4;
  const rows = 4;
  const cell = 0.25;
  const width = columns * cell;
  const base = 0.24;

  const plinth = box(width, base, 0.3, cream);
  plinth.position.y = base / 2;
  const back = box(width, rows * cell, 0.03, cream);
  back.position.set(0, base + (rows * cell) / 2, -0.135);
  group.add(plinth, back);

  for (let i = 0; i <= rows; i++) {
    const shelf = box(width + 0.03, 0.025, 0.3, wood);
    shelf.position.y = base + i * cell;
    group.add(shelf);
  }
  for (let i = 0; i <= columns; i++) {
    const divider = box(0.025, rows * cell, 0.3, wood);
    divider.position.set(-width / 2 + i * cell, base + (rows * cell) / 2, 0);
    group.add(divider);
  }
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      // Most compartments hold something; a few are empty.
      const fill = (row * 5 + column * 3) % 4;
      if (fill === 0) continue;
      const letters = box(0.17, 0.02 * fill, 0.22, fill === 2 ? tinted(colour, 0.15) : paper);
      letters.position.set(-width / 2 + (column + 0.5) * cell, base + row * cell + 0.015 + 0.01 * fill, 0.02);
      letters.rotation.y = ((row + column) % 3) * 0.08 - 0.08;
      group.add(letters);
    }
  }
  return group;
}

/**
 * The front desk itself: a counter with a bell and a tray of papers. Like a desk, it has a
 * lamp whose shade is returned, so it can light up while its owner is working.
 */
export function receptionCounter(colour: string): { group: THREE.Group; light: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  const body = box(1.5, 0.42, 0.5, cream);
  body.position.y = 0.21;
  const band = box(1.5, 0.1, 0.51, tinted(colour));
  band.position.y = 0.3;
  const top = box(1.62, 0.05, 0.6, wood);
  top.position.y = 0.445;
  group.add(body, band, top);

  const brass = new THREE.MeshStandardMaterial({ color: '#d8b25a', roughness: 0.35, metalness: 0.5 });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), brass);
  dome.position.set(0.1, 0.475, 0.12);
  const button = cylinder(0.012, 0.012, 0.03, dark, 8);
  button.position.set(0.1, 0.555, 0.12);
  const tray = box(0.34, 0.04, 0.26, dark);
  tray.position.set(-0.45, 0.49, 0.05);
  const sheets = box(0.3, 0.03, 0.22, paper);
  sheets.position.set(-0.45, 0.52, 0.05);
  group.add(dome, button, tray, sheets);

  const light = new THREE.MeshStandardMaterial({ color: '#fffdf8', emissive: '#ffd98a', emissiveIntensity: 0, roughness: 0.7, side: THREE.DoubleSide });
  const stand = cylinder(0.012, 0.012, 0.24, dark, 6);
  stand.position.set(0.58, 0.59, 0.14);
  const foot = cylinder(0.06, 0.07, 0.02, dark, 12);
  foot.position.set(0.58, 0.48, 0.14);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.12, 14, 1, true), light);
  shade.position.set(0.58, 0.74, 0.14);
  group.add(stand, foot, shade);
  return { group, light };
}

/** A globe on a floor stand. */
export function globe(): THREE.Group {
  const group = new THREE.Group();
  const foot = cylinder(0.2, 0.24, 0.05, wood, 18);
  foot.position.y = 0.025;
  const pole = cylinder(0.025, 0.035, 0.62, wood, 8);
  pole.position.y = 0.36;
  group.add(foot, pole);

  // The ball and its ring lean together, like a globe on its axis.
  const tilted = new THREE.Group();
  tilted.position.y = 0.92;
  tilted.rotation.z = 0.4;
  const sea = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 18), new THREE.MeshStandardMaterial({ color: '#9fc3d4', roughness: 0.6 }));
  sea.castShadow = true;
  tilted.add(sea);
  const land = new THREE.MeshStandardMaterial({ color: '#8fae84', roughness: 0.9 });
  const patches: [number, number, number][] = [[0.3, 0.5, 1.2], [1.9, -0.2, 1.5], [3.4, 0.4, 0.9], [4.6, -0.5, 1.1], [5.5, 0.9, 0.7]];
  for (const [around, up, size] of patches) {
    const patch = new THREE.Mesh(new THREE.SphereGeometry(0.09 * size, 10, 8), land);
    patch.position.setFromSphericalCoords(0.2, Math.PI / 2 - up, around);
    patch.scale.setScalar(0.75);
    tilted.add(patch);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.012, 6, 32, Math.PI), new THREE.MeshStandardMaterial({ color: '#d8b25a', roughness: 0.4, metalness: 0.4 }));
  ring.rotation.z = -Math.PI / 2;
  tilted.add(ring);
  group.add(tilted);
  return group;
}

/** A board on legs with a rising bar chart and an arrow over it. */
export function chartBoard(colour: string): THREE.Group {
  const group = boardOnLegs();
  const axis = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.014, 0.005), flat(INK));
  axis.position.set(0, 0.7, 0.025);
  group.add(axis);
  [0.16, 0.26, 0.22, 0.4, 0.5].forEach((height, i) => {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.13, height, 0.01), tinted(colour, i === 4 ? 0 : 0.18));
    bar.position.set(-0.4 + i * 0.2, 0.71 + height / 2, 0.028);
    group.add(bar);
  });
  const rise = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.016, 0.005), flat('#c9553d'));
  rise.position.set(-0.02, 1.13, 0.034);
  rise.rotation.z = 0.36;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.08, 3), flat('#c9553d'));
  tip.position.set(0.44, 1.305, 0.034);
  tip.rotation.z = 0.36 - Math.PI / 2;
  group.add(rise, tip);
  return group;
}

/** A board on legs with three columns of cards: to do, doing, done. */
export function kanban(colour: string): THREE.Group {
  const group = boardOnLegs();
  const counts = [4, 2, 3];
  counts.forEach((count, column) => {
    const x = -0.42 + column * 0.42;
    const heading = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 0.005), flat(INK));
    heading.position.set(x, 1.35, 0.025);
    group.add(heading);
    for (let i = 0; i < count; i++) {
      const tint = column === 2 ? tinted('#86a47f', 0.1) : column === 1 ? tinted('#e9c46a') : tinted(colour, 0.2);
      const note = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.008), tint);
      note.position.set(x, 1.24 - i * 0.15, 0.027);
      note.rotation.z = ((column + i) % 3) * 0.03 - 0.03;
      group.add(note);
    }
  });
  return group;
}

/** A painter's easel with a canvas that has been started. */
export function easel(colour: string): THREE.Group {
  const group = new THREE.Group();
  for (const [x, lean] of [[-0.3, 0.12], [0.3, -0.12]] as const) {
    const leg = box(0.04, 1.5, 0.04, wood);
    leg.position.set(x, 0.74, 0.05);
    leg.rotation.set(-0.16, 0, lean);
    group.add(leg);
  }
  const prop = box(0.04, 1.4, 0.04, wood);
  prop.position.set(0, 0.68, -0.28);
  prop.rotation.x = 0.3;
  const ledge = box(0.8, 0.04, 0.1, wood);
  ledge.position.set(0, 0.6, 0.14);
  group.add(prop, ledge);

  const canvas = new THREE.Group();
  canvas.position.set(0, 1.0, 0.12);
  canvas.rotation.x = -0.16;
  canvas.add(box(0.86, 0.68, 0.03, paper));
  // A sun, a hill and a stretch of sky, blocked in.
  const blobs: [string, number, number, number, number][] = [
    ['#bcd3df', 0, 0.12, 0.74, 0.34],
    [new THREE.Color(colour).offsetHSL(0, 0, 0.08).getStyle(), -0.08, -0.17, 0.6, 0.22],
    ['#d2a64a', 0.2, 0.14, 0.16, 0.16],
  ];
  blobs.forEach(([tint, x, y, w, h], i) => {
    const blob = new THREE.Mesh(i === 2 ? new THREE.CircleGeometry(w / 2, 20) : new THREE.PlaneGeometry(w, h), flat(tint));
    blob.position.set(x, y, 0.017 + i * 0.001);
    canvas.add(blob);
  });
  group.add(canvas);
  return group;
}

/** A low trolley of paint pots, with a jar of brushes. */
export function paintCart(): THREE.Group {
  const group = new THREE.Group();
  const body = box(0.56, 0.36, 0.42, cream);
  body.position.y = 0.26;
  const top = box(0.62, 0.03, 0.48, wood);
  top.position.y = 0.455;
  group.add(body, top);
  for (const x of [-0.22, 0.22]) {
    for (const z of [-0.15, 0.15]) {
      const wheel = cylinder(0.04, 0.04, 0.03, dark, 10);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.04, z);
      group.add(wheel);
    }
  }
  PAINTS.forEach((tint, i) => {
    const pot = cylinder(0.055, 0.05, 0.1, paper, 12);
    pot.position.set(-0.2 + (i % 3) * 0.14, 0.52, i < 3 ? 0.1 : -0.06);
    const paint = new THREE.Mesh(new THREE.CircleGeometry(0.046, 12), flat(tint));
    paint.rotation.x = -Math.PI / 2;
    paint.position.set(pot.position.x, 0.572, pot.position.z);
    group.add(pot, paint);
  });
  const jar = cylinder(0.05, 0.05, 0.12, new THREE.MeshStandardMaterial({ color: '#bfdcec', roughness: 0.2, transparent: true, opacity: 0.7 }), 12);
  jar.position.set(0.2, 0.53, -0.08);
  group.add(jar);
  [-0.12, 0.05, 0.2].forEach((lean, i) => {
    const brush = cylinder(0.008, 0.008, 0.26, wood, 5);
    brush.position.set(0.2 + lean * 0.12, 0.64, -0.08);
    brush.rotation.z = -lean;
    const bristle = cylinder(0.012, 0.008, 0.04, flat(PAINTS[i] ?? INK), 5);
    bristle.position.set(0.2 + lean * 0.27, 0.78, -0.08);
    bristle.rotation.z = -lean;
    group.add(brush, bristle);
  });
  return group;
}

/** An armchair with a side table and a few books: somewhere to read a draft through. */
export function armchair(colour: string): THREE.Group {
  const group = new THREE.Group();
  const fabric = tinted(colour, 0.16);
  const seat = box(0.66, 0.26, 0.6, fabric);
  seat.position.set(-0.28, 0.25, 0);
  const back = box(0.66, 0.62, 0.16, fabric);
  back.position.set(-0.28, 0.55, -0.25);
  back.rotation.x = -0.1;
  group.add(seat, back);
  for (const side of [-1, 1]) {
    const arm = box(0.13, 0.4, 0.6, fabric);
    arm.position.set(-0.28 + side * 0.39, 0.36, 0);
    group.add(arm);
  }
  const cushion = box(0.3, 0.26, 0.09, paper);
  cushion.position.set(-0.28, 0.5, -0.12);
  cushion.rotation.x = -0.3;
  group.add(cushion);

  const table = cylinder(0.2, 0.2, 0.04, wood, 18);
  table.position.set(0.42, 0.42, 0.05);
  const stem = cylinder(0.03, 0.08, 0.4, wood, 8);
  stem.position.set(0.42, 0.2, 0.05);
  group.add(table, stem);
  [tinted(colour), dark, cream].forEach((cover, i) => {
    const book = box(0.24, 0.045, 0.17, cover);
    book.position.set(0.42, 0.465 + i * 0.047, 0.05);
    book.rotation.y = i * 0.35 - 0.2;
    group.add(book);
  });
  return group;
}

/** Piles of paper on the floor, as high as drafts get. */
export function paperStacks(colour: string): THREE.Group {
  const group = new THREE.Group();
  const piles: [number, number, number, number][] = [
    [-0.08, 0, 0.42, 0.1],
    [0.22, 0.12, 0.26, -0.25],
    [0.02, -0.3, 0.16, 0.4],
  ];
  piles.forEach(([x, z, height, turn], i) => {
    const pile = box(0.24, height, 0.32, paper);
    pile.position.set(x, height / 2, z);
    pile.rotation.y = turn;
    const cover = box(0.245, 0.012, 0.325, i === 1 ? tinted(colour) : cream);
    cover.position.set(x, height + 0.006, z);
    cover.rotation.y = turn + 0.06;
    group.add(pile, cover);
  });
  return group;
}

/** A small thing on a desk that shows what its owner does. */
export function deskTopper(kind: TeamKind | undefined, colour: string): THREE.Group {
  const group = new THREE.Group();
  switch (kind) {
    case 'research':
      [tinted(colour), cream, dark].forEach((cover, i) => {
        const book = box(0.2, 0.04, 0.14, cover);
        book.position.y = 0.02 + i * 0.042;
        book.rotation.y = i * 0.3;
        group.add(book);
      });
      break;
    case 'strategy': {
      // A little chart on a stand.
      const stand = box(0.2, 0.15, 0.012, paper);
      stand.position.y = 0.09;
      stand.rotation.x = -0.25;
      group.add(stand);
      [0.04, 0.07, 0.1].forEach((height, i) => {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.035, height, 0.006), tinted(colour));
        bar.position.set(-0.055 + i * 0.055, 0.035 + height / 2, 0.012 - 0.022 * (height / 0.15));
        bar.rotation.x = -0.25;
        group.add(bar);
      });
      break;
    }
    case 'design': {
      const pot = cylinder(0.045, 0.04, 0.09, paper, 12);
      pot.position.y = 0.045;
      group.add(pot);
      PAINTS.slice(0, 4).forEach((tint, i) => {
        const pencil = cylinder(0.008, 0.008, 0.16, flat(tint), 5);
        pencil.position.set((i - 1.5) * 0.018, 0.12, (i % 2) * 0.016 - 0.008);
        pencil.rotation.z = (i - 1.5) * 0.14;
        group.add(pencil);
      });
      break;
    }
    case 'writing': {
      const pages = box(0.2, 0.05, 0.27, paper);
      pages.position.y = 0.025;
      const pen = cylinder(0.008, 0.008, 0.16, dark, 5);
      pen.position.set(0.02, 0.058, 0);
      pen.rotation.set(Math.PI / 2, 0, 0.6);
      group.add(pages, pen);
      break;
    }
    case 'development': {
      // A second, larger screen. Its face is towards whoever is sitting at the desk.
      const foot = box(0.16, 0.012, 0.1, dark);
      foot.position.y = 0.006;
      const neck = box(0.03, 0.14, 0.02, dark);
      neck.position.y = 0.08;
      const screen = box(0.44, 0.27, 0.022, dark);
      screen.position.y = 0.26;
      group.add(foot, neck, screen);
      [colour, '#9fe0b0', '#fdfbf6', '#9fe0b0', colour].forEach((tint, i) => {
        const line = new THREE.Mesh(new THREE.BoxGeometry(0.12 + ((i * 7) % 4) * 0.05, 0.016, 0.004), flat(tint));
        line.position.set(-0.19 + line.geometry.parameters.width / 2 + (i % 2) * 0.04, 0.35 - i * 0.042, -0.013);
        group.add(line);
      });
      break;
    }
    case 'operations': {
      const board = box(0.19, 0.012, 0.26, card);
      board.position.y = 0.006;
      const sheet = box(0.16, 0.006, 0.21, paper);
      sheet.position.set(0, 0.015, 0.01);
      const clip = box(0.08, 0.016, 0.03, dark);
      clip.position.set(0, 0.022, -0.11);
      group.add(board, sheet, clip);
      [0.05, 0, -0.05].forEach((z, i) => {
        const tick = new THREE.Mesh(new THREE.BoxGeometry(0.1 - i * 0.02, 0.002, 0.012), flat(i === 2 ? '#bcb7ab' : colour));
        tick.position.set(-0.01, 0.02, z + 0.02);
        group.add(tick);
      });
      break;
    }
    default:
      break;
  }
  return group;
}
