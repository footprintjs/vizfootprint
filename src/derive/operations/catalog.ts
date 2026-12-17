import { num, isBefore, bool, leastOf, mostOf, str, day, unit } from './values.js';
import { casePhrase, isOneOf, castOf } from './arguments.js';
import { partsOf, weekOf, weekdayOf, diffOf, addOf, isoOf, truncOf } from '../dates.js';
import { counting, summing, averaging, smallest, largest, different } from './tallies.js';
import type { Op } from './contract.js';

// ── the table ────────────────────────────────────────────────────────────────

/** The three types `cast` can be asked for, in the order a refusal lists them. */
export const CAST_TARGETS = Object.freeze(['number', 'string', 'date'] as const);

const ONE = 'one argument';

const TWO = 'two arguments';

const THREE = 'three arguments';

const TWO_UP = 'two or more arguments';

const MANY = Number.POSITIVE_INFINITY;

/**
 * Every op, by name. Adding one is adding a ROW — the judge, the walker and the
 * sentence writer all read it and none of them needs an edit — plus the one
 * edit outside the table: a new row grows the vocabulary, so `OPS_VERSION`
 * (`../types.ts`) moves with it, or a record written against the new row would
 * claim to be the old vocabulary.
 *
 * The one exception, and it ends at the first release: while no build of this
 * package has been published there are no records in the wild for a version to
 * protect, so a word may still be RENAMED without moving the number — provided
 * the old word lands in {@link RESERVED_OPS} naming the new one (`distinct` ⇒
 * `countDistinct`). That redirect is a strictly better sentence than a version
 * refusal, which would refuse every sound `sum` written yesterday and send
 * nobody anywhere. After the first release the law above has no exceptions.
 */
