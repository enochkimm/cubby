import * as THREE from 'three';
import { bookcase, boxStack, card, cream, equipmentRack, filingCabinet, floorLamp, standingBoard, tinted, waterCooler } from './decor.ts';
import { box, cylinder, dark, paper, plant, wood } from './props.ts';
import type { PieceName } from './scenes.ts';
import { armchair, chartBoard, deskTopper, easel, globe, kanban, paperStacks, sampleTable } from './team-decor.ts';

/**
 * A part of a piece of furniture that moves while its room is at work: the globe turns, the
 * page climbs out of the typewriter, a line of code is typed across a screen.
 */
export interface Mover {
  part: THREE.Object3D;
  kind: 'spin' | 'roll' | 'feed' | 'type' | 'hop' | 'shuffle';
  /** Where in its cycle it starts, so that things in one room do not move in step. */
  phase: number;
  /** Its place or turn when the room is quiet. */
  rest: number;
}

/** A built piece of furniture. It stands on y = 0 at the origin and faces +z. */
export interface Built {
  group: THREE.Group;
  movers?: Mover[];
  /** A lamp on the piece, which lights while the lead works. */
  light?: THREE.MeshStandardMaterial;
  /** A shade that brightens while the room is busy. */
  shade?: THREE.MeshStandardMaterial;
  /** How to stand it in its patch of floor: against the back of the patch, or in the middle of it. */
  against: 'back' | 'middle';
  /** How much larger than built it may be drawn to fill its patch. */
  grow: number;
}

/**
 * Builds the furniture that scenes.ts names. The pieces that make a room what it is (the wall
 * of books, the round table, the two-screen desk, the packing bench) are built here, large
 * and plain. Smaller things come from decor.ts and team-decor.ts.
 */
export function buildPiece(what: PieceName, colour: string): Built {
  const wall = (group: THREE.Group, grow = 1.25): Built => ({ group, against: 'back', grow });
  const floor = (group: THREE.Group, grow = 1.4): Built => ({ group, against: 'middle', grow });

  switch (what) {
    case 'book-wall':
      return wall(bookWall(colour), 1.1);
    case 'reading-table':
      return table(1.8, 0.7, (top) => {
        top.add(at(openBook(), -0.35, 0.02), at(scaled(deskTopper('research', colour), 1.7), 0.25, -0.05));
      });
    case 'globe': {
      const group = globe();
      // The ball and its ring are the one group inside. Turned in this order, it spins on its own tilted axis.
      const ball = group.children.find((child) => child.type === 'Group');
      if (ball) ball.rotation.order = 'ZYX';
      return { ...floor(group, 1.5), movers: ball ? [{ part: ball, kind: 'spin', phase: 0, rest: 0 }] : [] };
    }
    case 'cabinet':
      return floor(filingCabinet(colour), 1.15);
    case 'round-table':
      return roundTable(colour);
    case 'chart-board':
      return wall(chartBoard(colour));
    case 'water-cooler':
      return floor(waterCooler(), 1.2);
    case 'floor-lamp': {
      const { lamp, shade } = floorLamp();
      return { ...floor(lamp, 1.15), shade };
    }
    case 'easel':
      return floor(easel(colour), 1.45);
    case 'plinth':
      return floor(sampleTable(colour), 1.3);
    case 'paint-cart': {
      const group = paintCart();
      // The pots are the four things on the top tray. They jump a little, one after another.
      const pots = group.children.filter((child) => child.position.y === 0.5);
      return { ...floor(group, 1.2), movers: pots.map((part, i) => ({ part, kind: 'hop', phase: i * 1.6, rest: part.position.y })) };
    }
    case 'plant':
      return floor(plant(true), 1.2);
    case 'writing-desk': {
      const machine = typewriter();
      const sheet = machine.getObjectByName('sheet');
      const built = table(1.6, 0.6, (top) => {
        top.add(at(machine, -0.1, 0), at(scaled(deskTopper('writing', colour), 1.5), -0.55, 0.05));
      });
      return { ...built, movers: sheet ? [{ part: sheet, kind: 'feed', phase: 0, rest: sheet.position.y }] : [] };
    }
    case 'low-shelf':
      return wall(lowShelf(colour));
    case 'armchair':
      return floor(armchair(colour), 1.3);
    case 'paper-stacks':
      return floor(paperStacks(colour), 1.4);
    case 'screen-desk': {
      const movers: Mover[] = [];
      const built = table(1.8, 0.65, (top) => {
        ([[-0.42, 0.18], [0.3, -0.18]] as const).forEach(([x, turn], i) => {
          const screen = scaled(deskTopper('development', colour), 1.55);
          screen.rotation.y = turn;
          // A bright line under the others on the side that faces the room, typed out again and again.
          const line = box(0.3, 0.014, 0.004, new THREE.MeshBasicMaterial({ color: '#ffffff' }));
          line.position.set(-0.04, 0.12, 0.016);
          screen.add(line);
          movers.push({ part: line, kind: 'type', phase: i * 0.45, rest: line.position.x });
          top.add(at(screen, x, 0.14));
          top.add(at(box(0.34, 0.02, 0.12, dark), x, -0.14));
        });
      });
      return { ...built, movers };
    }
    case 'racks': {
      const group = new THREE.Group();
      group.add(at(equipmentRack(colour), -0.31, 0), at(equipmentRack(colour), 0.31, 0));
      return floor(group, 1.15);
    }
    case 'whiteboard':
      return wall(standingBoard(colour));
    case 'beanbag':
      return floor(beanbag(colour), 1.2);
    case 'packing-table': {
      const tape = tapeRoll(colour);
      const carton = openBox();
      const built = table(1.8, 0.8, (top) => {
        top.add(at(carton, -0.3, 0), at(scaled(deskTopper('operations', colour), 1.6), 0.3, 0.15), at(tape, 0.15, -0.2));
      });
      return { ...built, movers: [{ part: tape, kind: 'roll', phase: 0, rest: 0 }, { part: carton, kind: 'hop', phase: 0, rest: carton.position.y }] };
    }
    case 'card-board':
      return wall(kanban(colour));
    case 'boxes':
      return floor(boxStack(), 1.3);
    case 'pallet':
      return floor(pallet(), 1.2);
    case 'plain-desk':
      return table(1.6, 0.6, (top) => {
        top.add(at(box(0.3, 0.02, 0.2, dark), -0.4, 0), at(scaled(deskTopper(undefined, colour), 1.5), 0.2, 0));
      });
    case 'bookcase':
      return wall(bookcase(colour));
  }
}

