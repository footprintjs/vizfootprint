import type { SheetArrangementValues, SheetArrangementProp } from './schema.js';
import { frozenCount } from './codecs.js';

/** One item in a header's arrange menu: the words a person reads, and the ONE (prop, value) act it lands. */
export interface SheetArrangeItem {
  readonly label: string;
  readonly prop: SheetArrangementProp;
  readonly value: SheetArrangementValues[SheetArrangementProp];
}

/** Where a menu is being opened: the columns on screen, which one is the key, and what the trace already holds. */
export interface ArrangeAt {
  /** The columns as the grid DREW them — `arrangeColumns(…).columns`, so an item moves what a person can see. */
  readonly drawn: readonly string[];
  /** The declared row key, when the window named one: never hidden, never moved (R3). */
  readonly key: string | undefined;
  readonly hidden: readonly string[] | undefined;
  readonly order: readonly string[] | undefined;
  readonly frozen: number | undefined;
}

/** Two names swapped, everything else left where it was — what "move left" and "move right" land. */
function swapped(names: readonly string[], a: number, b: number): readonly string[] {
  const next = [...names];
  next[a] = names[b]!;
  next[b] = names[a]!;
  return next;
}

/**
 * WHAT ONE HEADER'S MENU OFFERS — pure, so the grammar of these acts is
 * testable without a DOM, and so the grid never invents a value the codec
 * would refuse.
 *
 * Every item is ONE (prop, value) pair, which is what makes each gesture one
 * commit. Three rules decide what is on the list:
 *
 * - **The key is neither hidden nor moved (R3)**, so its header offers only the
 *   freeze item — and a menu with nothing on it is not offered at all.
 * - **An item that would change nothing is not offered.** "Move left" on the
 *   first movable column, "move right" on the last, and "freeze up to here"
 *   where it already is would each land a commit a reader could not account
 *   for.
 * - **"Move first" lands the LEADING order, not the whole list**, so the rail
 *   reads "moved region first"; "move left"/"move right" name every movable
 *   column, because a swap deeper in the list cannot be said any shorter.
 */
export function arrangeItems(name: string, at: ArrangeAt): readonly SheetArrangeItem[] {
  const items: SheetArrangeItem[] = [];
  const movable = at.drawn.filter((column) => column !== at.key);
  const i = movable.indexOf(name);
  if (i >= 0) {
    items.push({ label: 'hide', prop: 'hidden', value: [...(at.hidden ?? []).filter((column) => column !== name), name] });
    if (i > 0) items.push({ label: 'move left', prop: 'order', value: swapped(movable, i, i - 1) });
    if (i < movable.length - 1) items.push({ label: 'move right', prop: 'order', value: swapped(movable, i, i + 1) });
    if (i > 0) items.push({ label: 'move first', prop: 'order', value: [name, ...(at.order ?? []).filter((column) => column !== name)] });
  }
  // the freeze item counts from the KEY (R3) and is placed by where the column is
  // DRAWN, so "up to here" means what a person's eye means by it
  const upTo = at.drawn.indexOf(name) + 1;
  const now = frozenCount(at.frozen);
  if (upTo > now) items.push({ label: 'freeze up to here', prop: 'frozen', value: upTo });
  else if (now > 1) items.push({ label: 'unfreeze', prop: 'frozen', value: undefined });
  return items;
}
