import { DATE_UNITS, CAST_TARGETS, type ArgWant, type Op, CALENDARS } from '../ops.js';
import { wordOf, refuse, showValue, type Judged, sketchOf, ORDERED } from './ground.js';
import type { Calendar, DeriveType } from '../types.js';
import type { Agreeing } from './node.js';

/** A position that takes a word written down — the unit a date op counts in, the type a cast reads as. */
export function judgeWord(name: string, at: number, want: 'unit' | 'target', arg: unknown): void {
  const words: readonly string[] = want === 'unit' ? DATE_UNITS : CAST_TARGETS;
  const word = wordOf(arg);
  if (word !== null && words.includes(word)) return;
  const what = want === 'unit' ? 'the unit it counts in' : 'the type it reads as';
  // WHY written down and never computed: a unit that came from a cell is a column whose meaning changes row by row.
  refuse(`argument ${String(at + 1)} of the op "${name}" is ${what}, written down as one of ${words.join(', ')} — and it was given ${showValue(arg)}`);
}

/**
 * The way out of the one type disagreement that is a shape accident: an
 * ISO-shaped constant is read as a date, so beside a string it is refused —
 * and the refusal must name the cast, or it reads as the judge contradicting
 * what the person can see. Empty for every other pair.
 */
function castDoor(dated: unknown, other: Judged): string {
  const word = wordOf(dated);
  if (word === null || other !== 'string') return '';
  return ` — an ISO-shaped constant reads as a date; to compare it as text, cast it: { op: "cast", args: [{ lit: ${JSON.stringify(word)} }, { lit: "string" }] }`;
}

export function mismatch(name: string, at: number, want: ArgWant, arg: unknown, type: Judged): string {
  const head = `argument ${String(at + 1)} of the op "${name}" must be a ${want}`;
  if (type === 'absent') {
    return `${head}, and ${sketchOf(arg)} is a written-down absence, which has no type — one may stand only where an op does not pin one: inside coalesce, an if arm or a case fallback`;
  }
  return `${head}, and ${sketchOf(arg)} is a ${type}${type === 'date' ? castDoor(arg, want as Judged) : ''}`;
}

/**
 * Calendars are data: an op whose answer moves with which day a week starts on
 * MUST say which calendar counted it, and an op whose answer does not may not
 * pretend otherwise.
 */
export function judgeCalendar(declared: unknown, op: Op, name: string, args: readonly unknown[]): void {
  const byWeek = op.calendar === 'when-week' && wordOf(args[op.wants.indexOf('unit')]) === 'week';
  if (op.calendar !== 'always' && !byWeek) {
    if (declared === undefined) return;
    refuse(
      op.calendar === undefined
        ? `the op "${name}" does not count on a calendar, so it may not name one — only week, dayOfWeek and a dateTrunc by week do`
        : `a ${name} by ${String(wordOf(args[op.wants.indexOf('unit')]))} does not depend on which day a week starts, so it may not name a calendar`,
    );
  }
  if (declared === undefined) {
    refuse(`the op "${name}" must say which calendar counts its weeks — one of ${CALENDARS.join(', ')} — because a week number that does not say agrees with nothing and disagrees silently`);
  }
  if (!CALENDARS.includes(declared as Calendar)) refuse(`${showValue(declared)} is not a calendar this version knows — the calendars are ${CALENDARS.join(', ')}`);
}

/**
 * THE ONE OWNER of "what type does this op's result have", by the rule its
 * `yields` row declares — `'number'` and its fixed siblings answer themselves,
 * `'target'` answers the cast target written down, and `'args'` answers the
 * type its `same`/`ordered` arguments agreed on.
 *
 * `null` is "the rule could not be applied to these arguments". The judge never
 * sees it: it has already refused every tree that would leave the rule
 * unanswered, so its one call site takes the value. The OTHER caller
 * ({@link ../resultType.ts}) reads a tree nobody has judged yet and cannot
 * refuse anything, so it takes the `null` and answers `unknown` — which is why
 * this function is total and exported rather than an assertion inside the walk.
 */
export function yieldOf<Agreed extends DeriveType | 'open'>(op: Op, args: readonly unknown[], agreed: Agreed | null): DeriveType | Agreed | null {
  if (op.yields === 'target') {
    // WHY re-checked here rather than trusted from judgeWord: the total reader never ran judgeWord,
    // so the one owner of the rule has to answer for a `cast` whose target is not a target word.
    const target = wordOf(args[op.wants.indexOf('target')]);
    return CAST_TARGETS.includes(target as (typeof CAST_TARGETS)[number]) ? (target as DeriveType) : null;
  }
  if (op.yields !== 'args') return op.yields;
  return agreed;
}

/** Every `same`/`ordered` position settles on ONE type, which is `open` when nothing beside the open ones says it. */
export function agreedOn(op: Op, name: string, agreeing: readonly Agreeing[]): DeriveType | 'open' {
  let agreed: DeriveType | null = null;
  let first: unknown;
  let open = false;
  for (const entry of agreeing) {
    if (entry.type === 'absent') continue;
    if (entry.type === 'open') {
      open = true;
    } else if (agreed === null) {
      agreed = entry.type;
      first = entry.node;
    } else if (entry.type !== agreed) {
      const door = entry.type === 'date' ? castDoor(entry.node, agreed) : agreed === 'date' ? castDoor(first, entry.type) : '';
      refuse(`the op "${name}" needs its arguments to be of ONE type, and ${sketchOf(entry.node)} is a ${entry.type} where ${sketchOf(first)} is a ${agreed}${door}`);
    }
  }
  if (agreed === null && open) return 'open';
  if (agreed === null) refuse(`the op "${name}" was given nothing but absences, so nothing in it says what type the column would be`);
  if (op.wants.includes('ordered') && !ORDERED.includes(agreed)) {
    refuse(`the op "${name}" puts its arguments in an order, and a ${agreed} has none — the types that do are ${ORDERED.join(', ')}`);
  }
  return agreed;
}
