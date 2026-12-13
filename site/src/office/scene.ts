import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { OfficeState } from '../replay/state.ts';
import { SLAB } from '../theme.ts';
import { tagHeightFor, tagPixelsFor } from './actor.ts';
import { Cast } from './cast.ts';
import { captionFor } from './caption.ts';
import { Cat } from './cat.ts';
import { Courier } from './courier.ts';
import { bench, nameSign } from './decor.ts';
import { Effects } from './effects.ts';
import type { Cubbies } from './cubbies.ts';
import { WALL } from './layout.ts';
import type { Floor } from './layout.ts';
import { plant } from './props.ts';
import { buildReception } from './reception.ts';
import type { Mover } from './pieces.ts';
import { buildRoom } from './room.ts';
import type { RoomParts } from './room.ts';
import { TAG_ROW, stack } from './tags.ts';

const TALL_WALL = 1.7;
/** Rooms with another row behind them get low walls, so the row behind stays in view. */
const LOW_WALL = 1.15;
/** Floor in front of the front row, where its rooms' names are painted and the cat walks. */
const APRON = 2.1;
const MARGIN = 1.5;

/** How much of the view, measured from its centre (-1 to 1), is free of floating panels. */
export interface FreeArea {
  left: number;
  right: number;
  bottom: number;
  top: number;
}

export interface OfficeOptions {
  /** The company's name, for the sign at the front. */
  name: string;
  /** True when the visitor has asked for reduced motion: nobody walks, bobs or pulses. */
  /** Whether the office starts with nothing moving. It can be changed later with setStill. */
  still: boolean;
  onSelectTeam: (team: string | null) => void;
  /** Asked each time the view is framed, because the page layout changes with the window. */
  freeArea: () => FreeArea;
}

/**
 * The 3D office. It is built once from the floor plan and after that only reads the office
 * state: who is working, which team is busy, what has been saved. It never looks at events
 * or at the engine.
 *
 * This file sets the stage, frames the camera and runs the frame loop. Rooms are built in
 * room.ts and the front desk in reception.ts, team members live in cast.ts, the coordinator
 * who walks between rooms is in courier.ts, and things in the air are in effects.ts.
 */