const OPS = Object.freeze({
  // ── arithmetic ──
  add: { category: 'arithmetic', least: 2, most: 2, takes: TWO, wants: ['number', 'number'], repeat: 'last', yields: 'number', words: (a) => `${a[0]} plus ${a[1]}`, strict: true, of: (c) => num(c, 0) + num(c, 1) },
  sub: { category: 'arithmetic', least: 2, most: 2, takes: TWO, wants: ['number', 'number'], repeat: 'last', yields: 'number', words: (a) => `${a[0]} minus ${a[1]}`, strict: true, of: (c) => num(c, 0) - num(c, 1) },
  mul: { category: 'arithmetic', least: 2, most: 2, takes: TWO, wants: ['number', 'number'], repeat: 'last', yields: 'number', words: (a) => `${a[0]} times ${a[1]}`, strict: true, of: (c) => num(c, 0) * num(c, 1) },
  // PINNED: always float — this is `/`, and a division by zero is absent (the walker turns the infinity into the silence it really is).
  // Postgres `div(y, x)` and MySQL's `DIV` are INTEGER division and answer 3 for 7 and 2; this answers 3.5.
  div: { category: 'arithmetic', least: 2, most: 2, takes: TWO, wants: ['number', 'number'], repeat: 'last', yields: 'number', words: (a) => `${a[0]} divided by ${a[1]}`, strict: true, of: (c) => num(c, 0) / num(c, 1) },
  // PINNED: the sign follows the DIVIDEND — SQL's and JavaScript's `%`. Excel and Sheets MOD follow the DIVISOR: MOD(-7, 3) is 2 there and -1 here.
  mod: { category: 'arithmetic', least: 2, most: 2, takes: TWO, wants: ['number', 'number'], repeat: 'last', yields: 'number', words: (a) => `the remainder of ${a[0]} divided by ${a[1]}`, strict: true, of: (c) => num(c, 0) % num(c, 1) },

  // ── compare ──
  eq: { category: 'compare', least: 2, most: 2, takes: TWO, wants: ['same', 'same'], repeat: 'last', yields: 'boolean', words: (a) => `${a[0]} is ${a[1]}`, strict: true, of: (c) => c[0] === c[1] },
  ne: { category: 'compare', least: 2, most: 2, takes: TWO, wants: ['same', 'same'], repeat: 'last', yields: 'boolean', words: (a) => `${a[0]} is not ${a[1]}`, strict: true, of: (c) => c[0] !== c[1] },
  lt: { category: 'compare', least: 2, most: 2, takes: TWO, wants: ['ordered', 'ordered'], repeat: 'last', yields: 'boolean', words: (a) => `${a[0]} is less than ${a[1]}`, strict: true, of: (c) => isBefore(c[0]!, c[1]!) },
  lte: { category: 'compare', least: 2, most: 2, takes: TWO, wants: ['ordered', 'ordered'], repeat: 'last', yields: 'boolean', words: (a) => `${a[0]} is at most ${a[1]}`, strict: true, of: (c) => !isBefore(c[1]!, c[0]!) },
  gt: { category: 'compare', least: 2, most: 2, takes: TWO, wants: ['ordered', 'ordered'], repeat: 'last', yields: 'boolean', words: (a) => `${a[0]} is more than ${a[1]}`, strict: true, of: (c) => isBefore(c[1]!, c[0]!) },
  gte: { category: 'compare', least: 2, most: 2, takes: TWO, wants: ['ordered', 'ordered'], repeat: 'last', yields: 'boolean', words: (a) => `${a[0]} is at least ${a[1]}`, strict: true, of: (c) => !isBefore(c[0]!, c[1]!) },
  // PINNED: both ends included — "between 1 and 10" includes 1 and 10, the way a person reading the sentence expects.
  between: { category: 'compare', least: 3, most: 3, takes: THREE, wants: ['ordered', 'ordered', 'ordered'], repeat: 'last', yields: 'boolean', words: (a) => `${a[0]} is between ${a[1]} and ${a[2]}`, strict: true, of: (c) => !isBefore(c[0]!, c[1]!) && !isBefore(c[2]!, c[0]!) },

  // ── logic ──
  // STRICT, deliberately unlike SQL: `and(absent, false)` is absent, not false. One absence law, no three-valued exception.
  and: { category: 'logic', least: 2, most: MANY, takes: TWO_UP, wants: ['boolean'], repeat: 'last', yields: 'boolean', words: (a) => a.join(' and '), strict: true, of: (c) => c.every((v) => v === true) },
  or: { category: 'logic', least: 2, most: MANY, takes: TWO_UP, wants: ['boolean'], repeat: 'last', yields: 'boolean', words: (a) => a.join(' or '), strict: true, of: (c) => c.some((v) => v === true) },
  not: { category: 'logic', least: 1, most: 1, takes: ONE, wants: ['boolean'], repeat: 'last', yields: 'boolean', words: (a) => `not ${a[0]}`, strict: true, of: (c) => !bool(c, 0) },

  // ── conditional and absence: the four that SEE absence ──
  if: {
    category: 'conditional', least: 3, most: 3, takes: THREE, wants: ['boolean', 'same', 'same'], repeat: 'last', yields: 'args',
    words: (a) => `${a[1]} when ${a[0]}, otherwise ${a[2]}`,
    strict: false,
    of: (arms) => {
      const test = arms[0]!();
      // An absent condition is not `false`: nobody knows which arm this row belongs in.
      if (typeof test !== 'boolean') return null;
      return test ? arms[1]!() : arms[2]!();
    },
  },
  case: {
    category: 'conditional', least: 3, most: MANY, odd: true, takes: 'a condition, its value, any further condition/value pairs, and one final fallback', wants: ['boolean', 'same'], repeat: 'cycle', yields: 'args',
    words: (a) => casePhrase(a),
    strict: false,
    of: (arms) => {
      for (let at = 0; at + 1 < arms.length; at += 2) {
        const test = arms[at]!();
        if (typeof test !== 'boolean') return null;
        if (test) return arms[at + 1]!();
      }
      return arms[arms.length - 1]!();
    },
  },
  coalesce: {
    category: 'conditional', least: 2, most: MANY, takes: TWO_UP, wants: ['same'], repeat: 'last', yields: 'args',
    words: (a) => `the first of ${a.join(', ')} that is there`,
    strict: false,
    of: (arms) => {
      for (const arm of arms) {
        const value = arm();
        if (value !== null) return value;
      }
      return null;
    },
  },
  isAbsent: { category: 'conditional', least: 1, most: 1, takes: ONE, wants: ['any'], repeat: 'last', yields: 'boolean', words: (a) => `${a[0]} is absent`, strict: false, of: (arms) => arms[0]!() === null },

  // ── number ──
  // PINNED: half AWAY FROM ZERO. `Math.round` alone rounds half UP, so -0.5 would be -0 rather than -1.
  round: { category: 'number', least: 1, most: 1, takes: ONE, wants: ['number'], repeat: 'last', yields: 'number', words: (a) => `${a[0]} rounded`, strict: true, of: (c) => Math.sign(num(c, 0)) * Math.round(Math.abs(num(c, 0))) },
  abs: { category: 'number', least: 1, most: 1, takes: ONE, wants: ['number'], repeat: 'last', yields: 'number', words: (a) => `the size of ${a[0]}`, strict: true, of: (c) => Math.abs(num(c, 0)) },
  floor: { category: 'number', least: 1, most: 1, takes: ONE, wants: ['number'], repeat: 'last', yields: 'number', words: (a) => `${a[0]} rounded down`, strict: true, of: (c) => Math.floor(num(c, 0)) },
  ceil: { category: 'number', least: 1, most: 1, takes: ONE, wants: ['number'], repeat: 'last', yields: 'number', words: (a) => `${a[0]} rounded up`, strict: true, of: (c) => Math.ceil(num(c, 0)) },
  // The row-wise pair takes anything ORDERED, the way `min`/`max` do — the earlier of two dates is a date — and folds through the one order, never `Math.min` (which would also spread a long list onto the call stack).
  rowMin: { category: 'number', least: 2, most: MANY, takes: TWO_UP, wants: ['ordered'], repeat: 'last', yields: 'args', words: (a) => `the smallest of ${a.join(', ')}`, strict: true, of: leastOf },
  rowMax: { category: 'number', least: 2, most: MANY, takes: TWO_UP, wants: ['ordered'], repeat: 'last', yields: 'args', words: (a) => `the largest of ${a.join(', ')}`, strict: true, of: mostOf },

  // ── string ──
  concat: { category: 'string', least: 2, most: MANY, takes: TWO_UP, wants: ['string'], repeat: 'last', yields: 'string', words: (a) => a.join(' followed by '), strict: true, of: (c) => c.join('') },
  // PINNED: the Unicode default case mappings, never the locale-sensitive ones — a column must not change with the machine that read it.
  lower: { category: 'string', least: 1, most: 1, takes: ONE, wants: ['string'], repeat: 'last', yields: 'string', words: (a) => `${a[0]} in lower case`, strict: true, of: (c) => str(c, 0).toLowerCase() },
  upper: { category: 'string', least: 1, most: 1, takes: ONE, wants: ['string'], repeat: 'last', yields: 'string', words: (a) => `${a[0]} in upper case`, strict: true, of: (c) => str(c, 0).toUpperCase() },
  trim: { category: 'string', least: 1, most: 1, takes: ONE, wants: ['string'], repeat: 'last', yields: 'string', words: (a) => `${a[0]} without its surrounding spaces`, strict: true, of: (c) => str(c, 0).trim() },
  // PINNED: code units, the same count `length` reports everywhere else in JavaScript.
  length: { category: 'string', least: 1, most: 1, takes: ONE, wants: ['string'], repeat: 'last', yields: 'number', words: (a) => `the length of ${a[0]}`, strict: true, of: (c) => str(c, 0).length },
  contains: { category: 'string', least: 2, most: 2, takes: TWO, wants: ['string', 'string'], repeat: 'last', yields: 'boolean', words: (a) => `${a[0]} contains ${a[1]}`, strict: true, of: (c) => str(c, 0).includes(str(c, 1)) },
  startsWith: { category: 'string', least: 2, most: 2, takes: TWO, wants: ['string', 'string'], repeat: 'last', yields: 'boolean', words: (a) => `${a[0]} starts with ${a[1]}`, strict: true, of: (c) => str(c, 0).startsWith(str(c, 1)) },
  endsWith: { category: 'string', least: 2, most: 2, takes: TWO, wants: ['string', 'string'], repeat: 'last', yields: 'boolean', words: (a) => `${a[0]} ends with ${a[1]}`, strict: true, of: (c) => str(c, 0).endsWith(str(c, 1)) },
  // Scanned in place: a written-down list is read once per row and must not be copied once per row.
  in: { category: 'string', least: 2, most: MANY, takes: TWO_UP, wants: ['same'], repeat: 'last', yields: 'boolean', words: (a) => `${a[0]} is one of ${a.slice(1).join(', ')}`, strict: true, of: isOneOf },
  // PINNED: a column holds ONE value, so a split answers with one PIECE — counted from 1, and absent when there is no such piece.
  split: { category: 'string', least: 3, most: 3, takes: THREE, wants: ['string', 'string', 'number'], repeat: 'last', yields: 'string', words: (a) => `piece ${a[2]} of ${a[0]}, split on ${a[1]}`, strict: true, of: (c) => str(c, 0).split(str(c, 1))[num(c, 2) - 1] ?? null },
  // PINNED: the start counts from 1, the way a person counts characters; a start before the first, or a negative length, is absent.
  substring: {
    category: 'string', least: 3, most: 3, takes: THREE, wants: ['string', 'number', 'number'], repeat: 'last', yields: 'string',
    words: (a) => `${a[2]} characters of ${a[0]} from character ${a[1]}`,
    strict: true,
    of: (c) => {
      const from = num(c, 1);
      const many = num(c, 2);
      if (from < 1 || many < 0) return null;
      return str(c, 0).slice(from - 1, from - 1 + many);
    },
  },
  // PINNED: EVERY occurrence, not the first — and replacing nothing changes nothing, the way SUBSTITUTE answers; JavaScript's replaceAll would insert between every character.
  replace: { category: 'string', least: 3, most: 3, takes: THREE, wants: ['string', 'string', 'string'], repeat: 'last', yields: 'string', words: (a) => `${a[0]} with ${a[1]} replaced by ${a[2]}`, strict: true, of: (c) => (str(c, 1).length === 0 ? str(c, 0) : str(c, 0).replaceAll(str(c, 1), str(c, 2))) },

  // ── date ──
  year: { category: 'date', least: 1, most: 1, takes: ONE, wants: ['date'], repeat: 'last', yields: 'number', words: (a) => `the year of ${a[0]}`, strict: true, of: (c) => partsOf(day(c, 0)).year },
  month: { category: 'date', least: 1, most: 1, takes: ONE, wants: ['date'], repeat: 'last', yields: 'number', words: (a) => `the month of ${a[0]}`, strict: true, of: (c) => partsOf(day(c, 0)).month },
  week: { category: 'date', least: 1, most: 1, takes: ONE, wants: ['date'], repeat: 'last', yields: 'number', calendar: 'always', words: (a) => `the week of ${a[0]}`, strict: true, of: (c, calendar) => weekOf(day(c, 0), calendar!) },
  dayOfWeek: { category: 'date', least: 1, most: 1, takes: ONE, wants: ['date'], repeat: 'last', yields: 'number', calendar: 'always', words: (a) => `the weekday of ${a[0]}`, strict: true, of: (c, calendar) => weekdayOf(day(c, 0), calendar!) },
  dateDiff: { category: 'date', least: 3, most: 3, takes: THREE, wants: ['date', 'date', 'unit'], repeat: 'last', yields: 'number', words: (a) => `the whole ${a[2]}s from ${a[0]} to ${a[1]}`, strict: true, of: (c) => diffOf(day(c, 0), day(c, 1), unit(c, 2)) },
  dateAdd: {
    category: 'date', least: 3, most: 3, takes: THREE, wants: ['date', 'number', 'unit'], repeat: 'last', yields: 'date',
    words: (a) => `${a[1]} ${a[2]}s after ${a[0]}`,
    strict: true,
    of: (c) => {
      const to = addOf(day(c, 0), num(c, 1), unit(c, 2));
      return to === null ? null : isoOf(to);
    },
  },
  dateTrunc: { category: 'date', least: 2, most: 2, takes: TWO, wants: ['date', 'unit'], repeat: 'last', yields: 'date', calendar: 'when-week', words: (a) => `the start of the ${a[1]} containing ${a[0]}`, strict: true, of: (c, calendar) => isoOf(truncOf(day(c, 0), unit(c, 1), calendar)) },

  // ── cast ──
  cast: {
    category: 'cast', least: 2, most: 2, takes: TWO, wants: ['any', 'target'], repeat: 'last', yields: 'target',
    words: (a) => `${a[0]} read as a ${a[1]}`,
    strict: true,
    of: (c) => castOf(c[0]!, str(c, 1)),
  },

  // ── reducers: the six that fold ROWS, and the only ops that need a group ──
  // Each takes ONE argument, and that argument is an ordinary ROW tree — which
  // is what makes `sum(if(kind is "state", cases, absent))` the honest SUMIF.
  count: { category: 'reducer', least: 1, most: 1, takes: ONE, wants: ['any'], repeat: 'last', yields: 'number', words: (a) => `how many rows have ${a[0]}`, reduces: true, of: counting },
  sum: { category: 'reducer', least: 1, most: 1, takes: ONE, wants: ['number'], repeat: 'last', yields: 'number', words: (a) => `the total of ${a[0]}`, reduces: true, of: summing },
  mean: { category: 'reducer', least: 1, most: 1, takes: ONE, wants: ['number'], repeat: 'last', yields: 'number', words: (a) => `the average of ${a[0]}`, reduces: true, of: averaging },
  min: { category: 'reducer', least: 1, most: 1, takes: ONE, wants: ['ordered'], repeat: 'last', yields: 'args', words: (a) => `the smallest ${a[0]}`, reduces: true, of: smallest },
  max: { category: 'reducer', least: 1, most: 1, takes: ONE, wants: ['ordered'], repeat: 'last', yields: 'args', words: (a) => `the largest ${a[0]}`, reduces: true, of: largest },
  // PINNED: `countDistinct`, never `distinct` — this op COUNTS, and the SQL word is reserved for the op that answers the values themselves (`RESERVED_OPS`).
  countDistinct: { category: 'reducer', least: 1, most: 1, takes: ONE, wants: ['any'], repeat: 'last', yields: 'number', words: (a) => `how many different ${a[0]} there are`, reduces: true, of: different },
}) satisfies Readonly<Record<string, Op>>;

