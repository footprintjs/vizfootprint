/**
 * WHICH KIND LOOKS HOW, one owner. A plain rule over names: what a host fixed, then the next free line in a fixed
 * order. It never asks how many edges there are or which are lit. See `./README.md`.
 */
import { groupList, groupValueOf } from 'vizfootprint/def';
import { blank, shortMoment } from '../../binding/network/words.js';
import { numberText } from '../../primitives/amount.js';
import { GROUP_DASHES } from '../groups/groups.js';
import type { EdgeKindLook, EdgeLine, KindsUnderLine, NetworkEdgeKind } from './types.js';

/** The four lines in the order they are given out, beside {@link GROUP_DASHES}. */
const LINES: readonly EdgeLine[] = ['solid', 'dashed', 'dotted', 'dash-dot'];

const kindOf = (name: string, label: string, line: EdgeLine, light = false): NetworkEdgeKind =>
  ({ name, label, line, light, dash: GROUP_DASHES[LINES.indexOf(line)]! });

/** An edge whose cell is empty. Solid, whatever the other kinds take. */
export const NO_KIND: NetworkEdgeKind = { label: 'no kind given', line: 'solid', light: false, dash: '' };

/** The name of the kind a cell holds, or nothing for one with nothing to see. An edge is drawn whatever its cell holds, so an odd value (`NaN`, a list) is a kind too. */
export function kindName(cell: unknown): string | undefined {
  const value = groupValueOf(cell);
  return 'name' in value && !blank(value.name) ? value.name : undefined;
}

export interface KindsInOrder {
  /** The kinds the table or these cells hold, in the order of the legend: as `looks` names them, then as `names` does, then sorted as groups are, then the odd ones. A blank one is last. */
  readonly kinds: readonly NetworkEdgeKind[];
  readonly of: (cell: unknown) => NetworkEdgeKind;
}

/**
 * The look of every kind. `looks` comes first, also for a kind that no row holds yet, so its rows can come and go and
 * move nothing. A line that `looks` states is not given to a kind that states none. Past the fourth line a kind is
 * solid, as a group's outline is, and the legend counts the ones that look alike. An odd value is in no list of the
 * whole table, so it takes no line from another kind: it is solid too, unless `looks` states one.
 */
export function readKinds(looks: Readonly<Record<string, EdgeKindLook>>, names: readonly string[], cells: readonly unknown[]): KindsInOrder {
  const inOrder = [...names, ...groupList(cells)];
  const held = new Set([...inOrder, ...cells.map(kindName).sort()]); // what is odd comes after
  const stated = Object.values(looks).map(({ line }) => line);
  const free = LINES.filter((line) => !stated.includes(line));
  const lined = new Set([...Object.keys(looks), ...inOrder]);
  const all = new Map<string | undefined, NetworkEdgeKind>();
  for (const name of [...Object.keys(looks), ...held]) {
    if (name === undefined || all.has(name) || blank(name)) continue;
    const { label = '', line, light }: EdgeKindLook = Object.hasOwn(looks, name) ? looks[name]! : {};
    const next = () => (lined.has(name) ? free.shift() : undefined) ?? 'solid';
    all.set(name, kindOf(name, blank(label) ? shortMoment(name) : label, LINES.includes(line!) ? line! : next(), light));
  }
  return {
    kinds: [...[...all.values()].filter(({ name }) => held.has(name)), ...(held.has(undefined) ? [NO_KIND] : [])],
    of: (cell) => all.get(kindName(cell)) ?? NO_KIND,
  };
}

/** The values a selection can hold, as the rows hold them, each once and with the name of its kind. A blank or an odd cell is not among them. */
export function heldCells(cells: readonly unknown[]): readonly { readonly name: string; readonly cell: unknown }[] {
  const held = new Map<string, { readonly name: string; readonly cell: unknown }>();
  for (const cell of cells) {
    const value = groupValueOf(cell);
    if (value.kind === 'group' && !blank(value.name) && !held.has(value.id)) held.set(value.id, { name: value.name, cell });
  }
  return [...held.values()];
}

/** One sentence for each line that stands for more than one entry. It counts, because the names are in the legend: `5 kinds share the solid line`. */
export function sharedLines(kinds: readonly NetworkEdgeKind[]): readonly string[] {
  const byLine = new Map<string, NetworkEdgeKind[]>();
  for (const kind of kinds) {
    const line = `${kind.light ? 'thin ' : ''}${kind.line}`;
    byLine.set(line, [...byLine.get(line) ?? [], kind]);
  }
  return [...byLine].filter(([, same]) => same.length > 1).map(([line, same]) => {
    const named = same.filter(({ name }) => name !== undefined).length;
    return `${numberText(named)} ${named === 1 ? 'kind' : 'kinds'}${named < same.length ? ' and the edges with no kind' : ''} share the ${line} line`;
  });
}

/** The part of an edge's name that says its kind. */
export const kindWords = ({ name, label }: NetworkEdgeKind): string => (name === undefined ? 'No kind given' : `Kind: ${label}`);

/**
 * ONE LINE THAT STANDS FOR SEVERAL ROWS. It has the look of a kind only when every row under it is of that kind, because
 * any look would otherwise say something of rows it is not true of. Then it is the plain line, and its words say how
 * many kinds it stands for and count each, in the order they come: `2 kinds: 3 By van, 1 By bike`.
 */
export function kindsTogether(rows: readonly NetworkEdgeKind[]): KindsUnderLine {
  const counts = new Map<string | undefined, { readonly kind: NetworkEdgeKind; count: number }>();
  for (const kind of rows) {
    const seen = counts.get(kind.name);
    if (seen) seen.count++;
    else counts.set(kind.name, { kind, count: 1 });
  }
  const [first, ...more] = counts.values();
  if (!first) return { words: '' };
  if (more.length === 0) return { kind: first.kind, words: kindWords(first.kind) };
  const named = counts.size - Number(counts.has(undefined));
  return { words: `${named} ${named === 1 ? 'kind' : 'kinds'}: ${[...counts.values()].map(({ kind, count }) => `${numberText(count)} ${kind.name === undefined ? 'with no kind' : kind.label}`).join(', ')}` };
}
