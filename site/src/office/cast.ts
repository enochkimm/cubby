import * as THREE from 'three';
import type { Phase } from '../../../src/model/types.ts';
import type { OfficeState } from '../replay/state.ts';
import { memberKey } from '../replay/state.ts';
import { INK } from '../theme.ts';
import { buildCharacter } from './character.ts';
import type { Desk, Room } from './layout.ts';

/** Figures are built a metre tall and drawn a little larger, so faces read from across the office. */
const FIGURE_SCALE = 1.22;
const FLOOR = 0.05;
const STROLL = 1.15;
const HURRY = 2.6;

/** A place a member can stand: where it is, how to get there, and which way to face on arrival. */
interface Station {
  id: string;
  point: THREE.Vector3;
  /** Points to pass through on the way in, in order. Walked in reverse on the way out. */
  approach: THREE.Vector3[];
  facing: number;
}

interface Actor {
  key: string;
  team: string;
  role: Desk['role'];
  figure: THREE.Group;
  arms: THREE.Object3D[];
  eyes: THREE.Object3D | undefined;
  bubble: THREE.Sprite;
  light: THREE.MeshStandardMaterial | undefined;
  home: Station;
  huddle: Station;
  /** Only the checker has one: the spot beside the lead's desk, for going over the draft. */
  visit: Station | undefined;
  station: Station;
  /** Points still to walk through, nearest first. */
  route: THREE.Vector3[];
  arrived: boolean;
  restless: number;
  blink: number;
  wave: number;
  joy: number;
  /** A per-member offset so that figures do not move in unison. */
  phase: number;
}

/**
 * Everyone in the office, and what they do. What a member does follows from the office state:
 *
 *   their team is not busy    they stand at their place and now and then stroll to the rug
 *   the lead is planning      the whole team gathers on the rug
 *   someone is working        they are at their desk, lamp on, hands going
 *   the checker is reviewing  the checker walks over to the lead's desk
 *   the team saves its work   everyone jumps
 *
 * People behind a desk step sideways out of it before going anywhere, so nobody walks
 * through furniture.
 */
export class Cast {
  private readonly actors: Actor[] = [];
  private readonly rooms = new Map<string, Room>();
  private readonly still: boolean;

  constructor(still: boolean) {
    this.still = still;
  }

  addRoom(scene: THREE.Scene, room: Room, colour: string, deskLights: Map<string, THREE.MeshStandardMaterial>): void {
    this.rooms.set(room.team.id, room);
    const rug = new THREE.Vector3(room.x - 0.2, FLOOR, room.z + 0.85);
    const lead = room.desks.find((d) => d.role === 'lead');

    room.desks.forEach((place, index) => {
      const figure = buildCharacter(place.member, colour);
      figure.scale.multiplyScalar(FIGURE_SCALE);
      figure.position.set(place.x, FLOOR, place.z);
      figure.rotation.y = place.facing;

      const bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubbleTexture(), transparent: true, depthTest: false }));
      bubble.scale.set(0.5, 0.36, 1);
      bubble.position.set(0.3, 1.22, 0);
      bubble.visible = false;
      figure.add(bubble);
      scene.add(figure);

      const at = new THREE.Vector3(place.x, FLOOR, place.z);
      const behindDesk = place.role !== 'checker';
      const home: Station = {
        id: 'home',
        point: at,
        approach: behindDesk ? [new THREE.Vector3(place.x + 0.78, FLOOR, place.z + 1.3), new THREE.Vector3(place.x + 0.78, FLOOR, place.z)] : [],
        facing: place.facing,
      };

      // The team stands in a ring on the rug, each facing the middle.
      const angle = (index / room.desks.length) * Math.PI * 2 + Math.PI / 2;
      const spot = new THREE.Vector3(rug.x + Math.cos(angle) * 0.85, FLOOR, rug.z + Math.sin(angle) * 0.7);
      const huddle: Station = { id: 'huddle', point: spot, approach: [], facing: Math.atan2(rug.x - spot.x, rug.z - spot.z) };

