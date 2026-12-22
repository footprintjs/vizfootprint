/** WHAT IS SELECTED IN THE DRAWING, read from the clause each layer has in force. Nothing here is a second rule: the clause judges. */
import type { PictureEdge, PictureNode } from 'vizfootprint/interaction';
import type { RenderSelection } from '../../contract/types.js';
import type { NetworkFrame } from './frame.js';

export const ownClause = (selection: RenderSelection | undefined) =>
  (selection?.selfClauseId == null ? undefined : selection.clauses.get(selection.selfClauseId));

type Judge<Mark> = (mark: Mark) => boolean;

/** A clause as a test on the cells a mark carries, or nothing when it names a column the drawing never read. */
function judge(selection: RenderSelection | undefined, held: readonly (string | undefined)[]) {
  const clause = ownClause(selection);
  return clause && (clause.fields ?? [clause.field]).every((field) => held.includes(field)) ? clause.predicate : undefined;
}

/** Is this node, or this edge, selected? No function where nothing is, or where the drawing cannot tell. */
export function chosenIn({ picture, columns, selection, edgeSelection }: NetworkFrame): { readonly node?: Judge<PictureNode> | undefined; readonly edge?: Judge<PictureEdge> | undefined } {
  const { key, source, target, edgeKey } = columns;
  const ofNode = judge(selection, [key]);
  const ofEdge = judge(edgeSelection, [source, target, edgeKey]);
  const keys = new Map(picture.nodes.map((n) => [n.node, n.key]));
  return {
    node: ofNode && ((n) => ofNode({ [key]: n.key })),
    edge: ofEdge && ((e) => ofEdge({ ...(edgeKey !== undefined && { [edgeKey]: e.key }), [source]: keys.get(e.source), [target]: keys.get(e.target) })),
  };
}

/** Experimental. For the drawing: is this node or this edge selected? It answers as the words do, for a key of any type. */
export function networkSelected(frame: NetworkFrame): (mark: PictureNode | PictureEdge) => boolean {
  const { node, edge } = chosenIn(frame);
  return (mark) => ('edge' in mark ? edge?.(mark) : node?.(mark)) ?? false;
}

/** How many of the selected keys no node of the table holds. */
export function goneFrom({ network, columns, selection }: NetworkFrame): number {
  const clause = ownClause(selection);
  if (!clause || clause.field !== columns.key || clause.value === null) return 0;
  const { values, exclude } = clause.kind === 'match' ? clause.value as { values: readonly unknown[]; exclude?: boolean } : { values: clause.kind === 'point' ? [clause.value] : [], exclude: false };
  if (exclude) return 0;
  const asked = new Set(values.map((value) => (value instanceof Date ? value.getTime() : value))).size;
  return Math.max(0, asked - network.nodes.filter((n) => clause.predicate({ [columns.key]: n.key })).length);
}
