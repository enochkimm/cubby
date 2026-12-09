import * as THREE from 'three';
import { WALL as WALL_COLOUR, teamColour } from '../theme.ts';
import { cubbyWall } from './cubbies.ts';
import type { Cubbies } from './cubbies.ts';
import { bench, sofa } from './decor.ts';
import { DESK_AHEAD, WALL } from './layout.ts';
import type { Rect, Room } from './layout.ts';
import { standIn } from './place.ts';
import { pendantLamp, plant } from './props.ts';
import { floorLabel } from './room.ts';
import type { RoomParts } from './room.ts';
import { deskTopper, receptionCounter } from './team-decor.ts';

export interface ReceptionParts extends RoomParts {
  cubbies: Cubbies;
}

/**
 * Builds the lobby and the front desk in it, and adds them to the scene. The lobby is a strip
 * down the left of the office with a wall behind it and a wall along its outside, like any
 * room. The front desk is a counter at the mouth of the corridor, turned to face the rooms,
 * and the cubbies are on the back wall, where they can be seen from across the office. A
 * sofa and a bench give visitors somewhere to wait.
 *
 * It returns the same parts as a room so the scene can light it, frame it and take clicks
 * on it in the same way. There is no pinboard here: finished work goes in the cubbies.
 *
 * `teams` are the teams that get a cubby, in order, and `perRow` is how many rooms share a row.
 */
export function buildReception(scene: THREE.Scene, reception: Room, lobby: Rect, wallHeight: number, teams: { id: string; colour: string }[], perRow: number): ReceptionParts {
  const colour = teamColour(reception.colour, reception.team.kind);
  const width = lobby.x1 - lobby.x0;
  const depth = lobby.z1 - lobby.z0;
  const middle = { x: (lobby.x0 + lobby.x1) / 2, z: (lobby.z0 + lobby.z1) / 2 };

  const tile = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.05, depth),
    new THREE.MeshStandardMaterial({ color: new THREE.Color(colour).lerp(new THREE.Color('#ffffff'), 0.84), emissive: colour, emissiveIntensity: 0, roughness: 0.95 }),
  );
  tile.position.set(middle.x, 0.025, middle.z);
  tile.receiveShadow = true;
  tile.userData = { team: reception.team.id };
  const rim = new THREE.Mesh(new THREE.BoxGeometry(width + 0.18, 0.04, depth + 0.18), new THREE.MeshStandardMaterial({ color: new THREE.Color(colour).lerp(new THREE.Color('#ffffff'), 0.5), roughness: 0.95 }));
  rim.position.set(middle.x + 0.02, 0.018, middle.z + 0.02);
  rim.receiveShadow = true;
  scene.add(rim, tile);

  // Walls behind and along the outside, as every room has, with a trim in the coordinator's colour.
  const wallMaterial = new THREE.MeshStandardMaterial({ color: WALL_COLOUR, roughness: 1 });
  const trimMaterial = new THREE.MeshStandardMaterial({ color: new THREE.Color(colour).lerp(new THREE.Color('#ffffff'), 0.3), roughness: 0.9 });
  const walls: [number, number, number, number][] = [
    [lobby.x0 - WALL / 2, middle.z, WALL, depth],
    [middle.x - WALL / 2, lobby.z0 - WALL / 2, width + WALL, WALL],
  ];
  for (const [x, z, across, along] of walls) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(across, wallHeight, along), wallMaterial);
    wall.position.set(x, wallHeight / 2, z);
    wall.castShadow = wall.receiveShadow = true;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(across + 0.02, 0.07, along + 0.02), trimMaterial);
    trim.position.set(x, wallHeight + 0.035, z);
    scene.add(wall, trim);
  }

  const deskLights = new Map<string, THREE.MeshStandardMaterial>();
  const seat = reception.desks[0];
  const deskZ = seat?.z ?? reception.z;
  if (seat) {
    const { group, light } = receptionCounter(colour);
    // Turned with its owner, and the same distance in front of them as any desk.
    group.rotation.y = seat.facing;
    group.position.set(seat.x + Math.sin(seat.facing) * DESK_AHEAD, 0.05, seat.z + Math.cos(seat.facing) * DESK_AHEAD);
    const topper = deskTopper('front-desk', colour);
    topper.position.set(0.1, 0.45, -0.14);
    group.add(topper);
    scene.add(group);
    deskLights.set(seat.member, light);
  }

  const cubbies = cubbyWall(teams, perRow);
  cubbies.group.position.set(middle.x, 0.05, lobby.z0 + 0.19);
  cubbies.group.updateMatrixWorld(true);
  scene.add(cubbies.group);

  // Somewhere to wait at each end: a sofa at the back, a bench by the way in.
  const couch = sofa(colour);
  standIn(couch, { x0: lobby.x0 + 0.06, x1: lobby.x0 + 0.95, z0: lobby.z0 + 1.2, z1: lobby.z0 + 3.4 }, { against: 'left', turn: Math.PI / 2, grow: 1.2 });
  const seatByDoor = bench();
  standIn(seatByDoor, { x0: lobby.x0 + 0.1, x1: lobby.x0 + 0.7, z0: lobby.z1 - 3.1, z1: lobby.z1 - 1.3 }, { against: 'left', turn: Math.PI / 2, grow: 1.15 });
  const greenery = [plant(true), plant(true), plant()];
  greenery[0]?.position.set(lobby.x0 + 0.32, 0.05, lobby.z0 + 0.4);
  greenery[1]?.position.set(lobby.x0 + 0.4, 0.05, lobby.z1 - 0.6);
  greenery[2]?.position.set(lobby.x0 + 0.4, 0.05, deskZ - 1.5);

  // A rug under the desk, as every room has, and a mat at the way in.
  const pale = new THREE.MeshStandardMaterial({ color: '#fbfaf7', roughness: 1 });
  const rug = new THREE.Mesh(new THREE.CircleGeometry(1.3, 48), pale);
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(middle.x - 0.1, 0.056, deskZ);
  rug.receiveShadow = true;
  const mat = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.02, 0.7), trimMaterial);
  mat.position.set(middle.x, 0.06, lobby.z1 - 0.5);
  mat.receiveShadow = true;
  scene.add(rug, mat);
  const { lamp, shade } = pendantLamp();
  lamp.position.set(middle.x - 0.2, 4.3, deskZ);
  scene.add(couch, seatByDoor, ...greenery, lamp);

  const label = floorLabel(reception.team.name, Math.min(4.6, width + 0.4));
  label.mesh.position.set(middle.x, 0.012, lobby.z1 + 0.72);
  scene.add(label.mesh);

  return { room: reception, colour, tile, rim, movers: [], lamp, shades: [shade], deskLights, cubbies, setCards: () => {}, setCaption: label.setCaption, workCount: 0 };
}
