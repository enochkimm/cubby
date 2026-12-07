import * as THREE from 'three';
import { INK } from '../theme.ts';
import { box, cylinder, dark, paper, plant, wood } from './props.ts';

/**
 * Decoration: the things that make six rooms look like six different rooms. None of it
 * means anything to the engine. Which pieces a room gets is decided by its position in the
 * office (see `furnish`), so every company gets a varied office without describing one.
 *
 * Every builder returns a group standing on y = 0 at the origin, facing +z.
 */

const cream = new THREE.MeshStandardMaterial({ color: '#f1ebdf', roughness: 1 });
const card = new THREE.MeshStandardMaterial({ color: '#c9a878', roughness: 0.95 });
const tinted = (colour: string, lighten = 0) => new THREE.MeshStandardMaterial({ color: new THREE.Color(colour).offsetHSL(0, -0.05, lighten), roughness: 0.9 });

export function bookcase(colour: string): THREE.Group {
  const group = new THREE.Group();
  const back = box(1.3, 1.25, 0.04, cream);
  back.position.set(0, 0.63, -0.14);
  group.add(back);
  for (let level = 0; level < 3; level++) {
    const plank = box(1.3, 0.04, 0.3, cream);
    plank.position.y = 0.22 + level * 0.42;
    group.add(plank);
    for (let i = 0; i < 6; i++) {
      // A gap here and there keeps the shelf from looking stamped out.
      if ((level * 7 + i * 3) % 5 === 0) continue;
      const tint = (level + i) % 3 === 0 ? tinted(colour) : (level + i) % 3 === 1 ? dark : cream;
      const book = box(0.09, 0.22 + ((i * 5) % 3) * 0.04, 0.2, tint);
      book.position.set(-0.5 + i * 0.2, 0.35 + level * 0.42 + ((i * 5) % 3) * 0.02, 0);
      book.rotation.z = (level + i) % 4 === 0 ? 0.18 : 0;
      group.add(book);
    }
  }
  return group;
}

export function filingCabinet(colour: string): THREE.Group {
  const group = new THREE.Group();
  const body = box(0.55, 1, 0.5, cream);
  body.position.y = 0.5;
  group.add(body);
  for (let drawer = 0; drawer < 3; drawer++) {
    const front = box(0.47, 0.27, 0.02, tinted(colour, 0.22));
    front.position.set(0, 0.2 + drawer * 0.31, 0.255);
    const handle = box(0.16, 0.025, 0.03, dark);
    handle.position.set(0, 0.25 + drawer * 0.31, 0.275);
    group.add(front, handle);
  }
  const tray = box(0.36, 0.05, 0.28, paper);
  tray.position.y = 1.03;
  group.add(tray);
  return group;
}

export function boxStack(): THREE.Group {
  const group = new THREE.Group();
  const sizes: [number, number, number, number, number][] = [
    [0.6, 0.42, 0.5, 0, 0],
    [0.5, 0.36, 0.46, 0.04, 0.3],
    [0.42, 0.3, 0.4, 0.62, -0.2],
  ];
  let height = 0;
  sizes.forEach(([w, h, d, x, turn], i) => {
    const crate = box(w, h, d, card);
    // The first two are stacked; the third sits on the floor beside them.
    crate.position.set(x, i === 2 ? h / 2 : height + h / 2, i === 2 ? 0.1 : 0);
    crate.rotation.y = turn;
    const tape = box(w * 0.2, 0.005, d + 0.005, paper);
    tape.position.set(crate.position.x, crate.position.y + h / 2 + 0.003, crate.position.z);
    tape.rotation.y = turn;
    group.add(crate, tape);
    if (i < 2) height += h;
  });
  return group;
}

/** A tall cabinet of equipment with small lights. The lights are named "blinks" for the scene to animate. */
export function equipmentRack(colour: string): THREE.Group {
  const group = new THREE.Group();
  const body = box(0.6, 1.45, 0.5, dark);
  body.position.y = 0.725;
  group.add(body);
  for (let unit = 0; unit < 5; unit++) {
    const panel = box(0.5, 0.2, 0.02, new THREE.MeshStandardMaterial({ color: '#4a4e5a', roughness: 0.5 }));
    panel.position.set(0, 0.25 + unit * 0.26, 0.255);
    group.add(panel);
    for (let i = 0; i < 3; i++) {
      const light = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), new THREE.MeshBasicMaterial({ color: i === 0 ? colour : '#9fe0b0' }));
      light.name = 'blinks';
      light.position.set(-0.17 + i * 0.07, 0.25 + unit * 0.26, 0.27);
      group.add(light);
    }
  }
  return group;
}

