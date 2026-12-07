import * as THREE from 'three';

/**
 * The people of a cubby office: small, soft, white, egg-shaped figures in a cap.
 *
 * The cap carries the team colour, so a glance at a room tells you whose it is. Everyone is
 * the same white, so what tells two teammates apart is everything else: how the cap sits,
 * glasses, headphones, a tuft of hair, the colour of the cheeks, and build. All of it is
 * worked out from the member's name, so the same name always gives the same figure and
 * nothing about a figure has to be stored.
 */

const BODY = '#fbfaf6';
const HAIR = ['#2b2320', '#4a342a', '#7a5236', '#b98a4e', '#8d8d93', '#c9553d'];
const CHEEKS = ['#e9907c', '#e7a0a8', '#e8a56b', '#d98a8a'];
const CAP_STYLES = ['forward', 'back', 'tilted', 'up'] as const;
const EXTRAS = ['none', 'glasses', 'headphones', 'tuft', 'glasses', 'tuft', 'none'] as const;

export interface Look {
  hair: string;
  cheeks: string;
  cap: (typeof CAP_STYLES)[number];
  extra: (typeof EXTRAS)[number];
  /** A little taller or shorter than average, so a row of figures is not uniform. */
  height: number;
  /** A little rounder or slimmer than average. */
  girth: number;
}

export function lookFor(name: string): Look {
  // FNV-1a: a small, well-spread hash, so similar names still get different figures.
  let hash = 2166136261;
  for (const char of name) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  const pick = <T>(list: readonly T[], shift: number): T => list[(hash >>> shift) % list.length] as T;
  return {
    hair: pick(HAIR, 0),
    cheeks: pick(CHEEKS, 6),
    cap: pick(CAP_STYLES, 11),
    extra: pick(EXTRAS, 15),
    height: 0.9 + ((hash >>> 21) % 5) * 0.045,
    girth: 0.94 + ((hash >>> 25) % 4) * 0.045,
  };
}

const BODY_HEIGHT = 0.82;
const BODY_RADIUS = 0.36;

/** How wide the body is at a given height: an egg standing on its broad end. */
function bodyRadiusAt(y: number): number {
  const t = THREE.MathUtils.clamp(y / BODY_HEIGHT, 0, 1);
  return BODY_RADIUS * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.72)), 0.62);
}

const DARK = new THREE.MeshBasicMaterial({ color: '#2a2422' });

/**
 * Builds one figure, about a metre tall, facing +z and standing on y = 0.
 * The parts that move are named so the scene can animate them: "arm-left", "arm-right" and
 * "eyes" (which is squashed flat for a moment to blink).
 */
export function buildCharacter(name: string, teamColour: string): THREE.Group {
  const look = lookFor(name);
  const figure = new THREE.Group();
  figure.name = name;

  const skin = new THREE.MeshStandardMaterial({ color: BODY, roughness: 0.7 });
  const profile = Array.from({ length: 26 }, (_, i) => {
    const y = (i / 25) * BODY_HEIGHT;
    return new THREE.Vector2(bodyRadiusAt(y), y);
  });
  const body = new THREE.Mesh(new THREE.LatheGeometry(profile, 36), skin);
  body.position.y = 0.06;
  body.castShadow = true;
  figure.add(body);

  // Feet and arms: small rounded nubs.
  const shoe = new THREE.MeshStandardMaterial({ color: '#d9d4c8', roughness: 0.9 });
  for (const side of [-1, 1]) {
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), shoe);
    foot.scale.set(1, 0.55, 1.3);
    foot.position.set(side * 0.15, 0.05, 0.06);
    foot.castShadow = true;

    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.1, 4, 10), skin);
    arm.name = side < 0 ? 'arm-left' : 'arm-right';
    arm.position.set(side * (bodyRadiusAt(0.34) + 0.02), 0.4, 0.04);
    arm.rotation.z = side * 0.5;
    arm.castShadow = true;
    figure.add(foot, arm);
  }

  figure.add(face(look), cap(look, teamColour));
  if (look.extra === 'headphones') figure.add(headphones(teamColour));

  figure.scale.set(look.height * look.girth, look.height, look.height * look.girth);
  return figure;
}

