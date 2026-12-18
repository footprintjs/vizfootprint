import { isPlainContainer } from '../detach/deepFreeze.js';
import { nameProblem, visible } from '../name/visible.js';
import type { ConversationRef } from './types.js';

/** Only messages we write here are safe to show. Never echo a resolver error. */
export class ResultIssue extends Error {}

export function check(ok: unknown, reason: string): asserts ok {
  if (!ok) throw new ResultIssue(reason);
}

export function record(value: unknown): asserts value is Record<string, unknown> {
  check(isPlainContainer(value) && !Array.isArray(value), 'Expected plain records.');
}

/** Read labels and cells literally. Never execute getters or walk a field path. */
export function read(input: object, key: PropertyKey): unknown {
  const entry = Object.getOwnPropertyDescriptor(input, key);
  if (!entry) return undefined;
  check(entry.enumerable && 'value' in entry, 'Use plain data properties.');
  return entry.value;
}

export function text(value: unknown): string {
  check(visible(value) && value.length <= 160 &&
    !/[\x00-\x1f\x7f-\x9f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069\ufeff]/u.test(value),
  'Use nonempty names and labels of at most 160 characters without control characters.');
  return value;
}

/** Copy exactly the reference before inspecting any fields or measurements. */
export function address(value: unknown): ConversationRef {
  record(value);
  const conversation = text(read(value, 'conversation'));
  const resultId = text(read(value, 'resultId'));
  const revision = read(value, 'revision');
  check(typeof revision === 'number' && Number.isSafeInteger(revision) && revision >= 0,
    'Use a nonnegative safe integer revision.');
  return Object.freeze({ conversation, resultId, revision });
}

/** Bound fields follow the same spelling rules as definition names. */
export function fieldName(value: unknown) {
  check(typeof value === 'string' && !nameProblem(value), 'Choose distinct visible field names.');
  return value;
}
