import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { OfficeState } from '../replay/state.ts';
import { memberKey } from '../replay/state.ts';
import { INK, SLAB, WALL, teamColour } from '../theme.ts';
import { buildCharacter } from './character.ts';
import type { Desk, Floor, Room } from './layout.ts';
import { desk, pendantLamp, pinboard, plant, reviewTable, shelf } from './props.ts';

/** Figures are built a metre tall and drawn a little larger, so faces read from across the office. */
const FIGURE_SCALE = 1.22;
const WALL_HEIGHT = 1.7;
/** Room on the slab in front of each room, where its name is painted. */
const APRON = 1.5;

/** Where the camera sits relative to what it looks at: in front, above, and off to the right. */
const VIEW_DIRECTION = new THREE.Vector3(0.3, 0.62, 0.72).normalize();

interface Actor {
  key: string;
  team: string;
  figure: THREE.Group;
  arms: THREE.Object3D[];
  bubble: THREE.Sprite;
  /** Where this member works, and which way they face there. */
  home: THREE.Vector3;
  facing: number;
  /** Points still to walk through, nearest first. Empty when standing still. */
  route: THREE.Vector3[];
  away: boolean;
  /** Seconds until an idle member next gets up for a wander. */
  restless: number;
  /** A per-member offset so that figures do not move in unison. */
  phase: number;
}

interface RoomParts {
  room: Room;
  tile: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>;
  setCards: (count: number) => void;
  setCaption: (caption: string) => void;
  workCount: number;
}

export interface OfficeOptions {
  /** True when the visitor has asked for reduced motion: nobody walks, bobs or pulses. */
  still: boolean;
  onSelectTeam: (team: string | null) => void;
}

/**
 * The 3D office. It is built once from the floor plan and after that only reads the office
 * state: who is working, which team is busy, what has been saved. It never looks at events
 * or at the engine.
 */
