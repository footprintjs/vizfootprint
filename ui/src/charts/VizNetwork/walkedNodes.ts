/**
 * A WALK'S KEYS AS THIS FRAME NAMES ITS NODES. A walk records the keys the EDGES hold, and the two tables may write one
 * date differently: a saved record holds a `Date` as ISO text, and DuckDB hands it back as text. So a key names the node
 * with the same text, and a date names the node of the same moment (`vizfootprint/data` · `dateTimeOf`).
 */
import { dateTimeOf } from 'vizfootprint/data';
import type { SelfSelectedNeighbourhood } from '../../contract/selection.js';
import type { NetworkNode } from './types.js';

export interface WalkedNodes {
  readonly reached: ReadonlySet<string>;
  /**
   * The node the walk started from. `null` when the record names none (`NeighbourhoodValueBody.seed`), so a node whose
   * key is the text "null" never wears that walk's focus.
   */
  readonly seed: string | null;
}

/** The ids of the nodes a walk reached and started from. A key with no drawn node keeps its own text, for the words. */
export function walkedNodes(walked: SelfSelectedNeighbourhood, nodes: readonly NetworkNode[]): WalkedNodes {
  const ids = new Set(nodes.map((node) => node.id));
  const dates = new Map<number | null, string>();
  for (const { id, cell } of nodes) {
    const at = dateTimeOf(cell ?? id);
    if (at !== null) dates.set(at, id);
  }
  const idOf = (key: unknown): string => {
    const text = String(key);
    return ids.has(text) ? text : (dates.get(dateTimeOf(key)) ?? text);
  };
  return { reached: new Set(walked.ids.map(idOf)), seed: walked.seed === null ? null : idOf(walked.seed) };
}
