import { isPlainDate, isPlainValue, gotWhat } from '../plainValue.js';
import { judgeMarker, ONE_BOUND } from './markers.js';
import { type EndNames, PLAIN_NAMES, NOT_A_PAIR, newRangeIssue, CELL_SIDE } from './comparison.js';
import { Problems } from '../../meaning/problems.js';
import { readList } from '../../meaning/readData.js';

/** A date of our own, at the same moment: what a caller does to theirs later reaches nothing recorded. */
const ownDate = (value: unknown): unknown => (isPlainDate(value) ? new Date(value.getTime()) : value);

/**
 * ONE END, judged and copied in ONE read of it: a plain value as itself (a
 * date as a date of our own), a marker as a fresh `{ exclusive: v }` holding
 * the value its one judgement read, or the sentence the marker rule gives.
 */
function copyEnd(end: unknown): { readonly end: unknown } | { readonly issue: string } {
  if (isPlainValue(end)) return { end: ownDate(end) };
  const judged = judgeMarker(end);
  const issue = judged === undefined ? ONE_BOUND : 'issue' in judged ? judged.issue : undefined;
  return issue === undefined ? { end: { exclusive: ownDate((judged as { value: unknown }).value) } } : { issue: `${issue} — got ${gotWhat(end)}` };
}

/**
 * A caller's range, read once and copied as plain data — or the sentence that
 * says why it cannot be, and whether the fault is the range's SHAPE (not a
 * pair, an end no door takes) or the READING of it (a getter, a hole, a trap).
 */
export type RangeCopy =
  | { readonly ok: true; readonly range: readonly [unknown, unknown] }
  | { readonly ok: false; readonly issue: string; readonly fault: 'shape' | 'read' };

const READ_THREW = 'the range could not be read: reading it threw';

/**
 * A CALLER'S RANGE, READ ONCE AS DATA. The pair is read through the reader the
 * meaning door uses for caller input (`../meaning/readData.ts` · `readList`:
 * no getter is called, a Proxy trap that throws is a sentence), each end is
 * judged by the marker rule in the same one read, and the answer is a COPY
 * that holds nothing of the caller's (a fresh marker, a fresh `Date`). Every
 * later question is asked of the copy, and the copy is what is recorded, so a
 * range cannot be judged as one and kept as another. Never throws.
 */
export function copyRange(range: unknown, names: EndNames = PLAIN_NAMES): RangeCopy {
  try {
    if (!Array.isArray(range)) return { ok: false, issue: NOT_A_PAIR, fault: 'shape' };
    // a pair is TWO ends: its own `length` slot, read as data (no getter, no `get` trap), says so before any end is read
    if (Reflect.getOwnPropertyDescriptor(range, 'length')?.value !== 2) return { ok: false, issue: NOT_A_PAIR, fault: 'shape' };
    const problems = new Problems();
    const items = readList(range, 2, { subject: 'the range', path: 'range', one: 'end', many: 'ends' }, problems);
    if (problems.count > 0) return { ok: false, issue: problems.sentences()[0]!, fault: 'read' };
    if (items!.length !== 2) return { ok: false, issue: NOT_A_PAIR, fault: 'shape' };
    const ends = [copyEnd(items![0]!.value), copyEnd(items![1]!.value)] as const;
    for (const at of [0, 1] as const) {
      const one = ends[at];
      if ('issue' in one) return { ok: false, issue: `${names(at)}: ${one.issue}`, fault: 'shape' };
    }
    return { ok: true, range: [(ends[0] as { end: unknown }).end, (ends[1] as { end: unknown }).end] };
  } catch {
    return { ok: false, issue: READ_THREW, fault: 'read' };
  }
}

/**
 * {@link copyRange} then {@link newRangeIssue}, for an act door that asks both
 * at once (the agent's admission): the sentence, or `null`. Never throws,
 * whatever it is handed.
 */
export function judgeNewRange(range: unknown, names: EndNames = PLAIN_NAMES): string | null {
  const copy = copyRange(range, names);
  return copy.ok ? newRangeIssue(copy.range, names) : copy.issue;
}

/** A cell's two sides, read once: the plain copy, or the sentence. */
export type CellCopy = { readonly ok: true; readonly values: readonly [unknown, unknown] } | { readonly ok: false; readonly issue: string };

/**
 * A CELL'S TWO SIDES, READ ONCE AS DATA — the cell door's {@link copyRange}.
 * `values` is read through `readList`, each side once: one plain value (a
 * date of our own), or a range side copied by {@link copyRange}. The copy is
 * what the door judges, stores and commits. A side that is neither keeps the
 * door's own sentence ({@link CELL_SIDE}, `— got …`); a side that cannot be
 * read is named (`the x side: …`). Never throws. A range side is judged by
 * the rule for a new act after this ({@link newRangeIssue}).
 */
export function copyCellValues(values: unknown, names: EndNames = PLAIN_NAMES): CellCopy {
  try {
    const problems = new Problems();
    const items = readList(values, 2, { subject: "the cell's value", path: 'values', one: 'side', many: 'sides' }, problems);
    if (problems.count > 0) return { ok: false, issue: problems.sentences()[0]! };
    if (items!.length !== 2) return { ok: false, issue: "a cell's value is a pair, [x side, y side]" };
    const copy: unknown[] = [];
    for (const { index, value: side } of items!) {
      if (isPlainValue(side)) {
        copy.push(ownDate(side));
        continue;
      }
      if (!Array.isArray(side)) return { ok: false, issue: `${CELL_SIDE} — got ${gotWhat(side)}` };
      const range = copyRange(side, names);
      if (!range.ok) return { ok: false, issue: range.fault === 'shape' ? `${CELL_SIDE} — got an array` : `the ${index === 0 ? 'x' : 'y'} side: ${range.issue}` };
      copy.push(range.range);
    }
    return { ok: true, values: [copy[0], copy[1]] };
  } catch {
    return { ok: false, issue: "the cell's value could not be read: reading it threw" };
  }
}
