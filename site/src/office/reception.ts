import * as THREE from 'three';
import { teamColour } from '../theme.ts';
import type { Room } from './layout.ts';
import { pendantLamp, plant } from './props.ts';
import { floorLabel } from './room.ts';
import type { RoomParts } from './room.ts';
import { deskTopper, pigeonholes, receptionCounter } from './team-decor.ts';

/**
 * Builds the front desk and adds it to the scene: a patch of floor off the end of a
 * corridor, with a counter, the pigeonholes that requests are sorted into, a plant and a
 * lamp. It has no walls, because the coordinator belongs to no one team.
 *
 * It returns the same parts as a room so the scene can light it, frame it and take clicks
 * on it in the same way. There is no pinboard: what the coordinator saves is the summary,
 * which is named in the line under the label.
 */
export function buildReception(scene: THREE.Scene, reception: Room): RoomParts {
  const colour = teamColour(reception.colour, reception.team.kind);
  const back = reception.z - reception.depth / 2;
  const front = reception.z + reception.depth / 2;
  const left = reception.x - reception.width / 2;
  const right = reception.x + reception.width / 2;

  const tile = new THREE.Mesh(
    new THREE.BoxGeometry(reception.width, 0.05, reception.depth),
    new THREE.MeshStandardMaterial({ color: new THREE.Color(colour).lerp(new THREE.Color('#ffffff'), 0.8), emissive: colour, emissiveIntensity: 0, roughness: 0.95 }),
  );
  tile.position.set(reception.x, 0.025, reception.z);
  tile.receiveShadow = true;
  tile.userData = { team: reception.team.id };
  scene.add(tile);

  const rack = pigeonholes(colour);
  rack.scale.setScalar(1.2);
  rack.position.set(reception.x - 0.45, 0.05, back + 0.3);
  const greenery = plant(true);
  greenery.position.set(right - 0.4, 0.05, back + 0.4);
  const small = plant();
  small.position.set(left + 0.35, 0.05, front - 0.4);
  const { lamp, shade } = pendantLamp();
  lamp.position.set(reception.x, 4.3, reception.z + 0.2);
  scene.add(rack, greenery, small, lamp);

  const deskLights = new Map<string, THREE.MeshStandardMaterial>();
  for (const place of reception.desks) {
    const { group, light } = receptionCounter(colour);
    group.position.set(place.x, 0.05, place.z + 0.62);
    const topper = deskTopper('front-desk', colour);
    topper.position.set(0.1, 0.45, -0.14);
    group.add(topper);
    scene.add(group);
    deskLights.set(place.member, light);
  }

  // Wider than the patch of floor, so the name can be read from across the office.
  const label = floorLabel(reception.team.name, 3.3);
  label.mesh.position.set(reception.x + 0.05, 0.012, front + 0.6);
  scene.add(label.mesh);

  return { room: reception, colour, tile, lamp, shades: [shade], deskLights, setCards: () => {}, setCaption: label.setCaption, workCount: 0 };
}
