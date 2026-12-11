import * as THREE from 'three';
import { INK } from '../theme.ts';
import { buildCharacter } from './character.ts';
import type { Look } from './character.ts';

/** Figures are built a metre tall and drawn a little larger, so faces read from across the office. */
const FIGURE_SCALE = 1.2;
/** How tall a name tag is drawn, in the units of a sprite that ignores distance: about 29 pixels in a view 900 high. */
const TAG_HEIGHT = 0.0175;
/**
 * The least and most a tag's height may come to on screen, in CSS pixels. A share of the view's
 * height alone leaves names too small to read in the short view a phone gets, and needlessly
 * large on a tall monitor.
 */
const TAG_PIXELS = { least: 17, most: 30 };
/** The height of the floor everyone stands on. */
export const FLOOR = 0.05;

/** A place someone can stand: where it is, how to get there, and which way to face on arrival. */
export interface Station {
  id: string;
  point: THREE.Vector3;
  /** Points to pass through on the way in, in order. Walked in reverse on the way out. */
  approach: THREE.Vector3[];
  facing: number;
}

/** One figure in the office and everything about how it is moving right now. */
export interface Actor {
  /** memberKey(team, name), which is how the office state refers to people. */
  key: string;
  team: string;
  figure: THREE.Group;
  arms: THREE.Object3D[];
  eyes: THREE.Object3D | undefined;
  bubble: THREE.Sprite;
  /** A tag with their name, floating over their head. Hidden until someone decides it is wanted. */
  tag: THREE.Sprite;
  /** The lamp on this person's desk, if they have one. */
  light: THREE.MeshStandardMaterial | undefined;
  home: Station;
  station: Station;
  /** Points still to walk through, nearest first. */
  route: THREE.Vector3[];
  arrived: boolean;
  blink: number;
  wave: number;
  joy: number;
  /** A per-person offset so that figures do not move in unison. */
  phase: number;
}

/** Builds a figure at its home, adds it to the scene, and returns it ready to be moved. */
export function makeActor(scene: THREE.Scene, options: { key: string; team: string; name: string; colour: string; look?: Look; home: Station; light: THREE.MeshStandardMaterial | undefined }): Actor {
  const figure = buildCharacter(options.name, options.colour, options.look);
  figure.scale.multiplyScalar(FIGURE_SCALE);
  figure.position.copy(options.home.point);
  figure.rotation.y = options.home.facing;

  const bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubbleTexture(), transparent: true, depthTest: false }));
  bubble.scale.set(0.5, 0.36, 1);
  bubble.position.set(0.5, 1.2, 0);
  bubble.visible = false;

  const tag = nameTag(options.name);
  tag.position.set(0, 1.1, 0);
  // Figures differ in height and girth, and a tag would be stretched along with its owner.
  tag.scale.set(tag.scale.x / figure.scale.x, tag.scale.y / figure.scale.y, 1);
  tag.visible = false;
  figure.add(bubble, tag);
  scene.add(figure);

  return {
    key: options.key,
    team: options.team,
    figure,
    arms: [figure.getObjectByName('arm-left'), figure.getObjectByName('arm-right')].filter((arm): arm is THREE.Object3D => arm !== undefined),
    eyes: figure.getObjectByName('eyes'),
    bubble,
    tag,
    light: options.light,
    home: options.home,
    station: options.home,
    route: [],
    arrived: true,
    blink: 1 + Math.random() * 4,
    wave: 0,
    joy: 0,
    phase: Math.random() * Math.PI * 2,
  };
}

