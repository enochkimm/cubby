import * as THREE from 'three';
import type { Handoff, OfficeState } from '../replay/state.ts';
import { memberKey } from '../replay/state.ts';
import { FLOOR, blink, makeActor, rest, setLamp, sizeTag, walk } from './actor.ts';
import type { Actor } from './actor.ts';
import type { Floor, Room, Stop } from './layout.ts';
import { tripTo } from './paths.ts';
import type { Point } from './paths.ts';

const SPEED = 3.3;
/** Faster, for the walk back to the desk when there is something to write there. */
const HURRY = 5.2;
/** How long the coordinator stays in a room with nothing to do there before stepping back out. */
const LINGER = 2;

/** Where the coordinator is when not at their own desk: at one of a room's ways in, on one side of it or the other. */
interface Place {
  room: Room;
  stop: Stop;
  /** False when waiting on the walkway outside. */
  inside: boolean;
}

/** One trip with paper: collect from a team, then deliver to each team that builds on it. */
interface Errand {
  from: Room;
  to: Room[];
}

export interface CourierOptions {
  floor: Floor;
  /** The coordinator's own place: the reception. */
  room: Room;
  colour: string;
  light: THREE.MeshStandardMaterial | undefined;
  /** Whether the coordinator starts out staying put. It can be changed later with setStill. */
  still: boolean;
  /** Called when a hand-off reaches a room, with where the coordinator is standing. */
  onDeliver: (room: Room, at: THREE.Vector3) => void;
}

/**
 * The coordinator, who has a desk at the reception and no room, and is the one person in the
 * office who goes into other teams' rooms. What they do follows from the office state:
 *
 *   grading a team's work     they walk to that team's room and look it over there
 *   a hand-off                they collect a page from the team that finished and carry it
 *                             down the corridor to each team that builds on it
 *   the guided tour           they carry a page to whichever room the tour is showing
 *   writing the summary       they are back at their own desk, lamp on
 *   nothing to do, mid-job    they step out and wait on the walkway, where the next thing
 *                             to do is never far
 *   no job running            they walk home
 *
 * They decide what to do next only when standing still, so a trip once begun is finished.
 * Hand-offs wait their turn in a queue and none is dropped, even when a recording is played
 * faster than anyone can walk.
 */
export class Courier {
  private readonly actor: Actor;
  private readonly options: CourierOptions;
  private readonly rooms: Map<string, Room>;
  private readonly page: THREE.Mesh;
  private readonly errands: Errand[] = [];
  private seen = 0;
  /** Where the coordinator is standing. Null means at home. */
  private place: Place | null = null;
  private heading: Place | null = null;
  private carrying = false;
  private idle = 0;
  private hurrying = false;
  /** The room the guided tour has asked them to walk to, if it is running. */
  private escorting: Room | null = null;
  /** Whether any room is being looked at closely. */
  private watching = false;
  private still: boolean;

