import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { OfficeState } from '../replay/state.ts';
import { memberKey } from '../replay/state.ts';
import { FLOOR, INK, PAPER, WALL, WOOD, teamColour } from '../theme.ts';
import { buildCharacter } from './character.ts';
import type { Floor, Room } from './layout.ts';

const WALL_HEIGHT = 1.05;

/** Where the camera sits relative to what it looks at: in front, above, and a little to the right. */
const VIEW_DIRECTION = new THREE.Vector3(0.12, 0.7, 0.7).normalize();

interface Actor {
  key: string;
  team: string;
  figure: THREE.Group;
  marker: THREE.Mesh;
  /** The seat this member returns to when there is work to do. */
  home: THREE.Vector3;
  target: THREE.Vector3;
  /** Seconds until an idle member next gets up for a wander. */
  restless: number;
  /** A per-member offset so that figures do not bob in unison. */
  phase: number;
}

export interface OfficeOptions {
  /** True when the visitor has asked for reduced motion: nobody walks, bobs or pulses. */
  still: boolean;
  onSelectTeam: (team: string | null) => void;
}

/**
 * The 3D office. It is built once from the floor plan and after that only reads the office
 * state: who is working and which team is busy. It never looks at events or at the engine.
 */
export class OfficeScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  private readonly controls: OrbitControls;
  private readonly actors: Actor[] = [];
  private readonly roomFloors = new Map<string, THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>>();
  private readonly rooms: Room[];
  private readonly floor: Floor;
  private readonly options: OfficeOptions;
  private readonly timer = new THREE.Timer();
  private state: OfficeState | null = null;
  private pressedAt = { x: 0, y: 0 };
  private frame = 0;

  constructor(canvas: HTMLCanvasElement, floor: Floor, options: OfficeOptions) {
    this.options = options;
    this.rooms = floor.rooms;
    this.floor = floor;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.scene.background = new THREE.Color(PAPER);

    const reach = Math.max(floor.width, floor.depth * 1.6);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enablePan = false;
    this.controls.enableDamping = !options.still;
    this.controls.minDistance = 6;
    this.controls.maxDistance = reach * 3;
    // Keep the camera above the floor and short of straight down, where rooms are hard to read.
    this.controls.minPolarAngle = 0.35;
    this.controls.maxPolarAngle = 1.25;

    this.addLights(reach);
    this.addGround(floor);
    for (const room of floor.rooms) this.addRoom(room);

    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('click', this.onClick);
    this.resize();
    this.focus(null);
    this.frame = requestAnimationFrame(this.tick);
  }

  setState(state: OfficeState): void {
    this.state = state;
  }

  /** Moves the camera to look at one team's room, or back to the whole office. */
  focus(team: string | null): void {
    const room = this.rooms.find((r) => r.team.id === team);
    this.controls.target.set(room?.x ?? 0, 0.5, room?.z ?? 0);
    const distance = this.distanceToFit(room ? room.width : this.floor.width, room ? room.depth : this.floor.depth);
    this.camera.position.copy(this.controls.target).addScaledVector(VIEW_DIRECTION, distance);
  }

  /** How far back the camera must be for an area of the floor to fit, whatever the shape of the window. */
  private distanceToFit(width: number, depth: number): number {
    const vertical = THREE.MathUtils.degToRad(this.camera.fov) / 2;
    const horizontal = Math.atan(Math.tan(vertical) * this.camera.aspect);
    const margin = 1.2;
    return Math.max((width / 2 / Math.tan(horizontal)) * margin, (depth / 2 / Math.tan(vertical)) * margin * 1.3, this.controls.minDistance);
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

  private addLights(reach: number): void {
    this.scene.add(new THREE.HemisphereLight('#fffaf0', '#cdbfa8', 1.5));
    const sun = new THREE.DirectionalLight('#fff3dd', 1.8);
    sun.position.set(reach * 0.5, reach, reach * 0.4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const shadow = sun.shadow.camera;
    shadow.left = shadow.bottom = -reach;
    shadow.right = shadow.top = reach;
    shadow.far = reach * 4;
    this.scene.add(sun);
  }

  private addGround(floor: Floor): void {
    const ground = new THREE.Mesh(
      new THREE.BoxGeometry(floor.width + 3, 0.2, floor.depth + 3),
      new THREE.MeshStandardMaterial({ color: FLOOR, roughness: 1 }),
    );
    ground.position.y = -0.1;
    ground.receiveShadow = true;
    this.scene.add(ground);
  }

  private addRoom(room: Room): void {
    const colour = teamColour(room.colour);

    // The floor of a room carries its team colour, and brightens while the team is busy.
    const tile = new THREE.Mesh(
      new THREE.BoxGeometry(room.width, 0.06, room.depth),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(colour).lerp(new THREE.Color(WALL), 0.72), emissive: colour, emissiveIntensity: 0, roughness: 0.95 }),
    );
    tile.position.set(room.x, 0.03, room.z);
    tile.receiveShadow = true;
    tile.userData = { team: room.team.id };
    this.scene.add(tile);
    this.roomFloors.set(room.team.id, tile);

    // Two half-height walls, at the back and on the left: enough to read as a room, low
    // enough not to hide the people in the row behind.
    const wallMaterial = new THREE.MeshStandardMaterial({ color: WALL, roughness: 1 });
    const back = new THREE.Mesh(new THREE.BoxGeometry(room.width, WALL_HEIGHT, 0.12), wallMaterial);
    back.position.set(room.x, WALL_HEIGHT / 2, room.z - room.depth / 2);
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.12, WALL_HEIGHT, room.depth), wallMaterial);
    side.position.set(room.x - room.width / 2, WALL_HEIGHT / 2, room.z);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(room.width, 0.1, 0.14), new THREE.MeshStandardMaterial({ color: colour, roughness: 0.9 }));
    stripe.position.set(room.x, WALL_HEIGHT, room.z - room.depth / 2);
    for (const wall of [back, side]) wall.castShadow = wall.receiveShadow = true;
    this.scene.add(back, side, stripe, nameplate(room.team.name, room.x, room.z - room.depth / 2 + 0.08));

    for (const desk of room.desks) {
      const facing = desk.role === 'checker' ? Math.PI : 0;
      const table = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.6), new THREE.MeshStandardMaterial({ color: WOOD, roughness: 0.8 }));
      table.position.set(desk.x, 0.62, desk.z + (desk.role === 'checker' ? -0.55 : 0.55));
      table.castShadow = table.receiveShadow = true;
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 0.06), new THREE.MeshStandardMaterial({ color: WOOD, roughness: 0.9 }));
      leg.position.set(table.position.x, 0.3, table.position.z);
      this.scene.add(table, leg);

      const figure = buildCharacter(desk.member, colour);
      figure.position.set(desk.x, 0, desk.z);
      figure.rotation.y = facing;

      // A small light above the head that shows while the member is working.
      const marker = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), new THREE.MeshBasicMaterial({ color: colour }));
      marker.position.y = 1.4;
      marker.visible = false;
      figure.add(marker);
      this.scene.add(figure);

      const home = new THREE.Vector3(desk.x, 0, desk.z);
      this.actors.push({
        key: memberKey(room.team.id, desk.member),
        team: room.team.id,
        figure,
        marker,
        home,
        target: home.clone(),
        restless: 4 + Math.random() * 10,
        phase: Math.random() * Math.PI * 2,
      });
    }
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
    const hit = ray.intersectObjects([...this.roomFloors.values()])[0];
    this.options.onSelectTeam((hit?.object.userData as { team?: string } | undefined)?.team ?? null);
  };

  private readonly tick = (): void => {
    this.frame = requestAnimationFrame(this.tick);
    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), 0.1);
    const time = this.timer.getElapsed();
    const still = this.options.still;

    for (const [team, tile] of this.roomFloors) {
      const busy = this.state?.busyTeam === team;
      const glow = busy ? (still ? 0.42 : 0.38 + Math.sin(time * 2.2) * 0.1) : 0;
      tile.material.emissiveIntensity += (glow - tile.material.emissiveIntensity) * Math.min(1, dt * 6);
    }

    for (const actor of this.actors) {
      const working = this.state?.activity[actor.key]?.kind === 'working';
      const teamBusy = this.state?.busyTeam === actor.team;
      actor.marker.visible = working;

      if (still) {
        actor.figure.position.copy(actor.home);
        continue;
      }

      // Anyone on the busy team stays at their desk. Everyone else gets up now and then.
      if (working || teamBusy) {
        actor.target.copy(actor.home);
      } else {
        actor.restless -= dt;
        if (actor.restless <= 0) {
          const room = this.rooms.find((r) => r.team.id === actor.team);
          const away = actor.target.distanceTo(actor.home) > 0.1;
          if (away || !room) actor.target.copy(actor.home);
          else actor.target.set(room.x + (Math.random() - 0.5) * (room.width - 2), 0, room.z + (Math.random() - 0.5) * 1.2);
          actor.restless = 5 + Math.random() * 9;
        }
      }

      const toTarget = actor.target.clone().sub(actor.figure.position);
      const distance = toTarget.length();
      if (distance > 0.03) {
        const step = Math.min(distance, dt * 1.1);
        actor.figure.position.addScaledVector(toTarget.normalize(), step);
        actor.figure.rotation.y = Math.atan2(toTarget.x, toTarget.z);
        actor.figure.position.y = Math.abs(Math.sin(time * 9 + actor.phase)) * 0.05;
      } else {
        // At rest: a slow breath when idle, a quicker nod when working.
        actor.figure.position.y = working ? Math.abs(Math.sin(time * 7 + actor.phase)) * 0.035 : Math.sin(time * 1.6 + actor.phase) * 0.008;
        if (working) actor.marker.position.y = 1.4 + Math.sin(time * 5) * 0.04;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };
}

/** A team's name, drawn on a small sign above the back wall. */
function nameplate(text: string, x: number, z: number): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const context = canvas.getContext('2d');
  if (context) {
    context.font = '600 52px system-ui, sans-serif';
    context.fillStyle = INK;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(text, 256, 50);
  }
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true }));
  sprite.scale.set(4, 0.75, 1);
  sprite.position.set(x, WALL_HEIGHT + 0.55, z);
  return sprite;
}