      const visit: Station | undefined =
        place.role === 'checker' && lead
          ? { id: 'visit', point: new THREE.Vector3(lead.x + 0.8, FLOOR, lead.z + 0.15), approach: [new THREE.Vector3(lead.x + 0.8, FLOOR, lead.z + 1.3)], facing: -Math.PI / 2 }
          : undefined;

      this.actors.push({
        key: memberKey(room.team.id, place.member),
        team: room.team.id,
        role: place.role,
        figure,
        arms: [figure.getObjectByName('arm-left'), figure.getObjectByName('arm-right')].filter((arm): arm is THREE.Object3D => arm !== undefined),
        eyes: figure.getObjectByName('eyes'),
        bubble,
        light: deskLights.get(place.member),
        home,
        huddle,
        visit,
        station: home,
        route: [],
        arrived: true,
        restless: 2 + Math.random() * 20,
        blink: 1 + Math.random() * 4,
        wave: 0,
        joy: 0,
        phase: Math.random() * Math.PI * 2,
      });
    });
  }

  /** Everyone on a team jumps for a moment. */
  celebrate(team: string): void {
    for (const actor of this.actors) if (actor.team === team) actor.joy = 1.5;
  }

  update(state: OfficeState | null, dt: number, time: number): void {
    // What each busy team is in the middle of, if anything.
    const phases = new Map<string, Phase>();
    for (const actor of this.actors) {
      const activity = state?.activity[actor.key];
      if (activity?.kind === 'working') phases.set(actor.team, activity.phase);
    }

    for (const actor of this.actors) {
      const working = state?.activity[actor.key]?.kind === 'working';
      const busy = state?.busyTeam === actor.team;

      if (this.still) {
        actor.bubble.visible = working;
        if (actor.light) actor.light.emissiveIntensity = working ? 1.4 : 0;
        continue;
      }

      this.chooseStation(actor, busy, phases.get(actor.team), dt);
      const moving = this.walk(actor, busy ? HURRY : STROLL, dt, time);
      if (!moving) this.rest(actor, working, dt, time);

      actor.bubble.visible = working && !moving;
      const atDesk = working && !moving && actor.station === actor.home;
      if (actor.light) actor.light.emissiveIntensity += ((atDesk ? 1.4 : 0) - actor.light.emissiveIntensity) * Math.min(1, dt * 8);
      this.blink(actor, dt);
    }
  }

  private chooseStation(actor: Actor, busy: boolean, phase: Phase | undefined, dt: number): void {
    if (busy) {
      if (phase === 'plan') this.send(actor, actor.huddle);
      else if (phase === 'review' && actor.visit) this.send(actor, actor.visit);
      else this.send(actor, actor.home);
      return;
    }

    // Not busy: mostly at home. Now and then one of them takes a short stroll and comes back,
    // so a quiet room has someone up and about without looking like a meeting.
    if (!actor.arrived) return;
    actor.restless -= dt;
    if (actor.restless > 0) return;

    if (actor.station !== actor.home) {
      this.send(actor, actor.home);
      actor.restless = 8 + Math.random() * 16;
      return;
    }
    actor.restless = 8 + Math.random() * 16;
    const room = this.rooms.get(actor.team);
    if (!room || Math.random() > 0.45) return;
    // Somewhere in the open front half of the room, short of the checker's table on the right.
    const point = new THREE.Vector3(room.x - 0.5 + (Math.random() - 0.5) * (room.width - 3.2), FLOOR, room.z + 0.3 + Math.random() * 1.4);
    this.send(actor, { id: `stroll-${Math.random()}`, point, approach: [], facing: (Math.random() - 0.5) * 1.2 });
    actor.restless = 3 + Math.random() * 4;
    actor.wave = Math.random() < 0.5 ? 1.6 : 0;
  }

  private send(actor: Actor, station: Station): void {
    if (station.id === actor.station.id) return;
    // Leave by the way in, unless caught part-way, in which case set off from here.
    const out = actor.arrived ? [...actor.station.approach].reverse() : [];
    actor.route = [...out, ...station.approach, station.point].map((p) => p.clone());
    actor.station = station;
    actor.arrived = false;
  }

  /** Moves an actor along their route. Returns false once they are standing still. */
  private walk(actor: Actor, speed: number, dt: number, time: number): boolean {
    const next = actor.route[0];
    if (!next) {
      actor.arrived = true;
      return false;
    }
    const position = actor.figure.position;
    const step = next.clone().sub(position);
    step.y = 0;
    const distance = step.length();
    if (distance < 0.05) {
      actor.route.shift();
      return actor.route.length > 0;
    }
    position.addScaledVector(step.normalize(), Math.min(distance, dt * speed));
    actor.figure.rotation.y = turnTowards(actor.figure.rotation.y, Math.atan2(step.x, step.z), dt * 10);
    // A waddle: a small hop and a side-to-side tilt with each step.
    const stride = time * (speed > 2 ? 13 : 9) + actor.phase;
    position.y = FLOOR + Math.abs(Math.sin(stride)) * 0.045;
    actor.figure.rotation.z = Math.sin(stride) * 0.07;
    return true;
  }

  /** What a member does while standing in place. */
  private rest(actor: Actor, working: boolean, dt: number, time: number): void {
    const { figure } = actor;
    const [leftArm, rightArm] = actor.arms;
    figure.rotation.z = 0;
    let height = FLOOR + Math.sin(time * 1.6 + actor.phase) * 0.008;
    let facing = actor.station.facing;

    if (actor.joy > 0) {
      // Saved: a couple of hops with both arms up.
      actor.joy -= dt;
      height = FLOOR + Math.abs(Math.sin(actor.joy * 9)) * 0.3 * Math.min(1, actor.joy);
      if (leftArm) leftArm.rotation.z = -2.5;
      if (rightArm) rightArm.rotation.z = 2.5;
      actor.arms.forEach((arm) => (arm.rotation.x = 0));
    } else if (working) {
      // Working: a quick nod and busy hands.
      height = FLOOR + Math.abs(Math.sin(time * 6 + actor.phase)) * 0.03;
      actor.arms.forEach((arm, i) => {
        arm.rotation.x = -0.9 + Math.sin(time * 14 + i * Math.PI) * 0.35;
        arm.rotation.z = (i === 0 ? -1 : 1) * 0.5;
      });
      actor.bubble.position.y = 1.22 + Math.sin(time * 4) * 0.03;
    } else {
      // Idle: look about a little, and sometimes wave from the rug.
      facing += Math.sin(time * 0.6 + actor.phase) * 0.22;
      actor.wave = Math.max(0, actor.wave - dt);
      if (leftArm) leftArm.rotation.set(0, 0, -0.5);
      if (rightArm) rightArm.rotation.set(0, 0, actor.wave > 0 ? 2.3 + Math.sin(time * 13) * 0.35 : 0.5);
    }

    figure.position.y = height;
    figure.rotation.y = turnTowards(figure.rotation.y, facing, dt * 6);
  }

  private blink(actor: Actor, dt: number): void {
    if (!actor.eyes) return;
    actor.blink -= dt;
    // Closed for the last tenth of a second of each cycle.
    actor.eyes.scale.y = actor.blink < 0.11 ? 0.12 : 1;
    if (actor.blink <= 0) actor.blink = 2 + Math.random() * 4.5;
  }
}

/** Turns an angle towards a target by the shortest way round, by at most `amount`. */
function turnTowards(current: number, target: number, amount: number): number {
  const difference = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + THREE.MathUtils.clamp(difference, -amount, amount);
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
