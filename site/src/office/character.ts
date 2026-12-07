import * as THREE from 'three';

/**
 * The people of a cubby office: small, soft, white, egg-shaped figures in a cap.
 *
 * The cap carries the team colour, so a glance at a room tells you whose it is. Everyone is
 * the same white, so what tells two people apart is everything else: how the cap sits, their
 * hair, their eyes, and what they wear. All of it is worked out from the member's name, so
 * the same name always gives the same figure and nothing about a figure has to be stored.
 * There are enough combinations that a face also works as a small profile picture.
 */

const BODY = '#fbfaf6';
const HAIR = ['#2b2320', '#4a342a', '#7a5236', '#b98a4e', '#8d8d93', '#c9553d'];
const CHEEKS = ['#e9907c', '#e7a0a8', '#e8a56b', '#d98a8a'];
const ACCENTS = ['#c9553d', '#d2a64a', '#4f6d8f', '#86a47f', '#8a6f9a'];
const CAP_STYLES = ['forward', 'back', 'tilted', 'up'] as const;
const HAIR_STYLES = ['fringe', 'bunches', 'bob', 'tuft', 'none'] as const;
const EYES = ['dot', 'wide', 'happy'] as const;
const EXTRAS = ['none', 'round-glasses', 'scarf', 'square-glasses', 'bow', 'headphones', 'freckles'] as const;

export interface Look {
  cap: (typeof CAP_STYLES)[number];
  hairStyle: (typeof HAIR_STYLES)[number];
  hair: string;
  eyes: (typeof EYES)[number];
  extra: (typeof EXTRAS)[number];
  /** The colour of a scarf or bow. */
  accent: string;
  cheeks: string;
  /** A little taller or shorter than average, so a row of figures is not uniform. */
  height: number;
  /** A little rounder or slimmer than average. */
  girth: number;
}

/** FNV-1a: a small, well-spread hash, so similar names still get different figures. */
function hashOf(text: string): number {
  let hash = 2166136261;
  for (const char of text) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  return hash;
}

export function lookFor(name: string): Look {
  // Two hashes, so there are enough independent bits for every feature.
  const first = hashOf(name);
  const second = hashOf(`${name}/look`);
  const pick = <T>(list: readonly T[], hash: number, shift: number): T => list[(hash >>> shift) % list.length] as T;
  return {
    cap: pick(CAP_STYLES, first, 11),
    hairStyle: pick(HAIR_STYLES, second, 3),
    hair: pick(HAIR, first, 0),
    eyes: pick(EYES, second, 9),
    extra: pick(EXTRAS, second, 14),
    accent: pick(ACCENTS, second, 20),
    cheeks: pick(CHEEKS, first, 6),
    height: 0.9 + ((first >>> 21) % 5) * 0.045,
    girth: 0.94 + ((first >>> 25) % 4) * 0.045,
  };
}

/**
 * The looks for one team, in the order its members are listed. Each starts from the look
 * the member's own name gives. Where that would repeat a teammate's hair style or what they
 * wear, it moves on to the next one nobody on the team has yet, so the people who stand in
 * a room together are never easily confused.
 */
export function teamLooks(names: string[]): Look[] {
  const looks: Look[] = [];
  for (const name of names) {
    const look = lookFor(name);
    const unused = <T>(list: readonly T[], wanted: T, taken: T[]): T => {
      const start = list.indexOf(wanted);
      for (let step = 0; step < list.length; step++) {
        const option = list[(start + step) % list.length] as T;
        if (!taken.includes(option)) return option;
      }
      return wanted;
    };
    look.hairStyle = unused(HAIR_STYLES, look.hairStyle, looks.map((l) => l.hairStyle));
    look.extra = unused(EXTRAS, look.extra, looks.map((l) => l.extra));
    looks.push(look);
  }
  return looks;
}

