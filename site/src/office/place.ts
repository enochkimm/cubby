import * as THREE from 'three';
import type { Rect } from './layout.ts';

/**
 * Stands a piece of furniture in a patch of floor. The piece is turned, measured, and drawn
 * as large as the patch allows, up to `grow` times the size it was built. Then it is put in
 * the middle of the patch, or against one side of it.
 *
 * Furniture is placed by what it measures and not by where its builder put its origin, so a
 * piece can never stick out of the patch it was given. The floor plan keeps people off
 * those patches, which is what stops anyone standing inside a bookcase.
 */
export function standIn(piece: THREE.Object3D, slot: Rect, options: { against: 'left' | 'back' | 'middle'; turn?: number; grow?: number }): void {
  piece.position.set(0, 0, 0);
  piece.rotation.y = options.turn ?? 0;
  piece.scale.setScalar(1);

  let box = measure(piece);
  const fit = Math.min(options.grow ?? 1, (slot.x1 - slot.x0) / (box.max.x - box.min.x), (slot.z1 - slot.z0) / (box.max.z - box.min.z));
  piece.scale.setScalar(fit);
  box = measure(piece);

  const x = options.against === 'left' ? slot.x0 - box.min.x : (slot.x0 + slot.x1) / 2 - (box.min.x + box.max.x) / 2;
  const z = options.against === 'back' ? slot.z0 - box.min.z : (slot.z0 + slot.z1) / 2 - (box.min.z + box.max.z) / 2;
  piece.position.set(x, 0.05, z);
}

function measure(piece: THREE.Object3D): THREE.Box3 {
  piece.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(piece);
}
