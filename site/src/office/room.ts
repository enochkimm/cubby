import * as THREE from 'three';
import { INK, WALL, teamColour } from '../theme.ts';
import { bunting, picture, wallClock, wallWindow } from './decor.ts';
import { furnish } from './furnish.ts';
import type { Room } from './layout.ts';
import { desk, pendantLamp, pinboard, plant, reviewTable } from './props.ts';
import { deskTopper } from './team-decor.ts';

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
  /** A sign over the room, shown while the team waits its turn in a stage it shares. The reception has none. */
  upNext?: THREE.Sprite;
  setCards: (count: number) => void;
  setCaption: (caption: string) => void;
  workCount: number;
}

/**
 * Builds one team's room and adds it to the scene: floor, rug, two walls, a desk for every
 * member, the pinboard, a lamp, and furniture that suits the kind of team it is.
 *
 * `wallHeight` is lower for rooms that have another row behind them, so they do not hide it.
 */
export function buildRoom(scene: THREE.Scene, room: Room, wallHeight: number): RoomParts {
  const colour = teamColour(room.colour, room.team.kind);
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
  const trimMaterial = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.9 });
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, wallHeight, room.depth), wallMaterial);
  leftWall.position.set(left - 0.07, wallHeight / 2, room.z);
  leftWall.castShadow = leftWall.receiveShadow = true;
  scene.add(tile, rug, leftWall);

  // The back wall is one piece, or two with a doorway between them where a corridor runs behind.
  const door = room.backDoor;
  const spans: [number, number][] = door ? [[left - 0.14, door.x - door.width / 2], [door.x + door.width / 2, right]] : [[left - 0.14, right]];
  for (const [from, to] of spans) {
    if (to - from < 0.05) continue;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(to - from, wallHeight, 0.14), wallMaterial);
    wall.position.set((from + to) / 2, wallHeight / 2, back - 0.07);
    wall.castShadow = wall.receiveShadow = true;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(to - from, 0.07, 0.16), trimMaterial);
    trim.position.set((from + to) / 2, wallHeight + 0.035, back - 0.07);
    scene.add(wall, trim);
  }
  if (door) {
    // A mat in the team colour marks the doorway from the corridor side.
    const mat = new THREE.Mesh(new THREE.BoxGeometry(door.width - 0.1, 0.02, 0.5), trimMaterial);
    mat.position.set(door.x, 0.035, back - 0.07);
    mat.receiveShadow = true;
    scene.add(mat);
  }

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
  const { side, corner, edge, shades } = furnish(room.team.kind, room.colour, colour);
  // The piece against the left wall is the one that says what the team does, so it is made
  // large enough to pick out from across the office.
  side.rotation.y = Math.PI / 2;
  side.scale.setScalar(1.22);
  side.position.set(left + 0.46, 0.05, room.z + 0.75);
  corner.position.set(right - 0.52, 0.05, back + 0.45);
  scene.add(lamp, greenery, side, corner);
  if (edge) {
    edge.rotation.y = -Math.PI / 2;
    edge.position.set(right - 0.36, 0.05, room.z - 0.5);
    scene.add(edge);
  }

  const upNext = upNextSign(colour);
  upNext.position.set(room.x - 0.2, wallHeight + 1.5, room.z);
  upNext.userData = { restY: upNext.position.y };
  upNext.visible = false;
  scene.add(upNext);

  const label = floorLabel(room.team.name, 4.6);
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
      // Something on each desk says what its owner does.
      const topper = deskTopper(room.team.kind, colour);
      // Most things sit at the near edge of the desk. A screen stands at the far edge, facing its owner.
      topper.position.set(0.1, 0.45, room.team.kind === 'development' ? 0.17 : -0.14);
      group.add(topper);
      scene.add(group);
      deskLights.set(place.member, light);
    }
  }

  return { room, colour, tile, lamp, shades: [shade, ...shades], deskLights, upNext, setCards, setCaption: label.setCaption, workCount: 0 };
}

/** A small tag reading "up next", in the team colour. It always faces the viewer. */
function upNextSign(colour: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = colour;
    context.beginPath();
    context.roundRect(8, 8, 496, 144, 72);
    context.fill();
    context.fillStyle = '#ffffff';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = '600 76px Georgia, "Iowan Old Style", serif';
    context.fillText('up next', 256, 84);
  }
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthTest: false }));
  sign.scale.set(2.5, 0.78, 1);
  return sign;
}

/**
 * A team's name painted on the floor in front of its room, `width` metres across, with a
 * line under it that says how much work the team has saved. Returns the mesh and a function
 * that changes that line.
 */
export function floorLabel(name: string, width: number): { mesh: THREE.Mesh; setCaption: (caption: string) => void } {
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
    context.font = 'italic 46px Georgia, "Iowan Old Style", serif';
    context.globalAlpha = 0.7;
    context.fillText(caption, 512, 190);
    context.globalAlpha = 1;
    texture.needsUpdate = true;
  };
  draw('No work yet');

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, width / 4), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
  mesh.rotation.x = -Math.PI / 2;
  return { mesh, setCaption: draw };
}