/** The parts of a look that show in a face, as one string. Two people with the same one look alike. */
export function faceOf(look: Look): string {
  return [look.cap, look.hairStyle, look.hairStyle === 'none' ? '' : look.hair, look.eyes, look.extra].join('/');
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
 * Builds one figure, about a metre tall, facing +z and standing on y = 0. Pass the look
 * from `teamLooks` for a member of a team; left out, the name alone decides it.
 * The parts that move are named so the scene can animate them: "arm-left", "arm-right" and
 * "eyes" (which is squashed flat for a moment to blink).
 */
export function buildCharacter(name: string, teamColour: string, look: Look = lookFor(name)): THREE.Group {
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

  figure.add(face(look), cap(look, teamColour), hair(look));
  if (look.extra === 'headphones') figure.add(headphones(teamColour));
  if (look.extra === 'scarf') figure.add(scarf(look.accent));
  if (look.extra === 'bow') figure.add(bow(look.accent));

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
    const x = side * 0.105;
    if (look.eyes === 'happy') {
      // Closed in a smile: the upper half of a thin ring.
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.011, 6, 14, Math.PI), DARK);
      arc.position.set(x, -0.012, surface + 0.002);
      eyes.add(arc);
    } else {
      const size = look.eyes === 'wide' ? 0.045 : 0.034;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(size, 12, 10), DARK);
      eye.position.set(x, 0, surface - 0.012);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(size * 0.33, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
      glint.position.set(x + size * 0.35, size * 0.4, surface - 0.012 + size * 0.88);
      eyes.add(eye, glint);
    }

    const cheek = new THREE.Mesh(new THREE.CircleGeometry(0.042, 16), new THREE.MeshBasicMaterial({ color: look.cheeks, transparent: true, opacity: 0.5 }));
    cheek.position.set(side * 0.2, eyeHeight - 0.075, surface - 0.03);
    cheek.rotation.y = side * 0.55;
    group.add(cheek);

    if (look.extra === 'round-glasses') {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.009, 8, 22), DARK);
      rim.position.set(x, eyeHeight, surface + 0.012);
      group.add(rim);
    }
    if (look.extra === 'square-glasses') {
      // A ring with four sides, turned to sit flat.
      const rim = new THREE.Mesh(new THREE.RingGeometry(0.066, 0.084, 4), new THREE.MeshBasicMaterial({ color: '#2a2422', side: THREE.DoubleSide }));
      rim.position.set(x, eyeHeight, surface + 0.02);
      rim.rotation.z = Math.PI / 4;
      group.add(rim);
    }
    if (look.extra === 'freckles') {
      for (const [dx, dy] of [[0, 0], [0.028, 0.016], [-0.026, 0.014]] as const) {
        const freckle = new THREE.Mesh(new THREE.CircleGeometry(0.008, 8), new THREE.MeshBasicMaterial({ color: '#b07a5c' }));
        freckle.position.set(side * (0.19 + dx), eyeHeight - 0.07 + dy, surface - 0.022);
        freckle.rotation.y = side * 0.5;
        group.add(freckle);
      }
    }
  }
  if (look.extra === 'round-glasses' || look.extra === 'square-glasses') {
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.01, 0.01), DARK);
    bridge.position.set(0, eyeHeight + 0.005, surface + 0.02);
    group.add(bridge);
  }

  // A small smile: the lower half of a thin ring.
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.008, 6, 14, Math.PI), DARK);
  smile.position.set(0, eyeHeight - 0.075, surface + 0.004);
  smile.rotation.z = Math.PI;
  group.add(smile);
  return group;
}

/** Hair that shows around the cap. */
function hair(look: Look): THREE.Group {
  const group = new THREE.Group();
  const strands = new THREE.MeshStandardMaterial({ color: look.hair, roughness: 0.95 });
  const rim = 0.69;
  const radius = bodyRadiusAt(rim - 0.06);
  const puff = (r: number, x: number, y: number, z: number, squash: [number, number, number] = [1, 1, 1]) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), strands);
    mesh.position.set(x, y, z);
    mesh.scale.set(...squash);
    mesh.castShadow = true;
    group.add(mesh);
  };

  switch (look.hairStyle) {
    case 'fringe':
      // Three locks on the forehead, under the brim.
      for (const x of [-0.11, 0, 0.11]) puff(0.07, x, rim - 0.035, radius - 0.035 - Math.abs(x) * 0.25, [1, 0.75, 0.6]);
      break;
    case 'bunches':
      for (const side of [-1, 1]) puff(0.095, side * (radius + 0.05), rim - 0.1, -0.03, [0.9, 1, 0.9]);
      break;
    case 'bob': {
      // A band of hair round the back and sides, open at the face.
      const band = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.005, 0.06, 8, 26, Math.PI * 1.25), strands);
      band.rotation.set(Math.PI / 2, 0, Math.PI / 2 + Math.PI * 0.375);
      band.position.y = rim - 0.07;
      band.scale.z = 1.5;
      band.castShadow = true;
      group.add(band);
      break;
    }
    case 'tuft':
      puff(0.075, 0, rim - 0.02, look.cap === 'back' ? radius + 0.005 : -(radius + 0.005), [1.5, 0.7, 0.9]);
      break;
    case 'none':
      break;
  }
  return group;
}

function scarf(colour: string): THREE.Group {
  const group = new THREE.Group();
  const wool = new THREE.MeshStandardMaterial({ color: colour, roughness: 1 });
  const height = 0.3;
  const wrap = new THREE.Mesh(new THREE.TorusGeometry(bodyRadiusAt(height) + 0.012, 0.045, 8, 28), wool);
  wrap.rotation.x = Math.PI / 2;
  wrap.position.y = height + 0.06;
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.2, 0.035), wool);
  tail.position.set(0.14, height - 0.04, bodyRadiusAt(height - 0.08) + 0.03);
  tail.rotation.z = -0.15;
  wrap.castShadow = tail.castShadow = true;
  group.add(wrap, tail);
  return group;
}

function bow(colour: string): THREE.Group {
  const group = new THREE.Group();
  const silk = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.7 });
  const height = 0.31;
  const front = bodyRadiusAt(height - 0.06) + 0.03;
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.09, 10), silk);
    wing.rotation.z = side * (Math.PI / 2);
    wing.position.set(side * 0.05, height, front);
    group.add(wing);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), silk);
  knot.position.set(0, height, front + 0.005);
  group.add(knot);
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
