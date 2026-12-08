import type * as THREE from 'three';
import type { TeamKind } from '../../../src/company/types.ts';
import { bookcase, boxStack, equipmentRack, filingCabinet, floorLamp, sofa, standingBoard, waterCooler } from './decor.ts';
import { plant } from './props.ts';
import { armchair, chartBoard, easel, globe, kanban, paperStacks, sampleTable } from './team-decor.ts';

/** What a room is given besides its desk. A few large things, so each can be told from across the office. */
export interface Furnishing {
  /** Stands against the back wall, facing the front: the piece that says what the team does. */
  back: THREE.Group;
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
 * it has a lobby, built in reception.ts.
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
      return { back: bookcase(colour), corner: globe(), edge: filingCabinet(colour), shades };
    case 'strategy':
      return { back: chartBoard(colour), corner: lampHere(), edge: waterCooler(), shades };
    case 'design':
      return { back: sampleTable(colour), corner: easel(colour), edge: plant(true), shades };
    case 'writing':
      return { back: armchair(colour), corner: lampHere(), edge: paperStacks(colour), shades };
    case 'development':
      return { back: standingBoard(colour), corner: equipmentRack(colour), shades };
    case 'operations':
      return { back: kanban(colour), corner: boxStack(), edge: filingCabinet(colour), shades };
    default:
      break;
  }

  switch (place % 4) {
    case 0:
      return { back: bookcase(colour), corner: lampHere(), shades };
    case 1:
      return { back: standingBoard(colour), corner: plant(true), shades };
    case 2:
      return { back: sofa(colour), corner: lampHere(), shades };
    default:
      return { back: bookcase(colour), corner: filingCabinet(colour), edge: waterCooler(), shades };
  }
}
