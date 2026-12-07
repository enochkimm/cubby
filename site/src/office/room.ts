import * as THREE from 'three';
import { INK, WALL, teamColour } from '../theme.ts';
import { bunting, furnish, picture, wallClock, wallWindow } from './decor.ts';
import type { Room } from './layout.ts';
import { desk, pendantLamp, pinboard, plant, reviewTable } from './props.ts';

/** The parts of a built room that change while the office runs. */
export interface RoomParts {
  room: Room;
  colour: string;
  /** The floor, which takes clicks and glows while the team is busy. */
  tile: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>;
  /** The lamp over the room, pivoting at the top of its cord. */
  lamp: THREE.Group;
  /** Lamp shades that brighten while the team is busy. */
  shades: THREE.MeshStandardMaterial[];
  /** The light on each member's desk, by member name. */
  deskLights: Map<string, THREE.MeshStandardMaterial>;
  setCards: (count: number) => void;
  setCaption: (caption: string) => void;
  workCount: number;
}

/**
 * Builds one team's room and adds it to the scene: floor, rug, two walls, a desk for every
 * member, the pinboard, a lamp, and decoration chosen by the room's place in the office.
 *
 * `wallHeight` is lower for rooms that have another row behind them, so they do not hide it.
 */
export function buildRoom(scene: THREE.Scene, room: Room, wallHeight: number): RoomParts {
  const colour = teamColour(room.colour);
  const back = room.z - room.depth / 2;
  const front = room.z + room.depth / 2;
  const left = room.x - room.width / 2;
  const right = room.x + room.width / 2;
  const tall = wallHeight > 1.4;

  // The floor carries a pale wash of the team colour.
  const tile = new THREE.Mesh(
    new THREE.BoxGeometry(room.width, 0.05, room.depth),
    new THREE.MeshStandardMaterial({ color: new THREE.Color(colour).lerp(new THREE.Color('#ffffff'), 0.74), emissive: colour, emissiveIntensity: 0, roughness: 0.95 }),
  );
  tile.position.set(room.x, 0.025, room.z);
  tile.receiveShadow = true;
  tile.userData = { team: room.team.id };

  const rug = new THREE.Mesh(new THREE.CircleGeometry(1.35, 48), new THREE.MeshStandardMaterial({ color: '#fbfaf7', roughness: 1 }));
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(room.x - 0.2, 0.056, room.z + 0.85);
  rug.receiveShadow = true;

  // Walls at the back and on the left only, so every room is open to the default view.
  const wallMaterial = new THREE.MeshStandardMaterial({ color: WALL, roughness: 1 });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(room.width + 0.14, wallHeight, 0.14), wallMaterial);
  backWall.position.set(room.x - 0.07, wallHeight / 2, back - 0.07);
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, wallHeight, room.depth), wallMaterial);
  leftWall.position.set(left - 0.07, wallHeight / 2, room.z);
  for (const wall of [backWall, leftWall]) wall.castShadow = wall.receiveShadow = true;
  const trim = new THREE.Mesh(new THREE.BoxGeometry(room.width + 0.14, 0.07, 0.16), new THREE.MeshStandardMaterial({ color: colour, roughness: 0.9 }));
  trim.position.set(room.x - 0.07, wallHeight + 0.035, back - 0.07);
  scene.add(tile, rug, backWall, leftWall, trim);

  // On the walls: the pinboard, then a window and picture where the wall is tall enough, or
  // a string of flags where it is not.
  const { board, setCards } = pinboard(colour);
  board.position.set(right - 1.15, tall ? 1.05 : 0.62, back + 0.03);
  const clock = wallClock(colour);
  clock.rotation.y = Math.PI / 2;
  clock.position.set(left + 0.03, tall ? 1.3 : 0.85, back + 0.75);
  scene.add(board, clock);
  if (tall) {
    const view = wallWindow();
    view.position.set(left + 1.25, 1.12, back + 0.03);
    scene.add(view);
    if (room.width > 5.5) {
      const art = picture(colour);
      art.position.set(left + 2.5, 1.15, back + 0.025);
      scene.add(art);
    }
  } else {
    const flags = bunting(room.width * 0.5, colour);
    flags.position.set(left + room.width * 0.3, wallHeight + 0.02, back + 0.05);
    scene.add(flags);
  }

  const { lamp, shade } = pendantLamp();
  lamp.position.set(room.x - 0.2, 4.3, room.z + 0.6);
  const greenery = plant();
  greenery.position.set(left + 0.38, 0.05, front - 0.4);
  const { side, corner, shades } = furnish(room.colour, colour);
  side.rotation.y = Math.PI / 2;
  side.position.set(left + 0.4, 0.05, room.z + 0.7);
  corner.position.set(right - 0.42, 0.05, back + 0.45);
  scene.add(lamp, greenery, side, corner);

  const label = floorLabel(room.team.name);
  label.mesh.position.set(room.x, 0.012, front + 0.72);
  scene.add(label.mesh);

  const deskLights = new Map<string, THREE.MeshStandardMaterial>();
  for (const place of room.desks) {
    if (place.role === 'checker') {
      const table = reviewTable();
      table.position.set(place.x - 0.75, 0.05, place.z + 0.25);
      scene.add(table);
    } else {
      const { group, light } = desk();
      group.position.set(place.x, 0.05, place.z + 0.62);
      scene.add(group);
      deskLights.set(place.member, light);
    }
  }

  return { room, colour, tile, lamp, shades: [shade, ...shades], deskLights, setCards, setCaption: label.setCaption, workCount: 0 };
}

/**
 * A team's name painted on the floor in front of its room, with a line under it that says
 * how much work the team has saved. Returns the mesh and a function that changes that line.
 */
function floorLabel(name: string): { mesh: THREE.Mesh; setCaption: (caption: string) => void } {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;

  const draw = (caption: string) => {
    const context = canvas.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.textAlign = 'center';
    context.fillStyle = INK;
    // Hair spaces between letters give wide tracking in every browser.
    context.font = '600 74px Georgia, "Iowan Old Style", serif';
    context.fillText([...name.toUpperCase()].join('  '), 512, 110);
    context.font = 'italic 50px Georgia, "Iowan Old Style", serif';
    context.globalAlpha = 0.62;
    context.fillText(caption, 512, 190);
    context.globalAlpha = 1;
    texture.needsUpdate = true;
  };
  draw('No work yet');

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.15), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
  mesh.rotation.x = -Math.PI / 2;
  return { mesh, setCaption: draw };
}
