import * as THREE from 'three';
import type { Rect } from './layout.ts';

/**
 * Stands a piece of furniture inside a patch of floor. The piece is turned, measured, made
 * smaller if it would not fit, and then pushed against one side of the patch.
 *
 * Furniture is placed by what it measures and not by where its builder put its origin, so a
 * piece can never stick out of the patch it was given. The floor plan keeps people off
 * those patches, which is what stops anyone standing inside a bookcase.
 */
export function standIn(piece: THREE.Object3D, slot: Rect, options: { against: 'left' | 'right' | 'back-right'; turn?: number; scale?: number }): void {
  piece.position.set(0, 0, 0);
  piece.rotation.y = options.turn ?? 0;
  piece.scale.setScalar(options.scale ?? 1);

  let box = measure(piece);
  const fit = Math.min(1, (slot.x1 - slot.x0) / (box.max.x - box.min.x), (slot.z1 - slot.z0) / (box.max.z - box.min.z));
  if (fit < 1) {
    piece.scale.multiplyScalar(fit);
    box = measure(piece);
  }

  const x = options.against === 'left' ? slot.x0 - box.min.x : slot.x1 - box.max.x;
  const z = options.against === 'back-right' ? slot.z0 - box.min.z : (slot.z0 + slot.z1) / 2 - (box.min.z + box.max.z) / 2;
  piece.position.set(x, 0.05, z);
}

function measure(piece: THREE.Object3D): THREE.Box3 {
  piece.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(piece);
}
