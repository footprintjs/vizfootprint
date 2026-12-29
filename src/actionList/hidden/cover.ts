/**
 * WHAT AN ASSISTANT HEARS. A value of a hidden column stands under the name of the column, as in a row, or beside it, as in
 * `{ field: 'pay', value: 918 }`. Both are covered, and the name stays: an assistant shall know that something is there.
 */
import { isPlainObject } from '../../agent/plainObject.js';
import { WINDOW_FIELD } from '../../session/viewWindow.js';
import { asksForHidden } from './asked.js';
import type { HiddenNames } from './names.js';

export const COVERED = 'REDACTED';

/** Where an answer says which column it speaks of. */
const NAMES_A_COLUMN = ['field', 'fields', 'column', 'target'];

/** What can stand beside that name and tells no value. Anything else there is covered, so what an answer gains later is covered too. */
const TELLS_NO_VALUE = new Set([
  ...NAMES_A_COLUMN,
  ...['actorMeta', 'agentCall', 'approval', 'by', 'cause', 'channel', 'clearedBy', 'clientViewIds', 'code', 'commitId', 'computedBy', 'data', 'id', 'keeps', 'kind'],
  ...['of', 'ok', 'op', 'parent', 'parentCommitId', 'reaches', 'released', 'requestedBy', 'rows', 'table', 'ts', 'type', 'viewId'],
]);

/** What a chart shows of its axes, and the words about it, name no column. The channels beside them do. */
const TELLS_A_ZOOM = new Set(['window', 'windowNote']);

/** In the log a zoom is a text, `{"x":{"field":"pay","lo":900,"hi":918}}`. */
function isZoomOnOne({ field, value }: Record<string, unknown>, hidden: HiddenNames): boolean {
  if (field !== WINDOW_FIELD || typeof value !== 'string') return false;
  try {
    return asksForHidden(JSON.parse(value), hidden);
  } catch {
    return false; // a column of this name, with words in it
  }
}

export function cover(answer: unknown, hidden: HiddenNames): unknown {
  if (Array.isArray(answer)) return answer.map((each) => cover(each, hidden));
  if (!isPlainObject(answer)) return answer;
  const isAboutOne = NAMES_A_COLUMN.some((name) => hidden.has(answer[name])) || isZoomOnOne(answer, hidden);
  const showsOne = asksForHidden([answer['encodings'], answer['effective']], hidden);
  const isCovered = (name: string): boolean => hidden.has(name) || (isAboutOne && !TELLS_NO_VALUE.has(name)) || (showsOne && TELLS_A_ZOOM.has(name));
  return Object.fromEntries(Object.entries(answer).map(([name, value]) => [name, value !== null && isCovered(name) ? COVERED : cover(value, hidden)]));
}