  constructor(scene: THREE.Scene, options: CourierOptions) {
    this.options = options;
    this.still = options.still;
    this.rooms = new Map([...options.floor.rooms, options.room].map((room) => [room.team.id, room]));
    const place = options.room.desks[0];
    const at = new THREE.Vector3(place?.x ?? options.room.x, FLOOR, place?.z ?? options.room.z);
    const name = place?.member ?? '';
    this.actor = makeActor(scene, {
      key: memberKey(options.room.team.id, name),
      team: options.room.team.id,
      name,
      colour: options.colour,
      // The way to and from the desk is worked out per trip, from the reception's own way in.
      home: { id: 'home', point: at, approach: [], facing: place?.facing ?? 0 },
      light: options.light,
    });

    // The page being carried, held out in front. Hidden until there is one.
    this.page = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 0.38), new THREE.MeshStandardMaterial({ color: '#fdfbf6', roughness: 0.9 }));
    this.page.position.set(0, 0.47, 0.4);
    this.page.rotation.x = 0.25;
    this.page.castShadow = true;
    this.page.visible = false;
    this.actor.figure.add(this.page);
  }

  setStill(still: boolean): void {
    this.still = still;
  }

  get tag(): THREE.Sprite {
    return this.actor.tag;
  }

  /** Sets how tall the name tag is drawn. See `tagHeightFor`. */
  setTagHeight(height: number): void {
    sizeTag(this.actor, height);
  }

  /** Says whether a room is being looked at closely, in which case the coordinator wears their name. */
  watch(team: string | null): void {
    this.watching = team !== null;
  }

  /** Sends the coordinator to a team's room, page in hand, for the guided tour. Null lets them go. */
  escort(team: string | null): void {
    this.escorting = (team && this.rooms.get(team)) || null;
  }

  update(state: OfficeState | null, dt: number, time: number): void {
    const { actor } = this;
    const activity = state?.activity[actor.key];
    const working = activity?.kind === 'working';
    // Named whenever they are working or away from their desk, since they are the one figure
    // who turns up in other teams' rooms.
    actor.tag.visible = working || this.watching || this.place !== null || !actor.arrived;

    if (this.still) {
      // Nobody walks: the coordinator stays at their desk, and the hand-offs are in the activity list.
      actor.bubble.visible = working;
      if (actor.light) actor.light.emissiveIntensity = working ? 1.4 : 0;
      return;
    }

    this.collect(state?.handoffs ?? []);

    const moving = walk(actor, this.hurrying ? HURRY : SPEED, dt, time);
    if (!moving) {
      if (this.heading !== this.place) this.place = this.heading;
      rest(actor, working, dt, time);
      const grading = working && activity.phase === 'grade' ? this.rooms.get(state?.busyTeam ?? '') : undefined;
      this.decide(grading, working, state?.status !== 'running', dt);
    }

    const holding = this.carrying || (this.escorting !== null && this.escorting !== this.options.room);
    this.page.visible = holding;
    if (holding) {
      // Both arms out in front, under the page.
      actor.arms.forEach((arm, i) => arm.rotation.set(-1.25, 0, (i === 0 ? -1 : 1) * 0.25));
    }
    actor.bubble.visible = working && !moving;
    setLamp(actor, working && !moving && this.place === null, dt);
    blink(actor, dt, this.still);
  }

  /** Turns hand-offs not yet seen into errands. Several from one team become one trip with several stops. */
  private collect(handoffs: Handoff[]): void {
    // A shorter list means a new run has started.
    if (handoffs.length < this.seen) {
      this.seen = 0;
      this.errands.length = 0;
    }
    for (const handoff of handoffs.slice(this.seen)) {
      const from = this.rooms.get(handoff.from);
      const to = this.rooms.get(handoff.to);
      if (!from || !to) continue;
      const last = this.errands.at(-1);
      if (last?.from === from) last.to.push(to);
      else this.errands.push({ from, to: [to] });
    }
    this.seen = handoffs.length;
  }

  private decide(grading: Room | undefined, working: boolean, quiet: boolean, dt: number): void {
    const errand = this.errands[0];
    const inRoom = this.place?.inside ? this.place.room : undefined;

    if (this.carrying && errand) {
      const next = errand.to[0];
      if (next && inRoom === next) {
        this.options.onDeliver(next, this.actor.figure.position.clone());
        errand.to.shift();
      }
      if (errand.to.length === 0) {
        this.carrying = false;
        this.errands.shift();
      } else if (errand.to[0]) {
        this.goTo(errand.to[0]);
      }
      return;
    }

    if (errand) {
      if (inRoom === errand.from) this.carrying = true;
      else this.goTo(errand.from);
      return;
    }

    if (grading) {
      this.idle = 0;
      if (inRoom !== grading) this.goTo(grading);
      return;
    }

    if (this.escorting && this.escorting !== this.options.room) {
      this.idle = 0;
      if (inRoom !== this.escorting) this.goTo(this.escorting);
      return;
    }

    if (this.place === null) return;
    // Anything else the coordinator does (the summary) is desk work, and so is waiting for a job.
    if (working || quiet) return this.goHome(working);
    this.idle += dt;
    if (this.place.inside && this.idle > LINGER) this.stepOut(this.place);
  }

  private goTo(room: Room): void {
    const { floor, room: own } = this.options;
    if (room === own) return this.goHome();
    const way = own.stops[0];
    if (!way) return;

    if (this.place?.room === room) {
      // Waiting just outside it: step back in.
      this.walkTo([this.place.stop.inside], this.place.stop.facing, { ...this.place, inside: true });
      return;
    }
    const trip = tripTo(floor, this.place?.stop ?? way, room);
    // From the desk: a step out from behind the counter first.
    const leaving = this.place ? [] : [vector(way.inside)];
    this.walkTo(trip.points, trip.facing, { room, stop: trip.stop, inside: true }, leaving);
  }

  private stepOut(place: Place): void {
    // Facing the front of the office, so the wait is not spent staring at a wall.
    this.walkTo([place.stop.outside], 0, { ...place, inside: false });
  }

  private goHome(hurry = false): void {
    const { floor, room: own } = this.options;
    if (!this.place) return;
    this.hurrying = hurry;
    const trip = tripTo(floor, this.place.stop, own);
    this.actor.route = [...trip.points.map(vector), this.actor.home.point.clone()];
    this.actor.station = this.actor.home;
    this.actor.arrived = false;
    this.heading = null;
    this.idle = 0;
  }

  private walkTo(points: Point[], facing: number, heading: Place, first: THREE.Vector3[] = []): void {
    const last = points.at(-1);
    if (!last) return;
    this.actor.route = [...first, ...points.map(vector)];
    this.actor.station = { id: `${heading.room.team.id}-${heading.inside ? 'in' : 'out'}`, point: vector(last), approach: [], facing };
    this.actor.arrived = false;
    this.heading = heading;
    this.idle = 0;
    this.hurrying = false;
  }
}

function vector(point: Point): THREE.Vector3 {
  return new THREE.Vector3(point.x, FLOOR, point.z);
}