function at<T extends THREE.Object3D>(object: T, x: number, z: number): T {
  object.position.x = x;
  object.position.z = z;
  return object;
}

function scaled<T extends THREE.Object3D>(object: T, scale: number): T {
  object.scale.setScalar(scale);
  return object;
}

/**
 * A plain, solid table with a lamp at its right-hand end. `dress` is given a group standing
 * on the table top, to put things on.
 */
function table(width: number, depth: number, dress: (top: THREE.Group) => void): Built {
  const group = new THREE.Group();
  const slab = box(width, 0.08, depth, wood);
  slab.position.y = 0.44;
  group.add(slab);
  for (const side of [-1, 1]) {
    const leg = box(0.09, 0.4, depth - 0.1, wood);
    leg.position.set(side * (width / 2 - 0.1), 0.2, 0);
    group.add(leg);
  }
  const top = new THREE.Group();
  top.position.y = 0.48;
  dress(top);
  group.add(top);

  const light = new THREE.MeshStandardMaterial({ color: '#fffdf8', emissive: '#ffd98a', emissiveIntensity: 0, roughness: 0.7, side: THREE.DoubleSide });
  const x = width / 2 - 0.16;
  const stand = at(cylinder(0.016, 0.016, 0.3, dark, 6), x, 0.12);
  stand.position.y = 0.63;
  const foot = at(cylinder(0.08, 0.09, 0.025, dark, 12), x, 0.12);
  foot.position.y = 0.49;
  const shade = at(new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.16, 16, 1, true), light), x, 0.12);
  shade.position.y = 0.82;
  group.add(stand, foot, shade);
  return { group, light, against: 'middle', grow: 1.05 };
}

