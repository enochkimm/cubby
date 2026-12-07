import * as THREE from 'three';

const SKIN = ['#f1d3b8', '#e3b48f', '#c98f66', '#a8704a', '#7c4f33', '#5a3a26'];
const HAIR = ['#2b2320', '#4a342a', '#7a5236', '#b98a4e', '#8d8d93', '#c9553d', '#2f3d55'];
const HAIR_STYLES = ['cap', 'bun', 'bob', 'short'] as const;

export interface Look {
  skin: string;
  hair: string;
  hairStyle: (typeof HAIR_STYLES)[number];
  glasses: boolean;
  /** How much lighter or darker than the team colour this member's top is. */
  shade: number;
}

/**
 * A member's look, worked out from their name. The same name always gives the same look, so
 * a character is recognisable across visits without storing anything, and two members of one
 * team differ even though they share the team's colour.
 */
export function lookFor(name: string): Look {
  let hash = 2166136261;
  for (const char of name) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  const pick = <T>(list: readonly T[], shift: number): T => list[(hash >>> shift) % list.length] as T;
  return {
    skin: pick(SKIN, 0),
    hair: pick(HAIR, 5),
    hairStyle: pick(HAIR_STYLES, 11),
    glasses: ((hash >>> 17) & 3) === 0,
    shade: (((hash >>> 20) % 5) - 2) * 0.06,
  };
}

/** Builds a small figure from primitives: a capsule body, a round head, hair, eyes. About 1.1 m tall. */
export function buildCharacter(name: string, colour: string): THREE.Group {
  const look = lookFor(name);
  const figure = new THREE.Group();
  figure.name = name;

  const top = new THREE.Color(colour).offsetHSL(0, 0, look.shade);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.34, 6, 14), new THREE.MeshStandardMaterial({ color: top, roughness: 0.85 }));
  body.position.y = 0.42;
  body.castShadow = true;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 20, 16), new THREE.MeshStandardMaterial({ color: look.skin, roughness: 0.8 }));
  head.position.y = 0.92;
  head.castShadow = true;

  const hairMaterial = new THREE.MeshStandardMaterial({ color: look.hair, roughness: 0.9 });
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.225, 20, 12, 0, Math.PI * 2, 0, look.hairStyle === 'short' ? 1.1 : 1.45), hairMaterial);
  hair.position.y = 0.94;
  hair.rotation.x = -0.25;
  figure.add(body, head, hair);

  if (look.hairStyle === 'bun') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), hairMaterial);
    bun.position.set(0, 1.16, -0.08);
    figure.add(bun);
  }
  if (look.hairStyle === 'bob') {
    const back = new THREE.Mesh(new THREE.SphereGeometry(0.23, 16, 12, 0, Math.PI), hairMaterial);
    back.position.set(0, 0.88, -0.02);
    back.rotation.y = Math.PI;
    figure.add(back);
  }

  const eyeMaterial = new THREE.MeshBasicMaterial({ color: '#1e1b1a' });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), eyeMaterial);
    eye.position.set(side * 0.075, 0.93, 0.195);
    figure.add(eye);
    if (look.glasses) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.008, 6, 18), eyeMaterial);
      rim.position.set(side * 0.075, 0.93, 0.2);
      figure.add(rim);
    }
  }
  return figure;
}
