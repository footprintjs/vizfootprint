import { NODE_GAP } from '../sizes.js';
import { LAYER_GAP, type Block } from './block.js';

/** How much wider than tall the set blocks may be. */
const WIDER_THAN_TALL = 1.6;

/** The free space between two rows of blocks. */
const ROW_GAP = LAYER_GAP / 2;

/** SET THE BLOCKS IN ROWS, like words on a page: the top left corner of each. A row is as wide as the widest block, or as a page that all of them fill. */
export function rowsOf(blocks: readonly Block[]): readonly (readonly [number, number])[] {
  const area = blocks.reduce((sum, block) => sum + (block.width + NODE_GAP) * (block.height + NODE_GAP), 0);
  const room = blocks.reduce((most, block) => Math.max(most, block.width), WIDER_THAN_TALL * Math.sqrt(area));
  let [x, y, tall] = [0, 0, 0];
  return blocks.map((block) => {
    if (x > 0 && x + block.width > room) {
      y += tall + ROW_GAP;
      [x, tall] = [0, 0];
    }
    const corner = [x, y] as const;
    x += block.width + NODE_GAP;
    tall = Math.max(tall, block.height);
    return corner;
  });
}