/** A wall of shelves filled with books, some standing, some leaning, some lying down. */
function bookWall(colour: string): THREE.Group {
  const group = new THREE.Group();
  const width = 2.5;
  const shelves = 4;
  const gap = 0.36;
  const back = box(width, shelves * gap + 0.08, 0.04, cream);
  back.position.set(0, (shelves * gap + 0.08) / 2, -0.17);
  group.add(back);
  for (let i = 0; i <= shelves; i++) {
    const shelf = box(width + 0.04, 0.045, 0.38, cream);
    shelf.position.y = 0.04 + i * gap;
    group.add(shelf);
  }
  for (const side of [-1, 0, 1]) {
    const post = box(0.05, shelves * gap + 0.08, 0.38, cream);
    post.position.set((side * width) / 2, (shelves * gap + 0.08) / 2, 0);
    group.add(post);
  }
  const covers = [tinted(colour), dark, tinted(colour, 0.2), paper, card];
  for (let shelf = 0; shelf < shelves; shelf++) {
    let x = -width / 2 + 0.09;
    for (let n = 0; x < width / 2 - 0.2; n++) {
      // The numbers only need to look uneven; they are the same every time.
      const pick = (shelf * 7 + n * 5) % 11;
      const thick = 0.07 + (pick % 3) * 0.025;
      if (Math.abs(x + thick / 2) < 0.08 || pick === 9) {
        x += 0.16;
        continue;
      }
      const tall = 0.22 + (pick % 4) * 0.025;
      const book = box(thick, tall, 0.24, covers[pick % covers.length] ?? dark);
      book.position.set(x + thick / 2, 0.065 + shelf * gap + tall / 2, 0.02);
      if (pick === 4) book.rotation.z = -0.22;
      group.add(book);
      x += thick + 0.012;
    }
  }
  return group;
}

/** A book lying open: two pale pages and a dark cover under them. */
function openBook(): THREE.Group {
  const group = new THREE.Group();
  const cover = box(0.5, 0.02, 0.34, dark);
  cover.position.y = 0.01;
  group.add(cover);
  for (const side of [-1, 1]) {
    const page = box(0.23, 0.03, 0.3, paper);
    page.position.set(side * 0.12, 0.035, 0);
    page.rotation.z = side * -0.08;
    group.add(page);
  }
  return group;
}

/** A round meeting table on one thick leg. The disc in its middle is the lamp. */
function roundTable(colour: string): Built {
  const group = new THREE.Group();
  const movers: Mover[] = [];
  const top = cylinder(0.78, 0.78, 0.09, wood, 40);
  top.position.y = 0.46;
  const leg = cylinder(0.16, 0.24, 0.42, wood, 20);
  leg.position.y = 0.21;
  const foot = cylinder(0.42, 0.46, 0.05, wood, 28);
  foot.position.y = 0.025;
  const light = new THREE.MeshStandardMaterial({ color: colour, emissive: colour, emissiveIntensity: 0, roughness: 0.6 });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 28), light);
  disc.position.y = 0.515;
  const ring = cylinder(0.24, 0.24, 0.012, paper, 28);
  ring.position.y = 0.508;
  group.add(top, leg, foot, ring, disc);
  // A cup and a few papers, where people have been sitting.
  [0.4, 2.3, 4.4].forEach((angle, i) => {
    const sheet = box(0.24, 0.012, 0.32, paper);
    sheet.position.set(Math.cos(angle) * 0.5, 0.512, Math.sin(angle) * 0.5);
    sheet.rotation.y = -angle + 0.3 * i;
    movers.push({ part: sheet, kind: 'shuffle', phase: i * 2.1, rest: sheet.rotation.y });
    const cup = cylinder(0.045, 0.04, 0.08, i === 1 ? tinted(colour) : paper, 12);
    cup.position.set(Math.cos(angle + 0.6) * 0.52, 0.545, Math.sin(angle + 0.6) * 0.52);
    group.add(sheet, cup);
  });
  return { group, light, movers, against: 'middle', grow: 1.05 };
}

/** A typewriter with a sheet of paper in it. */
function typewriter(): THREE.Group {
  const group = new THREE.Group();
  const base = box(0.42, 0.1, 0.34, dark);
  base.position.y = 0.05;
  const roller = cylinder(0.035, 0.035, 0.46, dark, 12);
  roller.rotation.z = Math.PI / 2;
  roller.position.set(0, 0.14, -0.1);
  const sheet = box(0.3, 0.3, 0.01, paper);
  sheet.name = 'sheet';
  sheet.position.set(0, 0.28, -0.12);
  sheet.rotation.x = -0.15;
  const keys = box(0.34, 0.03, 0.14, cream);
  keys.position.set(0, 0.105, 0.08);
  keys.rotation.x = 0.2;
  group.add(base, roller, sheet, keys);
  return group;
}

