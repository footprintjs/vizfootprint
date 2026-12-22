/** WHAT A PERSON HEARS OR READS. The same picture and the same counts as the assistant's, with the names it does not get. */
import { cellString } from 'vizfootprint/data';
import type { NetworkMark, PictureEdge } from 'vizfootprint/interaction';
import type { NetworkAnswer, NetworkGesture } from 'vizfootprint/session';
import { chosenIn, notInTable } from './chosen.js';
import { labelsOf, type NetworkFrame } from './frame.js';

/** A key as text: a date by its ISO day or moment, anything else as it is. */
export type NameOf = (key: unknown) => string;
export const plainName: NameOf = (key) => (key instanceof Date ? key.toISOString().replace('T00:00:00.000Z', '') : String(key));
/** A cell as text where it names something: its digits stay as they are, as on an axis, so a year reads `2019`. */
export const cellName = (cell: unknown): string => (cell instanceof Date && !Number.isNaN(cell.getTime()) ? plainName(cell) : cellString(cell));
/** Nothing to see: white space, and characters that draw nothing. */
export const blank = (text: string): boolean => /^[\s\p{Default_Ignorable_Code_Point}]*$/u.test(text);
/** The name as it is said. A sentence around an empty one would name nothing. */
export const saidName = (nameOf: NameOf = plainName): NameOf => (key) => nameOf(key) || 'a node with an empty name';

const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
const some = (n: number, one: string, many: string): string[] => (n > 0 ? [count(n, one, many)] : []);
/** `Not drawn: 1 node with no key, 2 edges with an end missing.` or nothing. */
const list = (lead: string, parts: readonly string[]): string[] => (parts.length ? [`${lead}${parts.join(', ')}.`] : []);

/**
 * Experimental. Short sentences for a person, to show beside the drawing: what it holds, what is left out and why,
 * and what covers what. The first one says what is drawn.
 */
export function networkNotes(frame: NetworkFrame): string[] {
  const { network, picture } = frame;
  const { omitted, typesDiffer } = network;
  const { counts, nodes, edges } = picture;
  const { source, target } = labelsOf(frame);
  const behind = counts.edgesBehindNodes;
  const gone = notInTable(frame);
  return [
    nodes.length ? `${count(nodes.length, 'node')} and ${count(edges.length, 'edge')}.` : 'There are no nodes to draw.',
    ...(network.directed && edges.length ? [`Each edge points from ${source} to ${target}.`] : []),
    ...list('Not drawn: ', [
      ...some(omitted.nodesWithoutKey, 'node with no key', 'nodes with no key'),
      ...some(counts.nodesWithoutPlace, 'node with no place', 'nodes with no place'),
      ...some(omitted.edgesWithoutEnd, 'edge with an end missing', 'edges with an end missing'),
      ...some(omitted.edgesWithoutNode, 'edge to a node that is not in the table', 'edges to a node that is not in the table'),
      ...some(counts.edgesWithoutPlace, 'edge of a node with no place', 'edges of a node with no place'),
      ...some(counts.edgesWithoutRoom, 'edge between nodes that leave it no room', 'edges between nodes that leave them no room'),
    ]),
    // the reader's own sentence names the two spellings, and what to do about them
    ...(typesDiffer === undefined ? [] : [`${typesDiffer[0]!.toUpperCase()}${typesDiffer.slice(1)}.`]),
    ...(counts.nodesWithoutPlace ? ['A layout has to give every node a place.'] : []),
    ...list('', some(counts.nodesOverlapping, 'node lies over or under another', 'nodes lie over or under another')),
    ...list('', behind === 'not checked' ? [] : some(behind, 'edge runs behind a node', 'edges run behind a node')),
    ...list('Selected, but not in the table now: ', [...some(gone.nodes, 'node', 'nodes'), ...some(gone.edges, 'edge', 'edges')]),
  ];
}

/** One mark in words. An edge is always said with the names of both ends. A node by itself may say more, with `wordsOf`. */
export function markWords(frame: NetworkFrame, mark: NetworkMark, nameOf: NameOf, wordsOf: NameOf = nameOf): string {
  const { network: { directed, nodes }, picture, columns } = frame;
  const chosen = chosenIn(frame);
  const name = (node: number) => nameOf(nodes[node]!.key);
  const said = (words: readonly string[], selected: boolean | undefined) => [...words, ...(selected ? ['Selected'] : [])].join('. ') + '.';
  if ('node' in mark) {
    const node = picture.nodes.find((n) => n.node === mark.node)!;
    const { edgeCount, edgesIn, edgesOut } = node;
    return said([wordsOf(node.key), directed ? `${count(edgesIn!, 'edge')} in, ${edgesOut!} out` : count(edgeCount, 'edge')], chosen.node?.(node));
  }
  const edge = picture.edges.find((e) => e.edge === mark.edge)!;
  // with no direction neither end is the start, so the one the keyboard came from is said first
  const [first, second] = !directed && mark.from === 'target' ? [edge.target, edge.source] : [edge.source, edge.target];
  const inOrder = picture.edges.filter((e: PictureEdge) => e.source === edge.source && e.target === edge.target);
  // two lines between the same nodes read alike, so each says which one it is
  const alike = directed ? inOrder : picture.edges.filter((e) => inOrder.includes(e) || (e.source === edge.target && e.target === edge.source));
  // an edge with no key of its own is selected by its two ends, in the order its row names them
  const together = columns.edgeKey === undefined || edge.key == null ? inOrder.length : 1;
  return said([
    directed ? `Edge from ${name(first)} to ${name(second)}` : `Edge between ${name(first)} and ${name(second)}`,
    ...(alike.length > 1 ? [`${alike.indexOf(edge) + 1} of ${alike.length} with these ends`] : []),
    ...(together > 1 ? [`${together} are selected together`] : []),
  ], chosen.edge?.(edge));
}

/** What became of a gesture, where the words of the mark do not say it. `from` is the name of the node a walk began at. */
export function answerWords(gesture: NetworkGesture, answer: NetworkAnswer, from: string | undefined): string | undefined {
  const clears = gesture.kind === 'clear' || (gesture.kind === 'press' && !gesture.mark && !gesture.add);
  if (answer.kind === 'dispatched') {
    const { result } = answer;
    if (!result.ok) return result.rejection.detail;
    if (clears) return 'Everything selected here is let go.';
    return from && `The walk from ${from} is ${result.commit?.value === null ? 'let go' : 'selected'}.`;
  }
  if (answer.kind === 'unavailable') return 'This drawing has no edge layer to select in.';
  if (clears) return 'Nothing is selected here.';
  return gesture.kind === 'area' ? 'No node is inside that area.' : undefined;
}