function face(look: Look): THREE.Group {
  const group = new THREE.Group();
  const eyeHeight = 0.46;
  const surface = bodyRadiusAt(eyeHeight - 0.06);

  // The eyes sit in a group of their own at eye height, so scaling it in y closes them.
  const eyes = new THREE.Group();
  eyes.name = 'eyes';
  eyes.position.y = eyeHeight;
  group.add(eyes);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 10), DARK);
    eye.position.set(side * 0.105, 0, surface - 0.012);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    glint.position.set(side * 0.105 + 0.012, 0.013, surface + 0.018);
    eyes.add(eye, glint);

    const cheek = new THREE.Mesh(new THREE.CircleGeometry(0.042, 16), new THREE.MeshBasicMaterial({ color: look.cheeks, transparent: true, opacity: 0.5 }));
    cheek.position.set(side * 0.2, eyeHeight - 0.075, surface - 0.03);
    cheek.rotation.y = side * 0.55;
    group.add(cheek);

    if (look.extra === 'glasses') {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.009, 8, 22), DARK);
      rim.position.set(side * 0.105, eyeHeight, surface + 0.012);
      group.add(rim);
    }
  }

  // A small smile: the lower half of a thin ring.
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.008, 6, 14, Math.PI), DARK);
  smile.position.set(0, eyeHeight - 0.075, surface + 0.004);
  smile.rotation.z = Math.PI;
  group.add(smile);
  return group;
}

function cap(look: Look, teamColour: string): THREE.Group {
  const group = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color: teamColour, roughness: 0.9 });
  const rimHeight = 0.69;
  const radius = bodyRadiusAt(rimHeight - 0.06) + 0.035;

  const crown = new THREE.Mesh(new THREE.SphereGeometry(radius, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), cloth);
  crown.scale.y = 0.92;
  crown.castShadow = true;

  const brim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.8, radius * 0.8, 0.03, 26, 1, false, -Math.PI / 2, Math.PI), cloth);
  brim.scale.z = 0.95;
  brim.position.set(0, 0.012, radius * 0.55);
  // Tipped up a little, so the brim shades the eyes without hiding them from above.
  brim.rotation.x = -0.22;
  brim.castShadow = true;

  const button = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshStandardMaterial({ color: new THREE.Color(teamColour).offsetHSL(0, 0, 0.16), roughness: 0.9 }));
  button.position.y = radius * 0.92;

  group.add(crown, brim, button);
  group.position.y = rimHeight;

  // The same cap, worn four ways.
  if (look.cap === 'back') group.rotation.y = Math.PI;
  if (look.cap === 'tilted') group.rotation.set(0, 0.5, -0.12);
  if (look.cap === 'up') brim.rotation.x = -0.6;

  if (look.extra === 'tuft') {
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), new THREE.MeshStandardMaterial({ color: look.hair, roughness: 0.95 }));
    tuft.scale.set(1.5, 0.7, 0.9);
    tuft.position.set(0, -0.02, look.cap === 'back' ? radius - 0.03 : -(radius - 0.03));
    group.add(tuft);
  }
  return group;
}

function headphones(teamColour: string): THREE.Group {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color: '#3a3d47', roughness: 0.6 });
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.018, 8, 26, Math.PI), material);
  band.position.y = 0.62;
  for (const side of [-1, 1]) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 16), material);
    cup.rotation.z = Math.PI / 2;
    cup.position.set(side * 0.34, 0.6, 0);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.056, 14), new THREE.MeshStandardMaterial({ color: teamColour, roughness: 0.8 }));
    pad.rotation.z = Math.PI / 2;
    pad.position.copy(cup.position);
    group.add(cup, pad);
  }
  group.add(band);
  return group;
}