export class OfficeScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 300);
  private readonly controls: OrbitControls;
  private readonly actors: Actor[] = [];
  private readonly rooms = new Map<string, RoomParts>();
  private readonly floor: Floor;
  private readonly options: OfficeOptions;
  private readonly timer = new THREE.Timer();
  private readonly flights: { card: THREE.Mesh; from: THREE.Vector3; to: THREE.Vector3; age: number }[] = [];
  private state: OfficeState | null = null;
  private seenHandoffs = 0;
  private pressedAt = { x: 0, y: 0 };
  private frame = 0;

  constructor(canvas: HTMLCanvasElement, floor: Floor, options: OfficeOptions) {
    this.options = options;
    this.floor = floor;

    // The canvas is transparent; the page's own background shows behind the office.
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enablePan = false;
    this.controls.enableDamping = !options.still;
    this.controls.minDistance = 7;
    this.controls.maxDistance = Math.max(floor.width, floor.depth) * 5;
    // Keep the camera above the floor and short of straight down, where rooms are hard to read.
    this.controls.minPolarAngle = 0.4;
    this.controls.maxPolarAngle = 1.3;

    this.addLights();
    this.addSlab();
    for (const room of floor.rooms) this.addRoom(room);

    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('click', this.onClick);
    this.resize();
    this.focus(null);
    this.frame = requestAnimationFrame(this.tick);
  }

  setState(state: OfficeState): void {
    this.state = state;

    for (const parts of this.rooms.values()) {
      const count = state.work.filter((work) => work.team === parts.room.team.id).length;
      if (count === parts.workCount) continue;
      parts.workCount = count;
      parts.setCards(count);
      parts.setCaption(count === 0 ? 'No work yet' : count === 1 ? '1 piece of work' : `${count} pieces of work`);
    }

    // A new hand-off: a page flies from one room to the next.
    const handoffs = state.handoff?.count ?? 0;
    if (state.handoff && handoffs > this.seenHandoffs && !this.options.still) this.launchPage(state.handoff.from, state.handoff.to);
    this.seenHandoffs = handoffs;
  }

  /** Moves the camera to look at one team's room, or back to the whole office. */
  focus(team: string | null): void {
    const room = team ? this.rooms.get(team)?.room : undefined;
    // Looking at a point above the floor sets the office a little low in the window, clear of
    // the heading and the buttons along the top.
    // In a wide window a panel floats over the right-hand side, so the view is centred a little
    // to the right of the office, which moves the office left, out from under it.
    const aside = this.camera.aspect > 1.2 ? 0.09 : 0;
    this.controls.target.set((room?.x ?? 0) + (room ? room.width : this.floor.width) * aside, room ? 0.9 : 1.5, room ? room.z + 0.3 : APRON / 2);
    const distance = room
      ? this.distanceToFit(room.width + 2.4, room.depth + APRON + 1.2)
      : this.distanceToFit(this.floor.width + 2 + this.floor.width * aside * 2, this.floor.depth + APRON + 1.5);
    this.camera.position.copy(this.controls.target).addScaledVector(VIEW_DIRECTION, distance);
  }

  /** Turns the view a step to the left or right, for people who would rather press than drag. */
  turn(direction: -1 | 1): void {
    const offset = this.camera.position.clone().sub(this.controls.target);
    offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), direction * 0.45);
    this.camera.position.copy(this.controls.target).add(offset);
  }

  resize(): void {
    const canvas = this.renderer.domElement;
    const { clientWidth, clientHeight } = canvas.parentElement ?? canvas;
    this.renderer.setSize(clientWidth, clientHeight, false);
    this.camera.aspect = clientWidth / Math.max(clientHeight, 1);
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('click', this.onClick);
    this.controls.dispose();
    this.renderer.dispose();
  }

  /** How far back the camera must be for an area of the floor to fit, whatever the shape of the window. */
  private distanceToFit(width: number, depth: number): number {
    const vertical = THREE.MathUtils.degToRad(this.camera.fov) / 2;
    const horizontal = Math.atan(Math.tan(vertical) * this.camera.aspect);
    // Seen from an angle, the floor's width and depth both spread across the view.
    const across = width * 1.02 + depth * 0.62;
    const upward = depth * 0.7 + width * 0.34 + WALL_HEIGHT + 1.5;
    return Math.max(across / 2 / Math.tan(horizontal), upward / 2 / Math.tan(vertical), this.controls.minDistance);
  }

  private addLights(): void {
    const reach = Math.max(this.floor.width, this.floor.depth) + 6;
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#e6dfd2', 1.75));
    const sun = new THREE.DirectionalLight('#fffaf0', 1.7);
    sun.position.set(reach * 0.45, reach * 1.1, reach * 0.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 4;
    sun.shadow.bias = -0.0004;
    const shadow = sun.shadow.camera;
    shadow.left = shadow.bottom = -reach;
    shadow.right = shadow.top = reach;
    shadow.far = reach * 4;
    this.scene.add(sun);
  }

  /** The base the whole office stands on: a thick slab with rounded edges, like a model on a table. */
  private addSlab(): void {
    const slab = new THREE.Mesh(
      new RoundedBoxGeometry(this.floor.width + 2.2, 0.7, this.floor.depth + APRON + 2, 6, 0.3),
      new THREE.MeshStandardMaterial({ color: SLAB, roughness: 0.95 }),
    );
    slab.position.set(0, -0.35, APRON / 2);
    slab.receiveShadow = true;
    this.scene.add(slab);
  }

  private addRoom(room: Room): void {
    const colour = teamColour(room.colour);
    const back = room.z - room.depth / 2;
    const left = room.x - room.width / 2;

    // The floor of a room carries a pale wash of its team colour, and brightens while the team is busy.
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
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(room.width + 0.14, WALL_HEIGHT, 0.14), wallMaterial);
    backWall.position.set(room.x - 0.07, WALL_HEIGHT / 2, back - 0.07);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, WALL_HEIGHT, room.depth), wallMaterial);
    leftWall.position.set(left - 0.07, WALL_HEIGHT / 2, room.z);
    for (const wall of [backWall, leftWall]) wall.castShadow = wall.receiveShadow = true;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(room.width + 0.14, 0.07, 0.16), new THREE.MeshStandardMaterial({ color: colour, roughness: 0.9 }));
    trim.position.set(room.x - 0.07, WALL_HEIGHT + 0.035, back - 0.07);
    this.scene.add(tile, rug, backWall, leftWall, trim);

    const { board, setCards } = pinboard(colour);
    board.position.set(room.x + room.width / 2 - 1.15, 1.05, back + 0.03);
    const lamp = pendantLamp();
    lamp.position.set(room.x - 0.2, 2.75, room.z + 0.6);
    const greenery = plant();
    greenery.position.set(left + 0.38, 0.05, room.z + room.depth / 2 - 0.4);
    this.scene.add(board, lamp, greenery);
    if (room.colour % 2 === 0) {
      const books = shelf(colour);
      books.position.set(left + 0.17, 0.05, room.z + 0.75);
      this.scene.add(books);
    }

    const label = floorLabel(room.team.name);
    label.mesh.position.set(room.x, 0.012, room.z + room.depth / 2 + 0.72);
    this.scene.add(label.mesh);

    this.rooms.set(room.team.id, { room, tile, setCards, setCaption: label.setCaption, workCount: 0 });
    for (const place of room.desks) this.addMember(room, place, colour);
  }

  private addMember(room: Room, place: Desk, colour: string): void {
    const furniture = place.role === 'checker' ? reviewTable() : desk();
    if (place.role === 'checker') furniture.position.set(place.x - 0.75, 0.05, place.z + 0.25);
    else furniture.position.set(place.x, 0.05, place.z + 0.62);
    this.scene.add(furniture);

    const figure = buildCharacter(place.member, colour);
    figure.scale.multiplyScalar(FIGURE_SCALE);
    figure.position.set(place.x, 0.05, place.z);
    figure.rotation.y = place.facing;

    const bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubbleTexture(), transparent: true, depthTest: false }));
    bubble.scale.set(0.5, 0.36, 1);
    bubble.position.set(0.3, 1.22, 0);
    bubble.visible = false;
    figure.add(bubble);
    this.scene.add(figure);

    this.actors.push({
      key: memberKey(room.team.id, place.member),
      team: room.team.id,
      figure,
      arms: [figure.getObjectByName('arm-left'), figure.getObjectByName('arm-right')].filter((arm): arm is THREE.Object3D => arm !== undefined),
      bubble,
      home: figure.position.clone(),
      facing: place.facing,
      route: [],
      away: false,
      restless: 3 + Math.random() * 9,
      phase: Math.random() * Math.PI * 2,
    });
  }

  /**
   * A walk between a member's place and the rug, as points to pass through. People at the
   * back row step sideways out from behind their desk first, so nobody walks through furniture.
   */
  private routeFor(actor: Actor, leaving: boolean): THREE.Vector3[] {
    const room = this.rooms.get(actor.team)?.room;
    if (!room) return [];
    const spot = new THREE.Vector3(room.x - 0.2 + (Math.random() - 0.5) * 1.6, 0.05, room.z + 0.85 + (Math.random() - 0.5) * 0.9);
    const behindDesk = actor.home.z < room.z;
    const aisle = new THREE.Vector3(actor.home.x + 0.78, 0.05, actor.home.z);
    const clear = new THREE.Vector3(actor.home.x + 0.78, 0.05, actor.home.z + 1.25);
    if (leaving) return behindDesk ? [aisle, clear, spot] : [spot];
    return behindDesk ? [clear, aisle, actor.home.clone()] : [actor.home.clone()];
  }

  private launchPage(from: string, to: string): void {
    const start = this.rooms.get(from)?.room;
    const end = this.rooms.get(to)?.room;
    if (!start || !end) return;
    const card = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.015, 0.56), new THREE.MeshStandardMaterial({ color: '#fdfbf6', roughness: 0.9 }));
    card.castShadow = true;
    this.scene.add(card);
    this.flights.push({ card, from: new THREE.Vector3(start.x, 1.2, start.z), to: new THREE.Vector3(end.x, 1.2, end.z), age: 0 });
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    this.pressedAt = { x: event.clientX, y: event.clientY };
  };

  private readonly onClick = (event: MouseEvent): void => {
    // The browser also sends a click at the end of a drag. Rotating the view must not select a room.
    if (Math.hypot(event.clientX - this.pressedAt.x, event.clientY - this.pressedAt.y) > 5) return;
    const canvas = this.renderer.domElement;
    const box = canvas.getBoundingClientRect();
    const pointer = new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(pointer, this.camera);
    const hit = ray.intersectObjects([...this.rooms.values()].map((parts) => parts.tile))[0];
    this.options.onSelectTeam((hit?.object.userData as { team?: string } | undefined)?.team ?? null);
  };

  private readonly tick = (): void => {
    this.frame = requestAnimationFrame(this.tick);
    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), 0.1);
    const time = this.timer.getElapsed();
    const still = this.options.still;

    for (const [team, parts] of this.rooms) {
      const busy = this.state?.busyTeam === team;
      const glow = busy ? (still ? 0.3 : 0.26 + Math.sin(time * 2.2) * 0.08) : 0;
      const material = parts.tile.material;
      material.emissiveIntensity += (glow - material.emissiveIntensity) * Math.min(1, dt * 6);
    }

    for (const actor of this.actors) this.moveActor(actor, dt, time, still);
    this.movePages(dt);

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  private moveActor(actor: Actor, dt: number, time: number, still: boolean): void {
    const working = this.state?.activity[actor.key]?.kind === 'working';
    const teamBusy = this.state?.busyTeam === actor.team;
    actor.bubble.visible = working;

    if (still) {
      actor.figure.position.copy(actor.home);
      actor.figure.rotation.y = actor.facing;
      return;
    }

    // Anyone on the busy team goes back to their place. Everyone else gets up now and then.
    if ((working || teamBusy) && actor.away) {
      actor.route = this.routeFor(actor, false);
      actor.away = false;
    } else if (!working && !teamBusy && actor.route.length === 0) {
      actor.restless -= dt;
      if (actor.restless <= 0) {
        actor.route = this.routeFor(actor, !actor.away);
        actor.away = !actor.away;
        actor.restless = 5 + Math.random() * 10;
      }
    }

    const next = actor.route[0];
    const position = actor.figure.position;
    if (next) {
      const step = next.clone().sub(position);
      step.y = 0;
      const distance = step.length();
      if (distance < 0.04) {
        actor.route.shift();
      } else {
        position.addScaledVector(step.normalize(), Math.min(distance, dt * 1.25));
        actor.figure.rotation.y = turnTowards(actor.figure.rotation.y, Math.atan2(step.x, step.z), dt * 9);
        // A waddle: a small hop and a side-to-side tilt with each step.
        position.y = 0.05 + Math.abs(Math.sin(time * 9 + actor.phase)) * 0.045;
        actor.figure.rotation.z = Math.sin(time * 9 + actor.phase) * 0.07;
      }
      return;
    }

    actor.figure.rotation.z = 0;
    if (!actor.away) actor.figure.rotation.y = turnTowards(actor.figure.rotation.y, actor.facing, dt * 6);
    if (working) {
      // Working: a quick nod, hands going, and a thought bubble.
      position.y = 0.05 + Math.abs(Math.sin(time * 6 + actor.phase)) * 0.03;
      actor.arms.forEach((arm, i) => (arm.rotation.x = -0.9 + Math.sin(time * 14 + i * Math.PI) * 0.35));
      actor.bubble.position.y = 1.22 + Math.sin(time * 4) * 0.03;
    } else {
      position.y = 0.05 + Math.sin(time * 1.6 + actor.phase) * 0.008;
      actor.arms.forEach((arm) => (arm.rotation.x = 0));
    }
  }

  private movePages(dt: number): void {
    for (const flight of [...this.flights]) {
      flight.age += dt / 1.3;
      const t = Math.min(flight.age, 1);
      const eased = t * t * (3 - 2 * t);
      flight.card.position.lerpVectors(flight.from, flight.to, eased);
      flight.card.position.y += Math.sin(Math.PI * eased) * 1.6;
      flight.card.rotation.set(Math.sin(t * 6) * 0.3, t * Math.PI * 2, 0);
      if (t >= 1) {
        this.scene.remove(flight.card);
        this.flights.splice(this.flights.indexOf(flight), 1);
      }
    }
  }
}

