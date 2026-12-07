import * as THREE from 'three';
import type { Phase } from '../../../src/model/types.ts';
import type { OfficeState } from '../replay/state.ts';
import { memberKey } from '../replay/state.ts';
import { FLOOR, blink, makeActor, rest, send, setLamp, walk } from './actor.ts';
import type { Actor, Station } from './actor.ts';
import { teamLooks } from './character.ts';
import type { Room } from './layout.ts';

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
 *   someone is working        they are at their desk, lamp on, hands going
 *   the checker is reviewing  the checker walks over to the lead's desk
 *   the team saves its work   everyone jumps
 *
 * People behind a desk step sideways out of it before going anywhere, so nobody walks
 * through furniture. The coordinator is not here: see courier.ts.
 */
export class Cast {
  private readonly members: Member[] = [];
  private readonly rooms = new Map<string, Room>();
  private still: boolean;
  /** The team whose room is being looked at closely, if one is. */
  private watched: string | null = null;

  constructor(still: boolean) {
    this.still = still;
  }

  addRoom(scene: THREE.Scene, room: Room, colour: string, deskLights: Map<string, THREE.MeshStandardMaterial>): void {
    this.rooms.set(room.team.id, room);
    const rug = new THREE.Vector3(room.x - 0.2, FLOOR, room.z + 0.85);
    const lead = room.desks.find((d) => d.role === 'lead');
    const names = room.team.members.map((m) => m.name);
    const looks = teamLooks(names);

    room.desks.forEach((place, index) => {
      const behindDesk = place.role !== 'checker';
      const home: Station = {
        id: 'home',
        point: new THREE.Vector3(place.x, FLOOR, place.z),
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

      const actor = makeActor(scene, { key: memberKey(room.team.id, place.member), team: room.team.id, name: place.member, colour, ...optional(looks[names.indexOf(place.member)]), home, light: deskLights.get(place.member) });
      this.members.push({ ...actor, huddle, visit, restless: 2 + Math.random() * 20 });
    });
  }

  setStill(still: boolean): void {
    this.still = still;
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
        continue;
      }

      this.chooseStation(member, busy, phases.get(member.team), dt);
      const moving = walk(member, busy ? HURRY : STROLL, dt, time);
      if (!moving) rest(member, working, dt, time);

      member.bubble.visible = working && !moving;
      setLamp(member, working && !moving && member.station === member.home, dt);
      blink(member, dt);
    }
  }

  private chooseStation(member: Member, busy: boolean, phase: Phase | undefined, dt: number): void {
    if (busy) {
      if (phase === 'plan') send(member, member.huddle);
      else if (phase === 'review' && member.visit) send(member, member.visit);
      else send(member, member.home);
      return;
    }

    // Not busy: mostly at home. Now and then one of them takes a short stroll and comes back,
    // so a quiet room has someone up and about without looking like a meeting.
    if (!member.arrived) return;
    member.restless -= dt;
    if (member.restless > 0) return;

    if (member.station !== member.home) {
      send(member, member.home);
      member.restless = 8 + Math.random() * 16;
      return;
    }
    member.restless = 8 + Math.random() * 16;
    const room = this.rooms.get(member.team);
    if (!room || Math.random() > 0.45) return;
    // Somewhere in the open middle of the room: short of the checker's table on the right, of
    // the front edge where the coordinator stands, and of anywhere a teammate is or is going.
    const others = this.members.filter((other) => other !== member && other.team === member.team).map((other) => other.station.point);
    for (let attempt = 0; attempt < 6; attempt++) {
      const point = new THREE.Vector3(room.x - 0.5 + (Math.random() - 0.5) * (room.width - 3.2), FLOOR, room.z + 0.2 + Math.random() * 1.1);
      if (others.some((taken) => taken.distanceTo(point) < ELBOW_ROOM)) continue;
      send(member, { id: `stroll-${Math.random()}`, point, approach: [], facing: (Math.random() - 0.5) * 1.2 });
      break;
    }
    if (member.station === member.home) return;
    member.restless = 3 + Math.random() * 4;
    member.wave = Math.random() < 0.5 ? 1.6 : 0;
  }
}

function optional<T>(look: T | undefined): { look: T } | Record<string, never> {
  return look ? { look } : {};
}
