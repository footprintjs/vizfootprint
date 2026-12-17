import type { Actor } from 'vizfootprint/cause';
import { isClearAll } from 'vizfootprint/branches';
import { PROPOSAL_LANE } from 'vizfootprint/prose';
import { analysisLaneWords, commitWords } from 'vizfootprint/session';
import type { ClearedView } from '../model/commits.js';
import type { RawPollCommit } from '../session/sources.js';
import { stampOf, resourceStampOf } from './versions.js';

export interface RawCommit {
  /** The data versions this commit was true of (table → version), when the tables declare sources. */
  readonly data?: Readonly<Record<string, string>>;
  /** The resource versions it was true of (name → version), when the def declares resources. */
  readonly resources?: Readonly<Record<string, string>>;
  id: string;
  parent: string | null;
  viewId: string;
  kind: 'point' | 'interval' | 'cell' | 'match' | 'neighbourhood';
  field: string;
  value: unknown;
  /** kind:'cell' only (D30). */
  fields?: readonly [string, string];
  clears?: readonly ClearedView[];
  actor: Actor;
  intent?: string;
  correlationId?: string;
  replayedFrom?: string;
  revertOf?: string;
  conflicts?: readonly string[];
}

/** The most characters of one column name or one value a label shows; the commit log's chip prints it whole. */
const LABEL_TEXT = 60;

/** `text` on one line, read by character, so a cut never leaves half of one. It stops at the cut: a cell can hold a book. */
function shortened(text: string): string {
  const line: string[] = [];
  for (const character of text) {
    const next = /\s/.test(character) ? ' ' : character;
    if (next === ' ' && line.at(-1) === ' ') continue;
    if (line.length === LABEL_TEXT) {
      line[LABEL_TEXT - 1] = '…';
      break;
    }
    line.push(next);
  }
  return line.join('');
}

/** A short, safe label for a chip/dot — never a raw value dump. */
export function commitLabel(c: RawCommit): string {
  const { field, viewId, clears } = c;
  if (viewId.startsWith('prose:')) {
    // the prose plane: a view's words — a proposal-lane commit (field `<slot>:proposal`) is a PROPOSAL, not the words
    const subject = viewId.slice('prose:'.length);
    return field.endsWith(PROPOSAL_LANE) ? `propose ${subject}.${field.slice(0, -PROPOSAL_LANE.length)}` : `describe ${subject}.${field}`;
  }
  // encoding plane: a binding SET (a swap) lands as one commit whose field is the `*` marker
  if (viewId.startsWith('encoding:') && field === '*') return `reencode ${viewId.slice('encoding:'.length)} (several channels)`;
  if (isClearAll({ viewId, clears })) return 'clear all'; // a clear of several selections in one commit: the one id AND what it cleared, never the id alone
  if (viewId.startsWith('layout:')) return 'layout'; // LY-1: an arrangement note ('preset'/'order'/'focus' rides field)
  if (viewId.startsWith('link:')) return 'link'; // layer 4: an edited edge (the LinkDecl rides value)
  // The two ANALYSIS lanes. Their value slot is the ACT — `{ id, table, def? }`
  // (`AnalysisAct`) — which is the record the log needs to perform the act again
  // and is not a value anyone can read: rendered as one it says `[object Object]`.
  // So the label names WHICH analysis, from the id the viewId already carries,
  // and the row reads the act. The words of the act itself are the cause's own
  // intent ("add column rate = cases / 1000"), which the row shows beside this.
  // `analysis`/`test`, named by the analysis the viewId carries: the library's one spelling, which the chip's words read too
  const lane = analysisLaneWords(field, viewId);
  if (lane !== undefined) return lane;
  if (field === '__annotation__') return 'note';
  if (viewId.startsWith('annotation:')) return `note on ${field}`;
  if (field === '__bookmark__') return 'bookmark'; // a legacy `bookmark:` commit from an older log
  if (field === '__chart__') return 'chart'; // RP-3: an agent-authored chart's spec-registration commit
  return commitWords(c, shortened); // a selection, or one channel's binding: what was chosen, in the one owner's words ("category = Formal")
}

/**
 * The commits, as either source hands them in — a live session's own records
 * or the same commits off the wire — into the adapter's `RawCommit` rows.
 *
 * ONE mapper, per the checklist below: this body was written twice, once per
 * source, byte for byte. Two copies of a mapper are two chances for a field to
 * reach the polled cockpit and not the in-process one (or the reverse), which
 * is the failure the checklist's rule 2 exists to prevent.
 */
export function mapCommits(records: readonly RawPollCommit[]): RawCommit[] {
  return records.map((r) => ({
    id: r.id,
    parent: r.parent,
    viewId: r.viewId,
    kind: r.kind,
    field: r.field,
    value: r.value,
    fields: r.fields,
    // a clear of several selections names what it cleared; a wire that sends no list sends none
    ...(Array.isArray(r.clears) ? { clears: r.clears } : {}),
    actor: (r.cause?.requestedBy ?? 'system') as Actor,
    intent: r.cause?.intent,
    correlationId: r.correlationId,
    replayedFrom: r.cause?.replayedFrom,
    revertOf: r.cause?.revertOf,
    ...stampOf(r.data),
    ...resourceStampOf(r.resources),
    conflicts: r.cause?.conflicts,
  }));
}
