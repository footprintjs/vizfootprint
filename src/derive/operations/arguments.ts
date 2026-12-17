import type { Cell } from '../types.js';
import { numberOf } from './values.js';
import { epochDayOf, isoOf } from '../dates.js';
import type { Op, ArgWant } from './contract.js';

// ── the folds that needed a name ─────────────────────────────────────────────

/** `in`: is the first cell one of the rest? Scanned in place — cells are never NaN, so `===` is the same equality `includes` keeps. */
export function isOneOf(cells: readonly Cell[]): boolean {
  for (let at = 1; at < cells.length; at += 1) if (cells[at] === cells[0]) return true;
  return false;
}

/** `case`, in words: each pair as "value when condition", and the last argument as the fallback. */
export function casePhrase(args: readonly string[]): string {
  const arms: string[] = [];
  for (let at = 0; at + 1 < args.length; at += 2) arms.push(`${args[at + 1]!} when ${args[at]!}`);
  return `${arms.join(', ')}, otherwise ${args[args.length - 1]!}`;
}

/**
 * `cast`, whose target is the literal word it was given.
 *
 * PINNED: `cast(to date)` answers with an ISO STRING and never a `Date` — a
 * `Date` is a moment in a time zone, and a column is bytes a log can carry.
 * Text that is not an ISO date is absent, never a guess.
 */
export function castOf(value: Cell, target: string): Cell {
  if (target === 'number') {
    if (typeof value === 'number') return value;
    if (typeof value === 'boolean') return value ? 1 : 0;
    return numberOf(value as string);
  }
  if (target === 'string') return typeof value === 'string' ? value : String(value);
  if (typeof value !== 'string') return null;
  const at = epochDayOf(value);
  return at === null ? null : isoOf(at);
}

// ── what one argument position wants ─────────────────────────────────────────

/**
 * The want at one position, given how many arguments there are.
 *
 * `repeat: 'last'` is the ordinary rule — the final entry covers every further
 * position, which is what makes a variadic op's table row two words long.
 * `'cycle'` exists for `case` alone: its arguments alternate condition, value,
 * condition, value, and the FINAL one is the fallback, which takes the last
 * entry rather than continuing the cycle.
 */
export function wantAt(op: Op, at: number, count: number): ArgWant {
  const last = op.wants.length - 1;
  if (op.repeat === 'cycle') return at === count - 1 ? op.wants[last]! : op.wants[at % op.wants.length]!;
  return op.wants[Math.min(at, last)]!;
}

// ── the names this grammar knows and will not take ───────────────────────────

/**
 * Names that are NOT ops here, and the reason each one is not — so a person who
 * writes the obvious thing is told which door owns it rather than that the word
 * is unknown.
 *
 * Five names, and only one of them is "not yet". Two can never become ops: a
 * clock cannot be replayed. `avg` is the shortest walk of all — the average is
 * here, under the name every other reducer of this table already agrees with.
 * WHY it earns a row: `mean` is the ONE reducer whose name is not the word SQL,
 * dbt, Cube and Malloy use, so it is the one a person types wrong. `lookup` is not a missing op but an op that would
 * DUPLICATE an act — reaching a second table is `bringOver`, across a declared
 * relation, and a node that carried its own `{ table, key, value }` would be
 * naming a join nobody declared, which is the one thing the relation exists to
 * prevent (`../../def/README.md`, law 6). `distinct` is the one held for later: the
 * SQL word names the different VALUES themselves — a set, which no column can
 * hold yet — so the op that COUNTS them is `countDistinct`, and a person who
 * writes the SQL word is told which op counts rather than handed a count under
 * a name that will one day mean a set. The sentence names the door in every
 * case, so the refusal is a direction and not a wall.
 *
 * WHY a null prototype: the judge reads this table by name, and a plain object
 * would answer native code for `toString` — a refusal quoting a function body
 * at a person, under the wrong door.
 */
export const RESERVED_OPS: Readonly<Record<string, string>> = Object.freeze(
  Object.assign(Object.create(null) as Record<string, string>, {
    lookup:
      'a lookup reads a SECOND table, and only a declared relation may permit that — declare the relation and bring the column over (the bringOver act), then read it here by its name',
    today: 'a column whose value depends on when it ran cannot be replayed, so this grammar has no clock',
    now: 'a column whose value depends on when it ran cannot be replayed, so this grammar has no clock',
    distinct: 'distinct names the different values themselves, a set this grammar cannot hold yet — to COUNT them, write countDistinct',
    avg: 'this grammar names the average mean — write mean',
  }),
);