/** Turns an angle towards a target by the shortest way round, by at most `amount`. */
function turnTowards(current: number, target: number, amount: number): number {
  const difference = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + THREE.MathUtils.clamp(difference, -amount, amount);
}

/**
 * A team's name painted on the slab in front of its room, with a line under it that says how
 * much work the team has saved. Returns the mesh and a function that changes that line.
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

let sharedBubble: THREE.CanvasTexture | undefined;

/** A small thought bubble with three dots, shown over whoever is working. One texture serves everyone. */
function bubbleTexture(): THREE.CanvasTexture {
  if (sharedBubble) return sharedBubble;
  const canvas = document.createElement('canvas');
  canvas.width = 200;
  canvas.height = 144;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = '#ffffff';
    context.strokeStyle = INK;
    context.lineWidth = 6;
    context.beginPath();
    context.roundRect(8, 8, 184, 100, 42);
    context.fill();
    context.stroke();
    context.beginPath();
    context.arc(40, 126, 10, 0, Math.PI * 2);
    context.fill();
    context.stroke();
    context.fillStyle = INK;
    for (const x of [62, 100, 138]) {
      context.beginPath();
      context.arc(x, 58, 11, 0, Math.PI * 2);
      context.fill();
    }
  }
  sharedBubble = new THREE.CanvasTexture(canvas);
  return sharedBubble;
}
