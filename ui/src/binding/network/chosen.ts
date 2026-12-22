/** WHAT IS SELECTED IN THE DRAWING, read from the clause each layer has in force. Nothing here is a second rule: the clause judges. */
import type { PictureEdge, PictureNode } from 'vizfootprint/interaction';
import type { RenderSelection } from '../../contract/types.js';
import { boxesIn, wholeOf, type NetworkFrame } from './frame.js';

export const ownClause = (selection: RenderSelection | undefined) =>
  (selection?.selfClauseId == null ? undefined : selection.clauses.get(selection.selfClauseId));

type Judge<Mark> = (mark: Mark) => boolean;
/** Is this node, or this edge, selected? No function where nothing is, or where the drawing cannot tell. */
export interface Chosen {
  readonly node?: Judge<PictureNode> | undefined;
  readonly edge?: Judge<PictureEdge> | undefined;
}

/** A clause as a test on the cells a mark carries, or nothing when it names a column the drawing never read. */
export function judge(selection: RenderSelection | undefined, held: readonly (string | undefined)[]) {
  const clause = ownClause(selection);
  return clause && (clause.fields ?? [clause.field]).every((field) => held.includes(field)) ? clause.predicate : undefined;
}

export function chosenIn(frame: NetworkFrame): Chosen {
  const boxes = boxesIn(frame);
  if (boxes) return boxes.chosen(frame);
  const { picture, columns: { key, source, target, edgeKey }, selection, edgeSelection, edgeFacts } = frame;
  const ofNode = judge(selection, [key]);
  const ofEdge = judge(edgeSelection, [source, target, edgeKey, edgeFacts?.field]);
  const keys = new Map(picture.nodes.map((n) => [n.node, n.key]));
  return {
    node: ofNode && ((n) => ofNode({ [key]: n.key })),
    edge: ofEdge && ((e) => ofEdge({ ...(edgeFacts?.field !== undefined && { [edgeFacts.field]: edgeFacts.cellOf?.(e) }), ...(edgeKey !== undefined && { [edgeKey]: e.key }), [source]: keys.get(e.source), [target]: keys.get(e.target) })),
  };
}

/** Experimental. For the drawing: is this node or this edge selected? It answers as the words do, for a key of any type. */
export function networkSelected(frame: NetworkFrame): (mark: PictureNode | PictureEdge) => boolean {
  const { node, edge } = chosenIn(frame);
  return (mark) => ('edge' in mark ? edge?.(mark) : node?.(mark)) ?? false;
}

/** How many of the keys selected on a column no row holds, given the keys that rows do hold. */
function goneFrom(selection: RenderSelection | undefined, field: string, keys: readonly unknown[]): number {
  const clause = ownClause(selection);
  if (!clause || clause.field !== field || clause.value === null) return 0;
  const { values, exclude } = (clause.kind === 'match' ? clause.value : { values: clause.kind === 'point' ? [clause.value] : [] }) as { values: readonly unknown[]; exclude?: boolean };
  if (exclude) return 0;
  const asked = new Set(values.map((value) => (value instanceof Date ? value.getTime() : value))).size;
  return Math.max(0, asked - keys.filter((key) => clause.predicate({ [field]: key })).length);
}

/** What is selected and in no row. An edge row that was left out may hold a selected key, so then nothing is said of edges. */
export function notInTable(frame: NetworkFrame): { readonly nodes: number; readonly edges: number } {
  const { columns, selection, edgeSelection } = frame;
  // a node inside a closed box is not on the map, and it is in the table
  const { nodes, edges, omitted } = wholeOf(frame);
  const known = columns.edgeKey !== undefined && !omitted.edgesWithoutEnd && !omitted.edgesWithoutNode;
  return {
    nodes: goneFrom(selection, columns.key, nodes.map(({ key }) => key)),
    edges: known ? goneFrom(edgeSelection, columns.edgeKey, edges.map(({ key }) => key)) : 0,
  };
}
