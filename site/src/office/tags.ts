/** Where a name tag is drawn on screen, in pixels: the middle of its bottom edge, and its size. */
export interface TagBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** How far apart stacked tags sit, as a multiple of a tag's height. */
export const TAG_ROW = 1.12;

/** The most rows a tag is lifted. Past this a pile of names is unreadable whatever is done. */
const MOST_ROWS = 4;

/**
 * Says how many rows each tag should be lifted so that none covers another, as happens when
 * two people stand one behind the other, or when a room is small on a phone's screen.
 *
 * The tag lowest on the screen, which belongs to whoever is nearest the viewer, keeps its
 * place. Each tag after it rises a row at a time until it is clear of those already placed.
 * Returns a number of rows for each box, in the order the boxes were given.
 */
export function stack(boxes: TagBox[]): number[] {
  const rows = boxes.map(() => 0);
  const placed: { left: number; right: number; top: number; bottom: number }[] = [];
  const nearestFirst = boxes.map((_, i) => i).sort((a, b) => (boxes[b]?.y ?? 0) - (boxes[a]?.y ?? 0));

  for (const i of nearestFirst) {
    const box = boxes[i];
    if (!box) continue;
    const left = box.x - box.width / 2;
    const right = box.x + box.width / 2;
    let row = 0;
    let bottom = box.y;
    while (row < MOST_ROWS && placed.some((other) => left < other.right && right > other.left && bottom - box.height < other.bottom && bottom > other.top)) {
      row += 1;
      bottom = box.y - row * TAG_ROW * box.height;
    }
    rows[i] = row;
    placed.push({ left, right, top: bottom - box.height, bottom });
  }
  return rows;
}
