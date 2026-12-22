// WHAT A PERSON HEARS ON ONE MAP OF A NETWORK WITH BOXES: where they are, how much is here, what a box or a lifted line
// is, and what is chosen and cannot be seen. The rules are in `./README.md`, "Going inside a box".
import type { MapNode, NetworkMap, NetworkMark, PictureEdge } from 'vizfootprint/interaction';
import type { NetworkAnswer, NetworkGesture } from 'vizfootprint/session';
import { ownClause } from './chosen.js';
import { count, list, some } from './counted.js';
import { linesUnder, mapIn, type NameOf, type NetworkFrame } from './frame.js';
import { chosenHere, chosenOnMap, networkSelectedInside, selectedElsewhere } from './mapChosen.js';
import { answerWords, clears, edgeWords, saidName, sentences } from './words.js';

// The names of the open boxes, outermost first.
export const pathNames = ({ path }: NetworkMap, nameOf: NameOf): string[] => path.map((value, at) => nameOf(value, path.slice(0, at + 1)));

// Where the person is, and how much is here.
function whereWords(map: NetworkMap, nameOf: NameOf): string {
  const names = pathNames(map, nameOf);
  const inside = map.nodes.filter(({ beside }) => !beside);
  const boxes = inside.filter(({ box }) => box).length;
  const beside = map.nodes.length - inside.length;
  const here = [...(boxes ? [count(boxes, 'box', 'boxes')] : []), ...some(inside.length - boxes, 'node')].join(' and ');
  return `${names.length ? names.join(', ') : 'The first map'}. ${here ? `${here} here` : names.length ? `Nothing inside ${names.at(-1)!}` : 'There are no nodes to draw'}${beside ? `, ${beside} beside` : ''}, ${count(map.edges.length, 'line')}.`;
}

// The edge rows that are no line of this map, each reason with its count.
function elsewhereWords({ fates, omitted }: NetworkMap): string[] {
  return list('Not on this map: ', [
    ...some(fates.within, 'edge', ' inside a box here'),
    ...some(fates.own, 'edge', ' of the open box itself'),
    ...some(fates.around, 'edge', ' to a box around this map'),
    ...some(fates.elsewhere, 'edge', ' elsewhere'),
    // the ends that are missing, or not in the table, have words of their own
    ...some(fates.unknown - omitted.edgesWithoutEnd - omitted.edgesWithoutNode, 'edge', ' of a node with a hole in its levels'),
  ]);
}

// Why the pick shows the first map, or nothing.
export function reasonWords(frame: NetworkFrame, map: NetworkMap, nameOf: NameOf): string | undefined {
  const { reason } = chosenOnMap(frame, map);
  if (reason === undefined) return undefined;
  if (reason === 'no-place') return 'What is picked names no place on the map.';
  const { kind, field, value } = ownClause(frame.selection)!;
  const values = kind === 'point' ? [value] : kind === 'match' ? (value as { values: readonly unknown[]; exclude?: boolean }).values : [];
  // the name of a box needs the way in, and nobody can say it for a box that is gone
  const names = values.slice(0, 3).map((each) => nameOf(each, field === frame.columns.key ? undefined : [each]));
  if (names.length === 0 || (value as { exclude?: boolean }).exclude) return 'Nothing that is picked is in the table now.';
  const more = values.length - names.length;
  return `${names.join(', ')}${more ? ` and ${more} more` : ''} ${values.length === 1 ? 'is' : 'are'} not in the table now.`;
}

// The selected edges that this map does not draw as themselves, by name, or nothing.
export function stillSelected(frame: NetworkFrame, map: NetworkMap, nameOf: NameOf): string | undefined {
  const [one, ...more] = selectedElsewhere(frame, map);
  if (one === undefined) return undefined;
  const { directed, nodes } = map.whole;
  const [from, to] = [nameOf(nodes[one.source]!.key), nameOf(nodes[one.target]!.key)];
  const name = directed ? `The edge from ${from} to ${to}` : `The edge between ${from} and ${to}`;
  return more.length ? `${name} and ${more.length} more are still selected.` : `${name} is still selected.`;
}

