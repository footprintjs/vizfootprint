import type { Actor, Cause } from '../../../cause/index.js';
import type { AgentCallIdentity } from '../../../log/index.js';
import type { Approved } from '../../approvedAct.js';
import {
  NOTE_PROSE_PREFIX,
  isNoteSubject,
  PROSE_SLOTS,
  proseRefuses,
  proseStatus,
  validateProseRecord,
  type ClaimCheck,
  type ProseRecord,
  type ProseSlot,
  type ProseStatus,
} from '../../../prose/index.js';
import { claimKey } from '../../claims/index.js';
import { surfaceOf } from '../../layers.js';
import type { ColumnFacet, DispatchResult, NoteInfo } from '../../types.js';
import type { LiveSession } from '../state.js';
import type { ProseWorldNow } from './world.js';
import { withPublication } from '../changes/publication.js';
import { heldGuard } from '../changes/guards.js';
import { effectiveColumnsOf } from '../read/columns.js';
import { sessionPlace, tableFor } from '../read/views.js';
import { reject } from '../changes/refusal.js';
import { foldProse } from './fold.js';
import { proseGuards, proseWorld } from './validate.js';
import { landProse } from './land.js';
import { claimChecksHere } from './claims.js';
import { resolveEncodings } from '../read/encodings.js';

/** The live selections as JSON-safe data — what a caption's basis is compared against. */
export function filtersNow(session: LiveSession): Readonly<Record<string, unknown>> {
  return Object.fromEntries([...session.activeFilters.entries()].map(([viewId, clause]) => [viewId, { ...clause }]));
}

/** Every slot a view carries at the cursor, in slot order, each with its staleness judged against what is on screen. */
export function proseOf(session: LiveSession, viewId: string, facets: readonly ColumnFacet[], shared?: ProseWorldNow, checks?: ReadonlyMap<string, readonly ClaimCheck[]>): ProseStatus[] {
  const slots = session.activeProse.get(viewId);
  if (slots === undefined || slots.size === 0) return [];
  const place = sessionPlace(session, viewId); // undefined for the dashboard subject and a note — neither binds anything, and neither has a surface
  const surface = place === undefined ? undefined : surfaceOf(place, viewId); // a layer's own, never the frame's
  const now = {
    ...(shared ?? proseWorldNow(session, facets)),
    encodings: proseEncodingsNow(session, viewId, facets),
    ...(surface !== undefined ? { surface } : {}),
  };
  return PROSE_SLOTS.filter((slot) => slots.has(slot)).map((slot) => proseStatus(slot, slots.get(slot)!, now, checks?.get(claimKey(viewId, slot))));
}

/** The part of the staleness world every subject shares at one cursor — built once per overview, not once per note. */
export function proseWorldNow(session: LiveSession, facets: readonly ColumnFacet[]): ProseWorldNow {
  return { filters: filtersNow(session), columns: new Set(facets.map((f) => f.field)), analyses: new Set(session.runtime.analyses.keys()) };
}

/** The notes with words at the cursor: a note whose every slot went back to nothing is gone (its commits stay). */
export function notesInfo(session: LiveSession, facets: readonly ColumnFacet[], checks: ReadonlyMap<string, readonly ClaimCheck[]>): NoteInfo[] {
  const out: NoteInfo[] = [];
  const shared = proseWorldNow(session, facets);
  for (const subject of session.activeProse.keys()) {
    if (!isNoteSubject(subject)) continue;
    const prose = session.proseOf(subject, facets, shared, checks);
    if (prose.length === 0) continue;
    out.push({ id: subject.slice(NOTE_PROSE_PREFIX.length), prose, proposals: session.proposalsOf(subject) });
  }
  return out;
}

/** What a prose subject SHOWS at the cursor: a layer's declared bindings, a surfaced view's effective bindings, an unsurfaced view's own, the dashboard's nothing. */
export function proseEncodingsNow(session: LiveSession, viewId: string, facets: readonly ColumnFacet[]): Readonly<Record<string, string>> {
  const place = sessionPlace(session, viewId);
  if (place === undefined) return {}; // the dashboard or a note — both bind nothing, so neither has a surface to read (proseGuards admits no other unknown id)
  // a LAYER's bindings are the ones the fold carries under ITS address — the declared `initial`,
  // which no `reencode` can move. Reading the VIEW's fold here (the line below) would report every
  // layer's words stale the instant they were written.
  if (place.layer !== undefined) return session.viewEncodings(viewId);
  return place.view.encoding !== undefined ? resolveEncodings(session, facets).get(viewId)!.bindings : session.viewEncodings(viewId);
}

/**
 * The `describe` verb (the chart text layer's dispatch door): one slot of one
 * view set to a record — judged by the one prose validator against the
 * columns on this branch and the declared analyses, refused as a gap with
 * the sentence — or null, back to the def's own words. One commit under
 * `prose:${viewId}`, field = the slot, last-wins per slot; undo restores
 * the prior words, seek shows whatever was said at that point.
 */
export async function doDescribe(session: LiveSession,
  viewId: string,
  slot: ProseSlot,
  record: ProseRecord | null,
  cause: Cause,
  as: Actor | undefined,
  intent: DispatchResult['intent'],
  correlationId: string | undefined,
  agentCall?: AgentCallIdentity,
  approved?: Approved,
): Promise<DispatchResult> {
  return withPublication(session, 'describe', async (publication) => {
    const gap = proseGuards(session, viewId, slot, 'describe');
    if (gap !== null) return reject(session, 'describe', intent, gap, as);
    const table = tableFor(session, viewId); // a layer's words are judged against the columns it reads
    const cols = await effectiveColumnsOf(session, table);
    if ('rejected' in cols) return reject(session, 'describe', intent, session.gapLedger.file('needs-backend-data', 'describe', cols.rejected, viewId), as);
    if (record !== null && record.author?.kind === 'humanEdited' && record.basis !== undefined) {
      // (words sent with no author are refused below, in the validator's sentence)
      // a person edited an agent's words looking at THIS screen: the basis keeps the keys the agent stated,
      // re-stamped to what is on screen now — so the edit is judged fresh, and goes stale on its own terms
      const effective = proseEncodingsNow(session, viewId, session.runtime.encoding.facetsOf(table, cols));
      const { editedFrom: prior, ...stated } = record.basis; // the agent's ORIGINAL evidence survives every edit, kept once — never nested
      record = {
        ...record,
        basis: {
          ...stated,
          ...(stated.encodings !== undefined ? { encodings: effective } : {}),
          ...(stated.filters !== undefined ? { filters: filtersNow(session) } : {}),
          atCommit: session._cursor,
          editedFrom: prior ?? stated,
        },
      };
    }
    if (record !== null) {
      const problems = validateProseRecord(viewId, slot, record, proseWorld(session, cols, 'set'));
      if (proseRefuses(problems)) {
        return reject(session, 'describe', intent, session.gapLedger.file('guard-failed', 'describe', problems.map((p) => p.sentence).join('; '), slot), as);
      }
    }
    // an approval's position is judged again here, with nothing awaited before the commit
    const moved = heldGuard(session, 'describe', viewId, approved?.asOf, publication.readAt, intent, as);
    if (moved !== null) return moved;
    const commit = landProse(session, publication, viewId, slot, record, cause, as, correlationId, agentCall, approved);
    foldProse(session, viewId, slot, record);
    const described = session.proseOf(viewId, session.runtime.encoding.facetsOf(table, cols), undefined, await claimChecksHere(session)).find((p) => p.slot === slot) ?? null;

    return { ok: true, verb: 'describe', intent, commit, described };
  });
}