/** Moves an actor along their route. Returns false once they are standing still. */
export function walk(actor: Actor, speed: number, dt: number, time: number): boolean {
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

/** What someone does while standing in place: celebrate, work, or look about. */
export function rest(actor: Actor, working: boolean, dt: number, time: number): void {
  const { figure } = actor;
  const [leftArm, rightArm] = actor.arms;
  figure.rotation.z = 0;
  let height = FLOOR + Math.sin(time * 1.6 + actor.phase) * 0.008;
  let facing = actor.station.facing;

  if (actor.joy > 0) {
    // A couple of hops with both arms up.
    actor.joy -= dt;
    height = FLOOR + Math.abs(Math.sin(actor.joy * 9)) * 0.3 * Math.min(1, actor.joy);
    if (leftArm) leftArm.rotation.z = -2.5;
    if (rightArm) rightArm.rotation.z = 2.5;
    actor.arms.forEach((arm) => (arm.rotation.x = 0));
  } else if (working) {
    // A quick nod and busy hands.
    height = FLOOR + Math.abs(Math.sin(time * 6 + actor.phase)) * 0.03;
    actor.arms.forEach((arm, i) => {
      arm.rotation.x = -0.9 + Math.sin(time * 14 + i * Math.PI) * 0.35;
      arm.rotation.z = (i === 0 ? -1 : 1) * 0.5;
    });
    actor.bubble.position.y = 1.2 + Math.sin(time * 4) * 0.03;
  } else {
    // Look about a little, and sometimes wave.
    facing += Math.sin(time * 0.6 + actor.phase) * 0.22;
    actor.wave = Math.max(0, actor.wave - dt);
    if (leftArm) leftArm.rotation.set(0, 0, -0.5);
    if (rightArm) rightArm.rotation.set(0, 0, actor.wave > 0 ? 2.3 + Math.sin(time * 13) * 0.35 : 0.5);
  }

  figure.position.y = height;
  figure.rotation.y = turnTowards(figure.rotation.y, facing, dt * 6);
}

/**
 * How tall to draw name tags in a view of this height in CSS pixels, seen through a camera with
 * this field of view in degrees. The answer is in the units of a sprite that ignores distance.
 */
export function tagHeightFor(viewHeight: number, fov: number): number {
  return tagPixelsFor(viewHeight, fov) * unitsPerPixel(viewHeight, fov);
}

/** The same height in CSS pixels. */
export function tagPixelsFor(viewHeight: number, fov: number): number {
  return Math.min(TAG_PIXELS.most, Math.max(TAG_PIXELS.least, TAG_HEIGHT / unitsPerPixel(viewHeight, fov)));
}

function unitsPerPixel(viewHeight: number, fov: number): number {
  return (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2)) / Math.max(viewHeight, 1);
}

/** Draws an actor's name tag at a height from `tagHeightFor`. */
export function sizeTag(actor: Actor, height: number): void {
  const { aspect } = actor.tag.userData as { aspect: number };
  // Figures differ in height and girth, and a tag would be stretched along with its owner.
  actor.tag.scale.set((aspect * height) / actor.figure.scale.x, height / actor.figure.scale.y, 1);
}

/** Blinks now and then. With motion stopped the eyes stay open. */
export function blink(actor: Actor, dt: number, still: boolean): void {
  if (!actor.eyes) return;
  if (still) {
    actor.eyes.scale.y = 1;
    return;
  }
  actor.blink -= dt;
  // Closed for the last tenth of a second of each cycle.
  actor.eyes.scale.y = actor.blink < 0.11 ? 0.12 : 1;
  if (actor.blink <= 0) actor.blink = 2 + Math.random() * 4.5;
}

/** Brings a desk lamp up or down towards on or off. */
export function setLamp(actor: Actor, on: boolean, dt: number): void {
  if (actor.light) actor.light.emissiveIntensity += ((on ? 1.4 : 0) - actor.light.emissiveIntensity) * Math.min(1, dt * 8);
}

/** Turns an angle towards a target by the shortest way round, by at most `amount`. */
export function turnTowards(current: number, target: number, amount: number): number {
  const difference = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + THREE.MathUtils.clamp(difference, -amount, amount);
}

/**
 * A dark pill with the member's name in it. It always faces the viewer and is drawn over
 * walls and furniture, so a name can be read wherever its owner is standing.
 */
function nameTag(name: string): THREE.Sprite {
  const height = 96;
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  const font = '600 54px system-ui, -apple-system, "Segoe UI", sans-serif';
  if (context) context.font = font;
  canvas.width = Math.ceil((context?.measureText(name).width ?? name.length * 30) + 64);
  canvas.height = height;
  if (context) {
    context.fillStyle = INK;
    context.beginPath();
    context.roundRect(0, 0, canvas.width, height, height / 2);
    context.fill();
    context.font = font;
    context.fillStyle = '#ffffff';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(name, canvas.width / 2, height / 2 + 3);
  }
  // Tags are drawn the same size on screen however far away their owner is, so every name is
  // as easy to read as every other. The height is a share of the view's height.
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthTest: false, sizeAttenuation: false }));
  tag.userData = { aspect: canvas.width / height };
  tag.scale.set((canvas.width / height) * TAG_HEIGHT, TAG_HEIGHT, 1);
  // Held by its bottom edge, so a tag sits on its owner's head and never over their face.
  tag.center.set(0.5, 0);
  tag.renderOrder = 10;
  return tag;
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