/** A board on legs with notes and a few drawn lines. */
export function standingBoard(colour: string): THREE.Group {
  const group = new THREE.Group();
  const surface = box(1.3, 0.85, 0.04, paper);
  surface.position.y = 1.0;
  const frame = box(1.38, 0.93, 0.03, cream);
  frame.position.set(0, 1.0, -0.01);
  group.add(frame, surface);
  for (const side of [-1, 1]) {
    const leg = box(0.05, 1.45, 0.05, wood);
    leg.position.set(side * 0.6, 0.72, -0.03);
    const foot = box(0.07, 0.04, 0.5, wood);
    foot.position.set(side * 0.6, 0.02, 0);
    group.add(leg, foot);
  }
  const ink = new THREE.MeshBasicMaterial({ color: INK });
  [0.42, 0.3, 0.38].forEach((width, i) => {
    const line = new THREE.Mesh(new THREE.BoxGeometry(width, 0.018, 0.005), ink);
    line.position.set(-0.32 + (0.42 - width) / -2, 1.22 - i * 0.12, 0.025);
    group.add(line);
  });
  [colour, '#e9c46a', colour].forEach((tint, i) => {
    const note = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.17, 0.008), tinted(tint, i === 2 ? 0.2 : 0.05));
    note.position.set(0.22 + (i % 2) * 0.22, 1.18 - Math.floor(i / 2) * 0.24, 0.027);
    note.rotation.z = (i - 1) * 0.08;
    group.add(note);
  });
  return group;
}

export function sofa(colour: string): THREE.Group {
  const group = new THREE.Group();
  const fabric = tinted(colour, 0.18);
  const seat = box(1.4, 0.26, 0.62, fabric);
  seat.position.y = 0.23;
  const back = box(1.4, 0.5, 0.18, fabric);
  back.position.set(0, 0.5, -0.24);
  group.add(seat, back);
  for (const side of [-1, 1]) {
    const arm = box(0.16, 0.4, 0.62, fabric);
    arm.position.set(side * 0.7, 0.36, 0);
    const cushion = box(0.34, 0.3, 0.1, side < 0 ? paper : tinted(colour));
    cushion.position.set(side * 0.38, 0.5, -0.08);
    cushion.rotation.x = -0.25;
    group.add(arm, cushion);
  }
  return group;
}

/** A standing lamp. The shade's material is returned so the room can brighten it. */
export function floorLamp(): { lamp: THREE.Group; shade: THREE.MeshStandardMaterial } {
  const lamp = new THREE.Group();
  const base = cylinder(0.16, 0.18, 0.03, dark, 16);
  base.position.y = 0.015;
  const pole = cylinder(0.014, 0.014, 1.3, dark, 6);
  pole.position.y = 0.67;
  const shade = new THREE.MeshStandardMaterial({ color: '#fffdf8', emissive: '#ffe1a6', emissiveIntensity: 0.35, roughness: 0.8, side: THREE.DoubleSide });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.26, 18, 1, true), shade);
  top.position.y = 1.38;
  lamp.add(base, pole, top);
  return { lamp, shade };
}

export function waterCooler(): THREE.Group {
  const group = new THREE.Group();
  const body = box(0.34, 0.85, 0.34, paper);
  body.position.y = 0.43;
  const bottle = cylinder(0.14, 0.14, 0.36, new THREE.MeshStandardMaterial({ color: '#bfdcec', roughness: 0.2, transparent: true, opacity: 0.75 }), 16);
  bottle.position.y = 1.05;
  const tap = box(0.08, 0.05, 0.05, dark);
  tap.position.set(0, 0.6, 0.19);
  group.add(body, bottle, tap);
  return group;
}

/** A window for a wall: a frame with four pale panes. */
export function wallWindow(): THREE.Group {
  const group = new THREE.Group();
  const frame = box(1.2, 0.8, 0.05, paper);
  const sky = new THREE.MeshStandardMaterial({ color: '#d6e8f0', emissive: '#d6e8f0', emissiveIntensity: 0.35, roughness: 0.3 });
  group.add(frame);
  for (const [x, y] of [[-0.28, 0.18], [0.28, 0.18], [-0.28, -0.18], [0.28, -0.18]] as const) {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.01), sky);
    pane.position.set(x, y, 0.03);
    group.add(pane);
  }
  return group;
}