// What a node or a box is, before its edges are counted.
function nodeWords(frame: NetworkFrame, node: MapNode, nameOf: NameOf, wordsOf: NameOf): string {
  const { key, box, beside, row } = node;
  // a box made from values has no row that could say more
  const name = `${(row < 0 ? nameOf : wordsOf)(key, box?.path)}${beside ? ', beside this map' : ''}`;
  if (box === undefined) return name;
  if (box.inside === 0) return `${name}, nothing inside`;
  const pick = mapIn(frame)!.pickOf(node);
  return `${name}, ${box.inside} inside${'refused' in pick ? `, and it cannot open: ${pick.refused}` : frame.silent ? '' : ', press to open'}`;
}

// A line that stands for others, which no press selects.
function liftedWords(frame: NetworkFrame, edge: PictureEdge, [first, second]: readonly [string, string]): string[] {
  const chosen = networkSelectedInside(frame)(edge);
  return [
    `${first} ${frame.network.directed ? 'to' : 'and'} ${second}, stands for ${count(linesUnder(edge)!.length, 'line')}`,
    ...(frame.edgeFacts?.wordsOf(edge) ?? []),
    ...(chosen ? [`${chosen} of them selected`] : []),
  ];
}

// What `networkNotes` says of a map, beside what it says of every network.
export function mapNotes(frame: NetworkFrame) {
  const map = mapIn(frame)!, nameOf = saidName(frame.nameOf);
  const reason = reasonWords(frame, map, nameOf), { boxesGone = 0 } = chosenOnMap(frame, map);
  return {
    here: whereWords(map, nameOf),
    holes: some(map.omitted.nodesWithHole, 'node', ' with a hole in its levels', ' with a hole in their levels'),
    elsewhere: elsewhereWords(map),
    // what is picked and gone, in place of the nodes: nothing when `chosen` says why the pick names nothing
    gone: reason !== undefined ? [] : boxesGone ? [count(boxesGone, 'box', 'boxes')] : undefined,
    chosen: [reason, stillSelected(frame, map, nameOf)].filter((words) => words !== undefined),
  };
}

// What became of a gesture on a map.
export function mapAnswer(gesture: NetworkGesture, answer: NetworkAnswer): string | undefined {
  // where the person is and what is left are said when the map is drawn
  if (answer.kind === 'dispatched' && answer.result.ok) return clears(gesture) ? 'Let go.' : undefined;
  return answer.kind === 'miss' && gesture.kind === 'open' ? 'This map is open already.' : answerWords(gesture, answer, undefined);
}

// One mark of a map in words. A line of one row is an edge like any other.
export function mapMark(frame: NetworkFrame, mark: NetworkMark, nameOf: NameOf, wordsOf: NameOf): string {
  const { network: { directed, nodes }, picture } = frame;
  if ('node' in mark) {
    const node = picture.nodes.find((n) => n.node === mark.node)!;
    const { edgeCount, edgesIn, edgesOut } = node;
    const inside = networkSelectedInside(frame)(node);
    return sentences([
      nodeWords(frame, node, nameOf, wordsOf),
      directed ? `${count(edgesIn!, 'line')} in, ${edgesOut!} out` : count(edgeCount, 'line'),
      ...(inside ? [`${inside} selected inside`] : []),
    ], chosenHere(frame).node?.(node));
  }
  const name = (node: number) => nameOf(nodes[node]!.key, (nodes[node] as MapNode).box?.path);
  const edge = picture.edges.find((e) => e.edge === mark.edge)!;
  if (!linesUnder(edge)) return edgeWords(frame, mark, name, picture.edges.filter((e) => !linesUnder(e)));
  const [first, second] = !directed && mark.from === 'target' ? [edge.target, edge.source] : [edge.source, edge.target];
  return sentences(liftedWords(frame, edge, [name(first), name(second)]), false);
}
