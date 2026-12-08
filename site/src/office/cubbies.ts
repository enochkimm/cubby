import * as THREE from 'three';
import { cream, tinted } from './decor.ts';
import { box, paper, wood } from './props.ts';

const CELL = { width: 0.62, height: 0.48, depth: 0.3 };
/** The cabinet the cubbies stand on, which lifts them to where they can be seen across the office. */
const BASE = 0.5;
/** A cubby shows up to this many pages. More than that and it just looks full. */
const FULL = 3;

export interface Cubbies {
  group: THREE.Group;
  /** Shows how many pieces of work a team has filed. */
  setFiled: (team: string, count: number) => void;
  /** Where a team's cubby is, in the scene, once the group has been placed. */
  mouthOf: (team: string) => THREE.Vector3 | undefined;
}

/**
 * The wall of cubbies at the back of the lobby: one compartment for each team, marked in the
 * team's colour, where each piece of finished work is filed. The compartments are laid out
 * like the rooms, in rows from the back of the office to the front.
 *
 * The group stands on y = 0 at the origin with its open side facing +z.
 */
export function cubbyWall(teams: { id: string; colour: string }[], perRow: number): Cubbies {
  const group = new THREE.Group();
  const columns = Math.max(1, Math.min(perRow, teams.length));
  const rows = Math.max(1, Math.ceil(teams.length / columns));
  const width = columns * CELL.width;
  const height = rows * CELL.height;

  const cabinet = box(width + 0.06, BASE, CELL.depth + 0.06, cream);
  cabinet.position.y = BASE / 2;
  const back = box(width, height, 0.03, cream);
  back.position.set(0, BASE + height / 2, -CELL.depth / 2 + 0.015);
  group.add(cabinet, back);
  for (let i = 0; i <= rows; i++) {
    const shelf = box(width + 0.05, 0.03, CELL.depth, wood);
    shelf.position.y = BASE + i * CELL.height;
    group.add(shelf);
  }
  for (let i = 0; i <= columns; i++) {
    const divider = box(0.03, height, CELL.depth, wood);
    divider.position.set(-width / 2 + i * CELL.width, BASE + height / 2, 0);
    group.add(divider);
  }

  const pages = new Map<string, THREE.Mesh[]>();
  const mouths = new Map<string, THREE.Vector3>();
  teams.forEach((team, index) => {
    const x = -width / 2 + ((index % columns) + 0.5) * CELL.width;
    // The first row of teams is the back row of rooms, so it goes at the top.
    const floor = BASE + (rows - 1 - Math.floor(index / columns)) * CELL.height;

    // A tab on the lip of the shelf says whose cubby it is.
    const tab = box(CELL.width - 0.1, 0.09, 0.02, tinted(team.colour));
    tab.position.set(x, floor + 0.005, CELL.depth / 2 + 0.01);
    group.add(tab);

    const stack: THREE.Mesh[] = [];
    for (let i = 0; i < FULL; i++) {
      const page = box(0.42, 0.05, 0.24, i === FULL - 1 ? tinted(team.colour, 0.15) : paper);
      page.position.set(x, floor + 0.05 + i * 0.055, 0.03);
      page.rotation.y = (i - 1) * 0.12;
      page.visible = false;
      group.add(page);
      stack.push(page);
    }
    pages.set(team.id, stack);
    mouths.set(team.id, new THREE.Vector3(x, floor + CELL.height / 2, CELL.depth / 2));
  });

  return {
    group,
    setFiled: (team, count) => {
      const stack = pages.get(team) ?? [];
      // The coloured page is the top of a full cubby, so it is the last to appear.
      stack.forEach((page, i) => (page.visible = i < Math.min(count, FULL)));
    },
    mouthOf: (team) => {
      const mouth = mouths.get(team);
      return mouth ? group.localToWorld(mouth.clone()) : undefined;
    },
  };
}
