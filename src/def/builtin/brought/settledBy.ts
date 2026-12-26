import { frozenCopy } from '../../../detach/index.js';
import { isObject } from '../../record.js';
import type { BuiltinAnalysisContext } from '../context.js';
import { ask } from './ask.js';
import type { CalculationKind, CalculationRecord } from './contract.js';

/**
 * The record with what a page's kind fills in for it. It is asked again when a saved session is opened, for the record that it
 * filled in the first time. If the second answer were another one, the opened session would show other numbers than its log says,
 * and nobody would see it. So it may only fill in what a record leaves out, and has nothing to add to its own answer.
 */
export function settledBy(kind: CalculationKind, record: CalculationRecord, context: BuiltinAnalysisContext): CalculationRecord {
  const asked = <T>(answer: () => T): T => ask(kind.builtin, 'settled', answer);
  const settle = (one: CalculationRecord): CalculationRecord => {
    const answer = asked(() => kind.settled!(one, context));
    return asked(() => frozenCopy(answer)); // apart, so that a promise is told from what cannot be copied
  };
  const once = settle(record);
  if (!isObject(once)) return once; // no record at all, which the judge says next
  const again = settle(once);
  const odd = asked(() => new Set([...changed(record, once), ...changed(once, again), ...changed(again, once)]));
  if (odd.size === 0) return once;
  throw new Error(`the kind "${kind.builtin}" may only fill in what a record leaves out (\`settled\`), and the same whenever it is asked: it changed ${[...odd].map((name) => `"${name}"`).join(', ')}`);
}

/** The options of a record that the other one does not have, or has otherwise. */
function changed(record: unknown, other: unknown): readonly string[] {
  const [options, others] = [record, other].map((one) => (isObject(one) ? one : {}));
  return Object.entries(options!).filter(([name, value]) => value !== undefined && !same(value, others![name])).map(([name]) => name);
}

/** A record is data, and two values of it are the same when their text is. */
const same = (one: unknown, other: unknown): boolean => one === other || JSON.stringify(one) === JSON.stringify(other);
