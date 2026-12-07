import type * as THREE from 'three';
import type { TeamKind } from '../../../src/company/types.ts';
import { bookcase, boxStack, equipmentRack, filingCabinet, floorLamp, sofa, standingBoard, waterCooler } from './decor.ts';
import { plant } from './props.ts';
import { armchair, chartBoard, easel, globe, kanban, paintCart, paperStacks } from './team-decor.ts';

/** What a room is given besides its desks. */
export interface Furnishing {
  /** Stands against the left wall. */
  side: THREE.Group;
  /** Stands in the back right corner. */
  corner: THREE.Group;
  /** Stands against the open right-hand edge, if the room has a third piece. Must be narrow. */
  edge?: THREE.Group;
  /** Lamp shades in these pieces, which brighten while the room is busy. */
  shades: THREE.MeshStandardMaterial[];
}

/**
 * Chooses a room's furniture. A team that says what kind of team it is gets the furniture of
 * its trade. A team that does not gets a set chosen by its place in the office, so a company
 * with teams of its own invention still has rooms that differ. The front desk is not here:
 * it has a reception, built in reception.ts.
 */
export function furnish(kind: TeamKind | undefined, place: number, colour: string): Furnishing {
  const shades: THREE.MeshStandardMaterial[] = [];
  const lampHere = () => {
    const { lamp, shade } = floorLamp();
    shades.push(shade);
    return lamp;
  };

  switch (kind) {
    case 'research':
      return { side: bookcase(colour), corner: globe(), edge: filingCabinet(colour), shades };
    case 'strategy':
      return { side: chartBoard(colour), corner: lampHere(), edge: waterCooler(), shades };
    case 'design':
      return { side: easel(colour), corner: paintCart(), edge: plant(true), shades };
    case 'writing':
      return { side: armchair(colour), corner: lampHere(), edge: paperStacks(colour), shades };
    case 'development':
      return { side: equipmentRack(colour), corner: lampHere(), edge: standingBoard(colour), shades };
    case 'operations':
      return { side: kanban(colour), corner: boxStack(), edge: filingCabinet(colour), shades };
    default:
      break;
  }

  switch (place % 6) {
    case 0:
      return { side: bookcase(colour), corner: lampHere(), shades };
    case 1:
      return { side: standingBoard(colour), corner: plant(true), shades };
    case 2:
      return { side: sofa(colour), corner: lampHere(), shades };
    case 3:
      return { side: filingCabinet(colour), corner: waterCooler(), shades };
    case 4:
      return { side: boxStack(), corner: plant(true), shades };
    default:
      return { side: equipmentRack(colour), corner: filingCabinet(colour), shades };
  }
}
