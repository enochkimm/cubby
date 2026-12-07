import * as THREE from 'three';
import type { Company } from '../../../src/company/types.ts';
import { memberKey } from '../replay/state.ts';
import { teamColour } from '../theme.ts';
import { buildCharacter, teamLooks } from './character.ts';

const SIZE = 144;

/**
 * Draws a small picture of every member's face, from the same figure that stands in the
 * office, so a person looks the same in a list as they do at their desk. Returns image data
 * keyed by memberKey(team, name).
 *
 * The pictures are drawn once, on a throwaway canvas that is released straight afterwards.
 * If the browser cannot give a second drawing context, the result is empty and the page
 * shows names without pictures.
 */
export function drawPortraits(company: Company): Record<string, string> {
  const portraits: Record<string, string> = {};
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    return portraits;
  }
  renderer.setSize(SIZE, SIZE, false);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#ffffff', '#e6dfd2', 2.1));
  const key = new THREE.DirectionalLight('#fffaf0', 1.4);
  key.position.set(1.5, 2.5, 3);
  scene.add(key);

  // Head and shoulders, from slightly above, the way the office is seen.
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 20);
  camera.position.set(0.35, 0.95, 2.75);
  camera.lookAt(0, 0.56, 0);

  company.teams.forEach((team, index) => {
    const colour = teamColour(index, team.kind);
    const looks = teamLooks(team.members.map((m) => m.name));
    team.members.forEach((member, i) => {
      const figure = buildCharacter(member.name, colour, looks[i]);
      // Everyone the same size in a portrait; build is for telling people apart across a room.
      figure.scale.setScalar(1);
      figure.rotation.y = 0.18;
      scene.add(figure);
      renderer.render(scene, camera);
      portraits[memberKey(team.id, member.name)] = canvas.toDataURL('image/png');
      scene.remove(figure);
    });
  });

  renderer.dispose();
  renderer.forceContextLoss();
  return portraits;
}
