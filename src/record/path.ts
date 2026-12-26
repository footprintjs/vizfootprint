import { slugForCommit } from '../branches/slug.js';
import { verbOf } from '../branches/features.js';
import { CHART_VIEW_PREFIX } from '../branches/fold.js';
import type { CommitRecord } from '../log/index.js';
import { parseCommitLog } from '../log/commit/parse.js';
import { escapeQuote } from '../name/quote.js';
import { SessionRecordError } from './types.js';

/** One step of a path: a commit, and how the record names it. */
export interface Step {
  readonly commit: CommitRecord;
  /** The verb of the commit, or what landed where no verb did. */
  readonly verb: string;
  /** `<verb>#<place>`. The place is where the commit stands in the log, counted from 1, and never read from its id. */
  readonly id: string;
  /** What the step did, in the words that name a path born there. */
  readonly name: string;
}

/** The steps of a path, first step first, and whether a name is a commit of the log, on this path or on another one. */
export interface Path {
  readonly steps: readonly Step[];
  isCommit(name: string): boolean;
}

/**
 * ONE PATH OF A LOG. The log is judged as every door judges one that comes from outside, and it has to
 * be in the order in which its commits landed: a place that is counted in another order would name another step.
 */
export function pathOf(log: unknown, to: string | null | undefined): Path {
  const records = judged(log);
  const places = new Map<string, number>();
  for (const { id, parent } of records) {
    if (parent !== null && !places.has(parent)) throw new SessionRecordError(`commit ${escapeQuote(id)} stands before its parent ${escapeQuote(parent)}, so this log is not in the order in which its steps landed`);
    places.set(id, places.size + 1);
  }
  const last = to === undefined ? (records.at(-1)?.id ?? null) : to;
  if (last !== null && !places.has(last)) throw new SessionRecordError(`the log has no commit ${escapeQuote(String(last))}, so no path ends there`);
  const steps: Step[] = [];
  for (let at = last; at !== null; ) {
    const place = places.get(at)!;
    const commit = records[place - 1]!;
    steps.push(stepOf(commit, place));
    at = commit.parent;
  }
  return { steps: steps.reverse(), isCommit: (name) => places.has(name) };
}

function stepOf(commit: CommitRecord, place: number): Step {
  const verb = verbOf(commit) ?? (commit.viewId.startsWith(CHART_VIEW_PREFIX) ? 'chart' : 'bookmark');
  return { commit, verb, id: `${verb}#${place}`, name: slugForCommit(commit) };
}

function judged(log: unknown): readonly CommitRecord[] {
  const parsed = parseCommitLog(typeof log === 'string' ? fromText(log) : log);
  if (!parsed.ok) throw new SessionRecordError(parsed.problems.join('; '));
  return parsed.records;
}

function fromText(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new SessionRecordError('the log is not JSON');
  }
}
