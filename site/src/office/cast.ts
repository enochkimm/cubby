import * as THREE from 'three';
import type { Phase } from '../../../src/model/types.ts';
import type { OfficeState } from '../replay/state.ts';
import { memberKey } from '../replay/state.ts';
import { FLOOR, blink, makeActor, rest, setLamp, sizeTag, walk } from './actor.ts';
import type { Actor, Station } from './actor.ts';
import { teamLooks } from './character.ts';
import type { Point, Room } from './layout.ts';
import { routeIn } from './walk.ts';

const STROLL = 1.15;
const HURRY = 2.6;
/** How far apart two people standing about should be, so their figures do not overlap. */
const ELBOW_ROOM = 1;

/** A team member: an actor with the extra places their job takes them. */
interface Member extends Actor {
  huddle: Station;
  /** Only the checker has one: the spot beside the lead's desk, for going over the draft. */
  visit: Station | undefined;
  restless: number;
}

/**
 * The members of the teams, and what they do. What a member does follows from the office state:
 *
 *   their team is not busy    they stand at their place and now and then stroll to the rug
 *   the lead is planning      the whole team gathers on the rug
 *   someone is working        they are at their place, hands going; the lead's lamp is on
 *   the checker is reviewing  the checker walks over to the lead's desk
 *   the team saves its work   everyone jumps
 *
 * Every walk goes round the furniture (walk.ts), so nobody walks through a table. The coordinator is not here: see courier.ts.
 */
export class Cast {
  private readonly members: Member[] = [];
  private atWork: { team: string; at: THREE.Vector3 }[] = [];
  private readonly rooms = new Map<string, Room>();
  private still: boolean;
  /** The team whose room is being looked at closely, if one is. */
  private watched: string | null = null;

  constructor(still: boolean) {
    this.still = still;
  }

  addRoom(scene: THREE.Scene, room: Room, colour: string, deskLights: Map<string, THREE.MeshStandardMaterial>): void {
    this.rooms.set(room.team.id, room);
    const plan = room.scene;
    const rug = plan?.rug ?? room;
    const names = room.team.members.map((m) => m.name);
    const looks = teamLooks(names);

    room.desks.forEach((place, index) => {
      const home: Station = { id: 'home', point: onFloor(place), approach: [], facing: place.facing };

      // The team gathers in a ring, each facing the middle.
      const spot = onFloor(plan?.gather[index] ?? rug);
      const huddle: Station = { id: 'huddle', point: spot, approach: [], facing: Math.atan2(rug.x - spot.x, rug.z - spot.z) };

      const beside = plan?.visit;
      const visit: Station | undefined = place.role === 'checker' && beside ? { id: 'visit', point: onFloor(beside), approach: [], facing: beside.facing } : undefined;

      const actor = makeActor(scene, { key: memberKey(room.team.id, place.member), team: room.team.id, name: place.member, colour, ...optional(looks[names.indexOf(place.member)]), home, light: deskLights.get(place.member) });
      this.members.push({ ...actor, huddle, visit, restless: 2 + Math.random() * 20 });
    });
  }

  setStill(still: boolean): void {
    this.still = still;
  }

  /** Everyone's name tag, shown or not. */
  tags(): THREE.Sprite[] {
    return this.members.map((member) => member.tag);
  }

  /** Sets how tall everyone's name tag is drawn. See `tagHeightFor`. */
  setTagHeight(height: number): void {
    for (const member of this.members) sizeTag(member, height);
  }

  /** Says which team's room is being looked at closely, so its members wear their names. */
  watch(team: string | null): void {
    this.watched = team;
  }

  /** Everyone on a team jumps for a moment. */
  celebrate(team: string): void {
    for (const member of this.members) if (member.team === team) member.joy = 1.5;
  }

  update(state: OfficeState | null, dt: number, time: number): void {
    this.atWork = [];
    // What each busy team is in the middle of, if anything.
    const phases = new Map<string, Phase>();
    for (const member of this.members) {
      const activity = state?.activity[member.key];
      if (activity?.kind === 'working') phases.set(member.team, activity.phase);
    }

    for (const member of this.members) {
      const working = state?.activity[member.key]?.kind === 'working';
      const busy = state?.busyTeam === member.team;
      // Names show for the room being looked at, and for whoever is working wherever they are.
      member.tag.visible = working || this.watched === member.team;

      if (this.still) {
        member.bubble.visible = working;
        if (member.light) member.light.emissiveIntensity = working ? 1.4 : 0;
        blink(member, dt, true);
        continue;
      }

      this.chooseStation(member, busy, phases.get(member.team), dt);
      const moving = walk(member, busy ? HURRY : STROLL, dt, time);
      if (!moving) rest(member, working, dt, time);

      member.bubble.visible = working && !moving;
      if (working && !moving) this.atWork.push({ team: member.team, at: member.figure.position });
      setLamp(member, working && !moving && member.station === member.home, dt);
      blink(member, dt, false);
    }
  }

  /** Sets a member walking to a station from wherever they are, round whatever furniture is in the way. */
  private go(member: Member, station: Station): void {
    if (station.id === member.station.id) return;
    const room = this.rooms.get(member.team);
    const here = member.figure.position;
    member.route = room ? routeIn(room, { x: here.x, z: here.z }, { x: station.point.x, z: station.point.z }).map(onFloor) : [station.point.clone()];
    member.station = station;
    member.arrived = false;
  }

  /** Where everyone who is working at this moment is standing, and which team they are on. */
  working(): { team: string; at: THREE.Vector3 }[] {
    return this.atWork;
  }

  private chooseStation(member: Member, busy: boolean, phase: Phase | undefined, dt: number): void {
    if (busy) {
      if (phase === 'plan') this.go(member, member.huddle);
      else if (phase === 'review' && member.visit) this.go(member, member.visit);
      else this.go(member, member.home);
      return;
    }

    // Not busy: mostly at home. Now and then one of them takes a short stroll and comes back,
    // so a quiet room has someone up and about without looking like a meeting.
    if (!member.arrived) return;
    member.restless -= dt;
    if (member.restless > 0) return;

    if (member.station !== member.home) {
      this.go(member, member.home);
      member.restless = 8 + Math.random() * 16;
      return;
    }
    member.restless = 8 + Math.random() * 16;
    const room = this.rooms.get(member.team);
    if (!room || Math.random() > 0.45) return;
    // Somewhere in the open middle of the room: clear of the furniture, of the checker's place
    // on the right, of the front edge where the coordinator stands, and of anywhere a teammate
    // is or is going.
    const area = room.scene?.stroll;
    if (!area) return;
    const others = this.members.filter((other) => other !== member && other.team === member.team).map((other) => other.station.point);
    for (let attempt = 0; attempt < 6; attempt++) {
      const point = onFloor({ x: area.x0 + Math.random() * (area.x1 - area.x0), z: area.z0 + Math.random() * (area.z1 - area.z0) });
      if (others.some((taken) => taken.distanceTo(point) < ELBOW_ROOM)) continue;
      this.go(member, { id: `stroll-${Math.random()}`, point, approach: [], facing: (Math.random() - 0.5) * 1.2 });
      break;
    }
    if (member.station === member.home) return;
    member.restless = 3 + Math.random() * 4;
    member.wave = Math.random() < 0.5 ? 1.6 : 0;
  }
}

function onFloor(point: Point): THREE.Vector3 {
  return new THREE.Vector3(point.x, FLOOR, point.z);
}

function optional<T>(look: T | undefined): { look: T } | Record<string, never> {
  return look ? { look } : {};
}