/** The name of one op of {@link OPS}. */
export type OpName = keyof typeof OPS;

/** Every op name, in the order the table declares them — and the order a refusal lists them. */
export const OP_NAMES: readonly OpName[] = Object.freeze(Object.keys(OPS) as OpName[]);

/**
 * The names of the ops that FOLD ROWS — the vocabulary a measure is written in,
 * and the only ops that need a group.
 *
 * WHY read off the table rather than typed beside it: a seventh reducer added
 * to {@link OPS} is a seventh word a person may pick, and a hand-written list
 * would be the one place that did not know. It is what a measure picker offers
 * (`ui/src/sheet/AddAggregate.tsx`) — one owner, so the screen can never offer
 * an op this grammar does not have.
 *
 * WHY `reduces` and not `category`: `reduces` is the shape discriminant the
 * judge, the walker and the group collector all branch on, and {@link OpCategory}
 * is a label nothing reads. A picker keyed on the label would be a second
 * opinion about which ops fold — and a row retitled for nicer grouping would
 * silently empty it.
 */
export const REDUCER_OPS: readonly OpName[] = Object.freeze(OP_NAMES.filter((name) => opOf(name)!.reduces === true));

/**
 * The op of a name, or `undefined` when the grammar has no such op.
 *
 * WHY an own-key test: the table is a plain object, and a bare index would
 * answer `Object.prototype.toString` for the name `toString` — a function
 * wearing the type of an op.
 */
export function opOf(name: string): Op | undefined {
  return Object.hasOwn(OPS, name) ? (OPS as Readonly<Record<string, Op | undefined>>)[name] : undefined;
}