export class OfficeScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 400);
  private readonly controls: OrbitControls;
  private readonly rooms = new Map<string, RoomParts>();
  /** How tall name tags are drawn, in CSS pixels. Set with the size of the view. */
  private tagPixels = 0;
  /** The space each room takes up, floor to the top of its walls, for telling which one is pointed at. */
  private readonly bounds = new Map<string, THREE.Box3>();
  private readonly cast: Cast;
  private courier: Courier | undefined;
  /** The room under the pointer, and how far each room has warmed to being pointed at, from 0 to 1. */
  private sinceMote = 0;
  private pointedAt: string | null = null;
  private readonly warmth = new Map<string, number>();
  private cubbies: Cubbies | undefined;
  private readonly effects: Effects;
  private readonly cat: Cat;
  private readonly floor: Floor;
  private readonly options: OfficeOptions;
  private still: boolean;
  private pace = 1;
  private readonly timer = new THREE.Timer();
  /** Where the camera looks from, relative to what it looks at. Steeper when there are rows to see over. */
  private readonly viewDirection: THREE.Vector3;
  private readonly sways: THREE.Object3D[] = [];
  private readonly blinks: THREE.Object3D[] = [];
  private readonly clockHands: { hour: THREE.Object3D; minute: THREE.Object3D }[] = [];

  private state: OfficeState | null = null;
  private focused: string | null = null;
  /** Where the camera is gliding to, if it is. A drag cancels it. */
  private glide: { position: THREE.Vector3; target: THREE.Vector3 } | null = null;
  private pressedAt = { x: 0, y: 0 };
  private frame = 0;

  constructor(canvas: HTMLCanvasElement, floor: Floor, options: OfficeOptions) {
    this.options = options;
    this.still = options.still;
    this.floor = floor;
    this.viewDirection = (floor.rows > 1 ? new THREE.Vector3(0.2, 0.76, 0.62) : new THREE.Vector3(0.3, 0.62, 0.72)).normalize();

    // The canvas is transparent; the page's own background shows behind the office.
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;

    this.controls = new OrbitControls(this.camera, canvas);
    // The controls claim every touch on the canvas for themselves. The stylesheet decides instead,
    // so that on a page that scrolls, a swipe up or down on the office still scrolls it.
    canvas.style.touchAction = '';
    this.controls.enablePan = false;
    this.controls.enableDamping = !this.still;
    this.controls.minDistance = 7;
    this.controls.maxDistance = Math.max(floor.width, floor.depth) * 6;
    // Keep the camera above the floor and short of straight down, where rooms are hard to read.
    this.controls.minPolarAngle = 0.3;
    this.controls.maxPolarAngle = 1.3;
    this.controls.addEventListener('start', () => (this.glide = null));

    this.cast = new Cast(this.still);
    this.effects = new Effects(this.scene);
    this.addLights();
    this.addSlab();

    for (const room of floor.rooms) {
      const wallHeight = room.row === 0 || floor.rows === 1 ? TALL_WALL : LOW_WALL;
      const parts = buildRoom(this.scene, room, wallHeight);
      this.rooms.set(room.team.id, parts);
      this.bounds.set(room.team.id, spaceOver(parts.tile, wallHeight));
      this.cast.addRoom(this.scene, room, parts.colour, parts.deskLights);
    }
    if (floor.reception && floor.lobby) {
      const teams = floor.rooms.map((room) => ({ id: room.team.id, colour: this.rooms.get(room.team.id)?.colour ?? '' }));
      const perRow = floor.rooms.filter((room) => room.row === 0).length;
      const parts = buildReception(this.scene, floor.reception, floor.lobby, TALL_WALL, teams, perRow);
      this.cubbies = parts.cubbies;
      this.rooms.set(floor.reception.team.id, parts);
      this.bounds.set(floor.reception.team.id, spaceOver(parts.tile, TALL_WALL));
      this.courier = new Courier(this.scene, {
        floor,
        room: floor.reception,
        colour: parts.colour,
        light: parts.deskLights.get(floor.reception.desks[0]?.member ?? ''),
        still: this.still,
        onDeliver: (to, at) => this.deliver(to.team.id, at),
      });
    }

    this.addCorridors();
    const front = floor.depth / 2;
    this.cat = new Cat(new THREE.Vector3(-floor.width / 2 + 1, 0.01, front + APRON - 0.45), new THREE.Vector3(floor.width / 2 - 1.2, 0.01, front + APRON - 0.45));
    this.scene.add(this.cat.group);
    this.addFrontOfHouse(front);

    // Collect the decorations that move, once, by the names their builders gave them.
    this.scene.traverse((object) => {
      if (object.name === 'sways') this.sways.push(object);
      if (object.name === 'blinks') this.blinks.push(object);
      if (object.name === 'hour' && object.parent) {
        const minute = object.parent.getObjectByName('minute');
        if (minute) this.clockHands.push({ hour: object, minute });
      }
    });

    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerleave', this.onPointerLeave);
    canvas.addEventListener('click', this.onClick);
    this.resize();

    // Open from a little further back and glide in.
    this.focus(null);
    if (!this.still && this.glide) {
      const start = this.glide.position.clone().sub(this.glide.target).multiplyScalar(1.45).add(this.glide.target);
      this.camera.position.copy(start);
      this.controls.target.copy(this.glide.target);
    }
    this.frame = requestAnimationFrame(this.tick);
  }

  /**
   * Stops or restarts everything that moves by itself: people, lamps, the cat, the glide of
   * the camera. Thought bubbles and desk lamps still show who is working, so the office
   * stays readable with nothing moving.
   */
  setStill(still: boolean): void {
    this.still = still;
    this.controls.enableDamping = !still;
    this.cast.setStill(still);
    this.courier?.setStill(still);
  }

  /** Has the coordinator walk to a team's room for the guided tour, or lets them go with null. */
  setEscort(team: string | null): void {
    this.courier?.escort(team);
  }

  setState(state: OfficeState): void {
    this.state = state;

    for (const parts of this.rooms.values()) {
      const titles = state.work.filter((work) => work.team === parts.room.team.id).map((work) => work.title);
      const count = titles.length;
      if (count === parts.workCount) continue;
      const saved = count > parts.workCount;
      parts.workCount = count;
      parts.setCards(count);
      parts.setCaption(captionFor(titles));
      this.cubbies?.setFiled(parts.room.team.id, count);
      if (saved && !this.still) {
        this.cast.celebrate(parts.room.team.id);
        this.effects.confetti(new THREE.Vector3(parts.room.x - 0.2, 1.6, parts.room.z + 0.6), parts.colour);
        // A copy of what was saved flies to the team's cubby at the front desk.
        const cubby = this.cubbies?.mouthOf(parts.room.team.id);
        if (cubby) this.effects.page(new THREE.Vector3(parts.room.x - 0.2, 1.2, parts.room.z), cubby, 2.4, 1.5);
      }
    }

  }

  /** A hand-off has arrived: the page hops from the coordinator's hands to the lead's desk, and the room brightens. */
  private deliver(team: string, from: THREE.Vector3): void {
    const parts = this.rooms.get(team);
    const lead = parts?.room.desks[0];
    if (!parts || !lead) return;
    this.effects.page(new THREE.Vector3(from.x, 0.7, from.z), new THREE.Vector3(lead.x, 0.55, lead.z + 0.62), 0.9);
    parts.tile.material.emissiveIntensity = 0.5;
  }

  /** Frames one team's room, the reception, or the whole office, clear of the panels that float over the view. */
  focus(team: string | null): void {
    this.cast.watch(team);
    this.courier?.watch(team);
    this.focused = team;
    const room = team ? this.rooms.get(team)?.room : undefined;
    const half = new THREE.Vector3(this.floor.width / 2 + 0.6, 0, this.floor.depth / 2);
    const leftmost = this.floor.lobby ? this.floor.lobby.x0 - WALL - 0.3 : -half.x;
    // A room is framed with its name, which is painted on the floor in front of it. The front
    // desk's name is at the far end of the lobby, so it is framed without.
    const label = room === this.floor.reception ? 0 : 1.5;
    const bounds = room
      ? new THREE.Box3(new THREE.Vector3(room.x - room.width / 2 - 0.3, 0, room.z - room.depth / 2 - 0.2), new THREE.Vector3(room.x + room.width / 2 + 0.3, TALL_WALL + 0.5, room.z + room.depth / 2 + label))
      : new THREE.Box3(new THREE.Vector3(leftmost, -0.4, -half.z - 0.2), new THREE.Vector3(half.x, TALL_WALL + 1.2, half.z + APRON));

    const framed = this.frameBox(bounds);
    if (this.still) {
      this.camera.position.copy(framed.position);
      this.controls.target.copy(framed.target);
      this.glide = null;
    } else {
      this.glide = framed;
    }
  }

  /** Turns the view a step to the left or right, for people who would rather press than drag. */
  turn(direction: -1 | 1): void {
    const target = this.glide?.target ?? this.controls.target;
    const offset = (this.glide?.position ?? this.camera.position).clone().sub(target);
    offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), direction * 0.5);
    const position = target.clone().add(offset);
    if (this.still) this.camera.position.copy(position);
    else this.glide = { position, target: target.clone() };
  }

  resize(): void {
    const canvas = this.renderer.domElement;
    const { clientWidth, clientHeight } = canvas.parentElement ?? canvas;
    this.renderer.setSize(clientWidth, clientHeight, false);
    this.camera.aspect = clientWidth / Math.max(clientHeight, 1);
    this.camera.updateProjectionMatrix();
    const tagHeight = tagHeightFor(clientHeight, this.camera.fov);
    this.tagPixels = tagPixelsFor(clientHeight, this.camera.fov);
    this.cast.setTagHeight(tagHeight);
    this.courier?.setTagHeight(tagHeight);
    // Reframe for the new shape, unless the visitor has taken the camera somewhere themselves.
    if (this.glide) this.focus(this.focused);
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('pointermove', this.onPointerMove);
    this.renderer.domElement.removeEventListener('pointerleave', this.onPointerLeave);
    this.renderer.domElement.removeEventListener('click', this.onClick);
    this.controls.dispose();
    this.renderer.dispose();
  }

  /**
   * Finds where to put the camera so a box fills the free part of the view.
   *
   * The corners of the box are projected through a trial camera; the distance is halved in
   * on until the box just fits, and the aim is nudged until the box sits in the middle of
   * the free area rather than the middle of the window.
   */
  private frameBox(box: THREE.Box3): { position: THREE.Vector3; target: THREE.Vector3 } {
    const free = this.options.freeArea();
    const trial = this.camera.clone();
    const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z));
    const target = box.getCenter(new THREE.Vector3());

    const project = (distance: number) => {
      trial.position.copy(target).addScaledVector(this.viewDirection, distance);
      trial.lookAt(target);
      trial.updateMatrixWorld();
      const seen = new THREE.Box2();
      for (const corner of corners) {
        const p = corner.clone().project(trial);
        seen.expandByPoint(new THREE.Vector2(p.x, p.y));
      }
      return seen;
    };

    let distance = 60;
    for (let pass = 0; pass < 3; pass++) {
      let near = this.controls.minDistance;
      let far = 400;
      for (let i = 0; i < 22; i++) {
        distance = (near + far) / 2;
        const seen = project(distance);
        const fits = seen.max.x - seen.min.x <= free.right - free.left && seen.max.y - seen.min.y <= free.top - free.bottom;
        if (fits) far = distance;
        else near = distance;
      }
      distance = far;

      // Slide the aim across the view so the box is centred in the free area.
      const seen = project(distance);
      const offX = (seen.min.x + seen.max.x) / 2 - (free.left + free.right) / 2;
      const offY = (seen.min.y + seen.max.y) / 2 - (free.bottom + free.top) / 2;
      const halfHeight = distance * Math.tan(THREE.MathUtils.degToRad(trial.fov) / 2);
      const right = new THREE.Vector3().setFromMatrixColumn(trial.matrixWorld, 0);
      const up = new THREE.Vector3().setFromMatrixColumn(trial.matrixWorld, 1);
      target.addScaledVector(right, offX * halfHeight * trial.aspect).addScaledVector(up, offY * halfHeight);
    }
    return { position: target.clone().addScaledVector(this.viewDirection, distance), target };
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

  /**
   * The base the whole office stands on: a thick slab with rounded edges, like a model on a
   * table. It runs under the lobby as well as the rooms.
   */
  private addSlab(): void {
    const left = this.floor.lobby ? this.floor.lobby.x0 - WALL - 0.9 : -this.floor.width / 2 - MARGIN;
    const right = this.floor.width / 2 + MARGIN;
    const slab = new THREE.Mesh(new RoundedBoxGeometry(right - left, 0.7, this.floor.depth + APRON + MARGIN, 6, 0.3), new THREE.MeshStandardMaterial({ color: SLAB, roughness: 0.95 }));
    slab.position.set((left + right) / 2, -0.35, (APRON - MARGIN) / 2);
    slab.receiveShadow = true;
    this.scene.add(slab);
  }

  /** The strip in front of the front row: the company's sign, and somewhere to sit if there is no lobby for that. */
  private addFrontOfHouse(front: number): void {
    const sign = nameSign(this.options.name);
    sign.position.set(this.floor.width / 2 + 0.5, 0, front + APRON - 0.8);
    sign.rotation.y = 0.3;
    this.scene.add(sign);
    if (this.floor.lobby) return;

    const seat = bench();
    seat.position.set(-this.floor.width / 2 - 0.55, 0, front + 0.6);
    seat.rotation.y = Math.PI / 2;
    const greenery = plant(true);
    greenery.position.set(-this.floor.width / 2 - 0.55, 0, front + 1.6);
    this.scene.add(seat, greenery);
  }

  /**
   * Makes each corridor a place of its own: a runner down its middle, where the coordinator
   * walks, and a plant at the end that no doorway opens onto.
   */
  private addCorridors(): void {
    const runner = new THREE.MeshStandardMaterial({ color: '#e4dccb', roughness: 1 });
    const edge = new THREE.MeshStandardMaterial({ color: '#cfc4ae', roughness: 1 });
    const reception = this.floor.reception;
    // The last walkway is the open floor at the front, which has its own furniture.
    this.floor.lanes.slice(0, -1).forEach((z, lane) => {
      // The runner of the reception's corridor starts at the reception.
      const from = reception?.row === lane ? reception.x + reception.width / 2 : -this.floor.width / 2 + 0.45;
      const to = this.floor.width / 2 - 0.45;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(to - from, 0.012, 0.95), runner);
      strip.position.set((from + to) / 2, 0.056, z);
      strip.receiveShadow = true;
      this.scene.add(strip);
      for (const side of [-1, 1]) {
        const line = new THREE.Mesh(new THREE.BoxGeometry(to - from, 0.014, 0.05), edge);
        line.position.set((from + to) / 2, 0.057, z + side * 0.38);
        this.scene.add(line);
      }
      const greenery = plant(true);
      greenery.position.set(this.floor.width / 2 - 0.3, 0.05, z - 0.72);
      this.scene.add(greenery);
    });
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    this.pressedAt = { x: event.clientX, y: event.clientY };
  };

  /**
   * A room answers to being pointed at, which says it can be clicked. Only a mouse or a pen
   * points without pressing, and a room does not answer while the view is being dragged.
   */
  private readonly onPointerMove = (event: PointerEvent): void => {
    const pointing = event.pointerType !== 'touch' && event.buttons === 0;
    this.pointedAt = pointing ? this.roomAt(event) : null;
    this.renderer.domElement.style.cursor = this.pointedAt ? 'pointer' : '';
  };

  private readonly onPointerLeave = (): void => {
    this.pointedAt = null;
    this.renderer.domElement.style.cursor = '';
  };

  private readonly onClick = (event: MouseEvent): void => {
    // The browser also sends a click at the end of a drag. Rotating the view must not select a room.
    if (Math.hypot(event.clientX - this.pressedAt.x, event.clientY - this.pressedAt.y) > 5) return;
    this.options.onSelectTeam(this.roomAt(event));
  };

  /**
   * Lifts any name tag that would cover another. `ease` is how much of the way to its new
   * place a tag moves this frame, from 0 to 1.
   */
  private spreadTags(ease: number): void {
    const canvas = this.renderer.domElement;
    const tags = [...this.cast.tags(), ...(this.courier ? [this.courier.tag] : [])];
    const shown = tags.filter((tag) => tag.visible);
    const at = new THREE.Vector3();
    const boxes = shown.map((tag) => {
      // Where the tag was drawn last frame, which is near enough to where it will be in this one.
      at.setFromMatrixPosition(tag.matrixWorld).project(this.camera);
      const { aspect } = tag.userData as { aspect: number };
      return { x: ((at.x + 1) / 2) * canvas.clientWidth, y: ((1 - at.y) / 2) * canvas.clientHeight, width: aspect * this.tagPixels, height: this.tagPixels };
    });
    const rows = stack(boxes);
    // A sprite's centre is measured in its own heights, so a negative one lifts it that many.
    shown.forEach((tag, i) => (tag.center.y += (-(rows[i] ?? 0) * TAG_ROW - tag.center.y) * ease));
    for (const tag of tags) if (!tag.visible) tag.center.y = 0;
  }

  /**
   * The team whose room is under a point on the screen, if any. A room counts as everything
   * inside its walls, so a tap on a bookcase or on someone's head opens the room as surely as
   * a tap on bare floor, which matters most on a phone, where a room is the width of a thumb.
   */
  private roomAt(event: MouseEvent): string | null {
    const box = this.renderer.domElement.getBoundingClientRect();
    const pointer = new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(pointer, this.camera);
    const entry = new THREE.Vector3();
    let found: string | null = null;
    let nearest = Infinity;
    for (const [team, space] of this.bounds) {
      if (!ray.ray.intersectBox(space, entry)) continue;
      const distance = entry.distanceToSquared(ray.ray.origin);
      if (distance < nearest) {
        nearest = distance;
        found = team;
      }
    }
    return found;
  }

  /**
   * How many times faster than usual the people in the office move. A replay watched at
   * double speed gives each walk half the time, so the walkers have to keep up with it.
   * The camera and the lights keep their own pace.
   */
  setPace(pace: number): void {
    this.pace = pace;
  }

  private readonly tick = (): void => {
    this.frame = requestAnimationFrame(this.tick);
    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), 0.1);
    const moved = dt * this.pace;
    const time = this.timer.getElapsed();
    const still = this.still;

    if (this.glide) {
      const ease = 1 - Math.exp(-dt * 4.5);
      this.camera.position.lerp(this.glide.position, ease);
      this.controls.target.lerp(this.glide.target, ease);
    }

    for (const [team, parts] of this.rooms) {
      const busy = this.state?.busyTeam === team;
      const waiting = this.state?.upNext.includes(team) ?? false;
      if (parts.upNext) {
        parts.upNext.visible = waiting;
        if (waiting && !still) parts.upNext.position.y = parts.upNext.userData['restY'] + Math.sin(time * 2.4) * 0.06;
      }
      const pulse = still ? 0 : Math.sin(time * 2.2) * 0.08;
      const ease = Math.min(1, dt * 6);

      // Pointed at, a room warms over a moment: its floor and lamp brighten a little and the
      // band of colour round it widens. With motion stopped the band stays put and the light
      // changes at once.
      const before = this.warmth.get(team) ?? 0;
      const warm = still ? (this.pointedAt === team ? 1 : 0) : before + ((this.pointedAt === team ? 1 : 0) - before) * Math.min(1, dt * 9);
      this.warmth.set(team, warm);
      const swell = still ? 1 : 1 + warm * 0.03;
      parts.rim.scale.set(swell, 1, swell);

      const material = parts.tile.material;
      material.emissiveIntensity += ((busy ? 0.28 + pulse : 0) + warm * 0.14 - material.emissiveIntensity) * ease;
      // The lamps come up when a team gets to work.
      for (const shade of parts.shades) shade.emissiveIntensity += ((busy ? 1.1 : 0.3) + warm * 0.4 - shade.emissiveIntensity) * ease;
      if (!still) parts.lamp.rotation.z = Math.sin(time * 0.9 + parts.room.x) * 0.035;

      // The furniture joins in while the team is at work, and settles when it stops.
      for (const mover of parts.movers) moveWith(mover, busy && !still, dt, time);
    }

    // A trickle of small squares rises from everyone who is working.
    this.sinceMote += dt;
    if (!still && this.sinceMote > 0.22) {
      this.sinceMote = 0;
      for (const worker of this.cast.working()) {
        const colour = this.rooms.get(worker.team)?.colour;
        if (colour) this.effects.mote(new THREE.Vector3(worker.at.x, 1.55, worker.at.z), colour);
      }
    }

    if (!still) {
      for (const leaves of this.sways) leaves.rotation.z = Math.sin(time * 1.1 + leaves.position.x) * 0.035;
      // Equipment lights flicker out of step with each other.
      this.blinks.forEach((light, i) => (light.visible = Math.sin(time * (2 + (i % 5)) + i * 1.7) > -0.45));
    }
    this.setClocks();

    this.cast.update(this.state, moved, time);
    this.courier?.update(this.state, moved, time);
    this.cat.update(dt, time, still);
    this.effects.update(moved);
    this.spreadTags(still ? 1 : Math.min(1, dt * 12));

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  /**
   * Sets every wall clock to the visitor's own time of day. With reduced motion the minute
   * hand steps once a minute, not continuously, so nothing on screen creeps.
   */
  private setClocks(): void {
    const now = new Date();
    const minutes = now.getMinutes() + (this.still ? 0 : now.getSeconds() / 60);
    const hours = (now.getHours() % 12) + minutes / 60;
    for (const { hour, minute } of this.clockHands) {
      minute.rotation.z = -(minutes / 60) * Math.PI * 2;
      hour.rotation.z = -(hours / 12) * Math.PI * 2;
    }
  }
}

