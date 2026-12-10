/**
 * THE SELECTIONS ONE COMMIT CLEARED — `CommitRecord.clears`, the shape, its
 * judge and its copy.
 *
 * A "clear all" is one act, so it is one commit: the commit names every
 * selection it cleared, each as its own clear would name it (the view, the
 * kind, the field, and the two columns of a pair kind). The log reads nothing
 * else of it: it mints one cleared clause per entry for the selection port, so
 * every view's listeners hear its clear, and it keeps the list on the record.
 * Which identity such a commit lands under, and how a fold reads it, are the
 * session's and the branch fold's (`../branches/fold.ts` · `CLEAR_ALL_VIEW_ID`).
 *
 * Absent on every other commit, so every record written before it is the bytes
 * it always was.
 */
import { isPairKind } from '../data/types.js';
import { deepFreeze } from '../detach/index.js';

/** One selection a commit cleared: the view it was on, its kind, its field (a pair kind's joint label) and, for a pair kind, its two columns. */
export interface ClearedSelection {
  readonly viewId: string;
  readonly kind: 'point' | 'interval' | 'cell' | 'match' | 'neighbourhood';
  readonly field: string;
  readonly fields?: readonly [string, string];
}

const CLEARED_KINDS: ReadonlySet<string> = new Set(['point', 'interval', 'cell', 'match', 'neighbourhood']);
const CLEARED_KEYS: ReadonlySet<string> = new Set(['viewId', 'kind', 'field', 'fields']);

/** Everything wrong with a record's `clears`, in reading order. Empty = well-formed. */
export function clearsProblems(raw: unknown): string[] {
  if (!Array.isArray(raw) || raw.length === 0) return ['clears, if present, must be a non-empty list of the selections the commit cleared'];
  const problems: string[] = [];
  const views = new Set<string>();
  raw.forEach((entry: unknown, i) => {
    const at = `clears[${i}]`;
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
      problems.push(`${at} must be an object`);
      return;
    }
    const e = entry as Record<string, unknown>;
    for (const key of Object.keys(e)) if (!CLEARED_KEYS.has(key)) problems.push(`${at} has an unknown key "${key}"`);
    if (typeof e.viewId !== 'string' || e.viewId.length === 0) problems.push(`${at}.viewId must be a non-empty string`);
    else if (views.has(e.viewId)) problems.push(`${at}.viewId "${e.viewId}" is named twice — a view holds one selection`);
    else views.add(e.viewId);
    if (typeof e.kind !== 'string' || !CLEARED_KINDS.has(e.kind)) problems.push(`${at}.kind must be one of ${[...CLEARED_KINDS].join('|')}`);
    if (typeof e.field !== 'string') problems.push(`${at}.field must be a string`);
    const hasFields = 'fields' in e;
    if (hasFields && !(Array.isArray(e.fields) && e.fields.length === 2 && e.fields.every((f) => typeof f === 'string'))) {
      problems.push(`${at}.fields, if present, must be exactly two column names`);
    }
    if (typeof e.kind === 'string' && isPairKind(e.kind) && !hasFields) problems.push(`${at} is a ${e.kind}, and needs \`fields\` — the two columns it names together`);
  });
  return problems;
}

/** A detached, frozen copy of a well-formed list (never the caller's arrays): only the named keys survive. */
export function copyClears(list: readonly ClearedSelection[]): readonly ClearedSelection[] {
  return deepFreeze(
    list.map((e) => ({
      viewId: e.viewId,
      kind: e.kind,
      field: e.field,
      ...(e.fields !== undefined ? { fields: [e.fields[0], e.fields[1]] as [string, string] } : {}),
    })),
  );
}