/** A low run of shelves with books in it and a plant on top. */
function lowShelf(colour: string): THREE.Group {
  const group = new THREE.Group();
  const body = box(1.55, 0.7, 0.36, cream);
  body.position.y = 0.35;
  group.add(body);
  for (const row of [0, 1]) {
    const hollow = box(1.43, 0.25, 0.05, wood);
    hollow.position.set(0, 0.2 + row * 0.32, 0.16);
    group.add(hollow);
    for (let i = 0; i < 9; i++) {
      const tall = 0.17 + ((i * 3 + row) % 3) * 0.025;
      const book = box(0.09, tall, 0.06, [tinted(colour), dark, paper, card][(i + row * 2) % 4] ?? dark);
      book.position.set(-0.6 + i * 0.13 + row * 0.05, 0.08 + row * 0.32 + tall / 2, 0.19);
      group.add(book);
    }
  }
  const pot = scaled(plant(), 0.9);
  pot.position.set(0.5, 0.7, 0);
  group.add(pot);
  return group;
}

/** A big soft cushion to sit in. */
function beanbag(colour: string): THREE.Group {
  const group = new THREE.Group();
  const bag = new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 16), tinted(colour, 0.05));
  bag.scale.set(1, 0.62, 1);
  bag.position.y = 0.2;
  bag.castShadow = true;
  const dent = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 12), tinted(colour, 0.12));
  dent.scale.set(1, 0.45, 1);
  dent.position.set(0, 0.36, 0.04);
  group.add(bag, dent);
  return group;
}

/** A cardboard box with its flaps open. */
function openBox(): THREE.Group {
  const group = new THREE.Group();
  const body = box(0.46, 0.3, 0.36, card);
  body.position.y = 0.15;
  group.add(body);
  for (const side of [-1, 1]) {
    const flap = box(0.2, 0.012, 0.36, card);
    flap.position.set(side * 0.31, 0.33, 0);
    flap.rotation.z = side * 0.5;
    group.add(flap);
  }
  const filling = box(0.4, 0.02, 0.3, paper);
  filling.position.y = 0.27;
  group.add(filling);
  return group;
}

function tapeRoll(colour: string): THREE.Mesh {
  const roll = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.03, 8, 20), tinted(colour));
  roll.rotation.x = Math.PI / 2;
  roll.position.y = 0.03;
  return roll;
}

/** A wooden pallet with boxes stacked on it, ready to go. */
function pallet(): THREE.Group {
  const group = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const slat = box(0.16, 0.03, 0.8, wood);
    slat.position.set(-0.4 + i * 0.2, 0.1, 0);
    group.add(slat);
  }
  for (const z of [-0.33, 0, 0.33]) {
    const runner = box(0.96, 0.07, 0.09, wood);
    runner.position.set(0, 0.045, z);
    group.add(runner);
  }
  const stack: [number, number, number, number, number, number][] = [
    [-0.22, 0.31, -0.14, 0.46, 0.38, 0.42],
    [0.26, 0.26, 0.12, 0.4, 0.28, 0.44],
    [-0.16, 0.63, -0.1, 0.36, 0.26, 0.34],
  ];
  for (const [x, y, z, w, h, d] of stack) {
    const carton = box(w, h, d, card);
    carton.position.set(x, y, z);
    const tape = box(w + 0.004, 0.012, 0.06, paper);
    tape.position.set(x, y + h / 2, z);
    group.add(carton, tape);
  }
  return group;
}

/** A low trolley of paint pots, with a jar of brushes. */
function paintCart(): THREE.Group {
  const group = new THREE.Group();
  for (const y of [0.16, 0.42]) {
    const tray = box(0.5, 0.04, 0.42, cream);
    tray.position.y = y;
    group.add(tray);
  }
  for (const x of [-0.22, 0.22]) {
    for (const z of [-0.18, 0.18]) {
      const post = cylinder(0.018, 0.018, 0.44, dark, 6);
      post.position.set(x, 0.22, z);
      group.add(post);
    }
  }
  ['#c97b5a', '#d2a64a', '#4f6d8f', '#6f9a8d'].forEach((paint, i) => {
    const pot = cylinder(0.07, 0.07, 0.12, new THREE.MeshStandardMaterial({ color: paint, roughness: 0.7 }), 14);
    pot.position.set(-0.13 + (i % 2) * 0.26, 0.5, -0.1 + Math.floor(i / 2) * 0.2);
    group.add(pot);
  });
  const jar = cylinder(0.05, 0.05, 0.16, paper, 12);
  jar.position.set(0, 0.26, 0);
  group.add(jar);
  return group;
}