/** A wall clock. The hands are named "hour" and "minute"; the scene sets them to the visitor's own time. */
export function wallClock(colour: string): THREE.Group {
  const group = new THREE.Group();
  const rim = cylinder(0.2, 0.2, 0.04, tinted(colour), 28);
  rim.rotation.x = Math.PI / 2;
  const face = cylinder(0.17, 0.17, 0.045, paper, 28);
  face.rotation.x = Math.PI / 2;
  group.add(rim, face);
  for (const [name, length, width] of [['hour', 0.09, 0.022], ['minute', 0.14, 0.014]] as const) {
    const pivot = new THREE.Group();
    pivot.name = name;
    pivot.position.z = 0.028;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(width, length, 0.006), new THREE.MeshBasicMaterial({ color: INK }));
    hand.position.y = length / 2;
    pivot.add(hand);
    group.add(pivot);
  }
  return group;
}

/** A framed picture: a sun over two hills, in the room's colour. */
export function picture(colour: string): THREE.Group {
  const group = new THREE.Group();
  group.add(box(0.5, 0.62, 0.035, wood));
  const mat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.54, 0.01), paper);
  mat.position.z = 0.02;
  const sun = new THREE.Mesh(new THREE.CircleGeometry(0.07, 20), new THREE.MeshBasicMaterial({ color: '#e9c46a' }));
  sun.position.set(0.06, 0.1, 0.027);
  const hill = new THREE.Mesh(new THREE.CircleGeometry(0.19, 24, 0, Math.PI), new THREE.MeshBasicMaterial({ color: colour }));
  hill.position.set(-0.03, -0.2, 0.028);
  group.add(mat, sun, hill);
  return group;
}

/** A string of small flags, hung between two points `width` apart, sagging in the middle. */
export function bunting(width: number, colour: string): THREE.Group {
  const group = new THREE.Group();
  const count = Math.max(5, Math.round(width / 0.42));
  const tints = [tinted(colour), paper, tinted(colour, 0.2)];
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const flag = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.2, 3), tints[i % 3] ?? paper);
    flag.scale.z = 0.12;
    flag.rotation.x = Math.PI;
    flag.position.set((t - 0.5) * width, -Math.sin(Math.PI * t) * 0.16 - 0.1, 0);
    group.add(flag);
  }
  return group;
}

/** A sign on two legs with the company's name on it, for the front of the office. */
export function nameSign(text: string): THREE.Group {
  const group = new THREE.Group();
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = '#fdfbf6';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = INK;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    // Shrinks the lettering until a long name fits the board.
    let size = 96;
    do context.font = `600 ${size}px Georgia, "Iowan Old Style", serif`;
    while (context.measureText(text).width > 680 && (size -= 6) > 30);
    context.fillText(text, 384, 132);
  }
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.6), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas) }));
  face.position.set(0, 1.0, 0.03);
  const board = box(1.9, 0.7, 0.05, cream);
  board.position.y = 1.0;
  group.add(board, face);
  for (const side of [-1, 1]) {
    const leg = cylinder(0.025, 0.025, 0.7, dark, 8);
    leg.position.set(side * 0.7, 0.35, 0);
    group.add(leg);
  }
  return group;
}

export function bench(): THREE.Group {
  const group = new THREE.Group();
  const seat = box(1.3, 0.07, 0.36, wood);
  seat.position.y = 0.36;
  group.add(seat);
  for (const side of [-1, 1]) {
    const leg = box(0.06, 0.34, 0.3, wood);
    leg.position.set(side * 0.55, 0.17, 0);
    group.add(leg);
  }
  return group;
}

/** What a room is given besides its desks, chosen by the room's place in the office. */
export interface Furnishing {
  /** Stands against the left wall. */
  side: THREE.Group;
  /** Stands in the back right corner. */
  corner: THREE.Group;
  /** Lamp shades in these pieces, which brighten while the room is busy. */
  shades: THREE.MeshStandardMaterial[];
}

export function furnish(kit: number, colour: string): Furnishing {
  const shades: THREE.MeshStandardMaterial[] = [];
  const lampHere = () => {
    const { lamp, shade } = floorLamp();
    shades.push(shade);
    return lamp;
  };
  switch (kit % 6) {
    case 0:
      return { side: bookcase(colour), corner: lampHere(), shades };
    case 1:
      return { side: standingBoard(colour), corner: plant(true), shades };
    case 2:
      return { side: sofa(colour), corner: lampHere(), shades };
    case 3:
      return { side: filingCabinet(colour), corner: waterCooler(), shades };
    case 4:
      return { side: boxStack(), corner: plant(true), shades };
    default:
      return { side: equipmentRack(colour), corner: filingCabinet(colour), shades };
  }
}