/** The box from a room's floor up to the top of its walls. */
function spaceOver(tile: THREE.Mesh, wallHeight: number): THREE.Box3 {
  const space = new THREE.Box3().setFromObject(tile);
  space.max.y = wallHeight;
  return space;
}

/** Moves one part of a piece of furniture for a frame: on with its work if its room is busy, back to rest if not. */
function moveWith(mover: Mover, busy: boolean, dt: number, time: number): void {
  const { part, kind, phase, rest } = mover;
  switch (kind) {
    case 'spin':
      if (busy) part.rotation.y += dt * 1.3;
      break;
    case 'roll':
      if (busy) part.rotation.z += dt * 4;
      break;
    case 'feed':
      // The page climbs out of the machine, then a new one starts.
      part.position.y = rest + (busy ? ((time * 0.045 + phase) % 0.14) : 0);
      break;
    case 'type': {
      // The line grows from its left-hand end.
      const length = busy ? 0.08 + ((time * 0.8 + phase) % 1) * 0.92 : 0.6;
      part.scale.x = length;
      part.position.x = rest - 0.15 * (1 - length);
      break;
    }
    case 'hop':
      part.position.y = rest + (busy ? Math.max(0, Math.sin(time * 5 + phase)) * 0.05 : 0);
      break;
    case 'shuffle':
      part.rotation.y = rest + (busy ? Math.sin(time * 2.2 + phase) * 0.2 : 0);
      break;
  }
}
