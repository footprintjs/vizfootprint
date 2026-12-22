/** THE BOX AS A NODE OF THE NETWORK CHART: from the bound columns and the row of a node to its outline, its drawing and its words. */
import { cellOf } from '../../contract/rowValues.js';
import { numberText } from '../../primitives/amount.js';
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
/** The same as it is drawn. A box of a map shows how much is in it where no column says something else. The words of the map say that by themselves. */
function drawnTexts(node: NetworkNode, channels: NetworkNodeChannels): BoxTexts {
  const texts = textsOf(node, channels);
  return node.box && !(node.row && channels.badge) ? { ...texts, badge: numberText(node.box.inside) } : texts;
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
        texts={drawnTexts(node, channels)} size={boxSize(channels, { textScale, width })} holds={(node.box?.inside ?? 0) > 0}
        chosen={state.excluded ? 'excluded' : state.selected ? 'selected' : undefined}
      />
    ),
    words: (node, { channels }) => boxName(textsOf(node, channels)),
  };
}
