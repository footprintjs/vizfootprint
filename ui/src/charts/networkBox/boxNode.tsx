/** THE BOX AS A NODE OF THE NETWORK CHART: from the bound columns and the row of a node to its outline, its drawing and its words. */
import { cellOf } from '../../contract/rowValues.js';
import type { NetworkNode, NetworkNodeChannels, NetworkNodeColumn, NetworkNodeSlot } from '../VizNetwork.js';
import { nodeName } from '../VizNetwork/nodeName.js';
import { NetworkBox } from './NetworkBox.js';
import { boxSize } from './size.js';
import { boxName, boxTexts, type BoxTexts } from './texts.js';

/** Experimental. */
export interface BoxNodeOptions {
  /** The width of every box, in pixels. Absent, 168 at a text scale of 1. A width too narrow for a few letters is widened to them. */
  readonly width?: number;
}

function textsOf(node: NetworkNode, { subtitle, status, tone, badge }: NetworkNodeChannels): BoxTexts {
  const of = (column: NetworkNodeColumn | undefined): unknown => (column && node.row && cellOf(node.row, column.field));
  return boxTexts({ name: nodeName(node), subtitle: of(subtitle), status: of(status), tone: of(tone), badge: of(badge) });
}

/**
 * Experimental. DRAW EVERY NODE AS A BOX with its name, what it is, how it is doing and a small badge:
 *
 * ```ts
 * networkRenderer({ node: boxNode(), layout: autoLayout(layered) });
 * ```
 *
 * The nodes layer binds the columns: `label`, `subtitle`, `status`, `tone` and `badge`. All of them are optional.
 */
export function boxNode({ width }: BoxNodeOptions = {}): NetworkNodeSlot {
  return {
    shape: (_node, { textScale, channels }) => boxSize(channels, { textScale, width }),
    draw: ({ node, channels, textScale, state }) => (
      <NetworkBox
        texts={textsOf(node, channels)} size={boxSize(channels, { textScale, width })}
        chosen={state.excluded ? 'excluded' : state.selected ? 'selected' : undefined}
      />
    ),
    words: (node, { channels }) => boxName(textsOf(node, channels)),
  };
}
