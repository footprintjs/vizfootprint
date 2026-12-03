import { answerName } from '../answerName.js';
import type { FullOverview } from '../overviewReader.js';
import { applySurfaceDelta, narrowParts } from '../narrow.js';
import { packPartial } from './pack.js';
import type { OverviewRequest } from './request.js';
import { fitReply, type Reply } from './wire.js';

export interface PendingOverview {
  readonly reply: Reply;
  readonly position?: { readonly key: string; readonly snapshot: string };
}

const complete = (full: FullOverview, position: string): Reply => ({
  ...full, basis: { ...full.basis, readPosition: position }, overviewCoverage: 'complete',
});

const fallback = (requested: string) => ({ requested, reason: 'not-held',
  detail: 'The requested position is unavailable.' });

/**
 * Why no delta is served from a position this port holds. The reply's `since`
 * carries it after `requested` and `served` ("full" or "partial", never "delta").
 */
const notServed = (exact: boolean) => ({
  reason: 'delta-not-served',
  detail: exact ? 'A delta from the requested position does not fit the reply budget.'
    : 'A delta from the requested position would not rebuild this answer exactly.',
});

type Disclosure = (served: 'full' | 'partial') => Reply;

/**
 * The reply to a request with `since` when no delta is served: the reply the
 * same request gets without `since`, with `since` added where a port puts it
 * (last on a complete reply, after `basis` on a partial one) when that still
 * fits, else that reply as it is, with no `since`. So on a budgeted port a
 * `since` never changes which parts a reply carries or the `omitted` list; on
 * a paging port the room that `since` takes may leave a few path events out of
 * `paths.events` (they are still read by paging).
 */
function repeatSince(bare: Reply, disclosure: Disclosure | undefined, maxBytes: number): Reply {
  if (!disclosure) return bare;
  if (bare.overviewCoverage === 'complete') return fitReply({ ...bare, since: disclosure('full') }, maxBytes) ?? bare;
  const { ok, basis, ...rest } = bare;
  return fitReply({ ok, basis, since: disclosure('partial'), ...rest }, maxBytes) ?? bare;
}

/**
 * Plan an exact delta, complete replacement or standalone partial. Publication stays with the reader.
 *
 * A request with `since` that is not served a delta gets the reply the same
 * request gets without `since`, the same parts and the same `omitted` list,
 * and its `since` says why when there is room for it (`repeatSince`). So such
 * a request is never refused where the same request without `since` is served
 * (a `since` longer than a position is refused earlier, in its own sentence).
 */
export function planOverview(full: FullOverview, snapshot: string, asked: OverviewRequest, prior: FullOverview | undefined,
  position: () => string, maxBytes: number): PendingOverview | undefined {
  const requested = asked.since;
  if (asked.of !== undefined) {
    const reply = planPartialOverview(full, asked, prior, maxBytes);
    return reply && { reply };
  }
  const key = position();
  const current = complete(full, key);
  let disclosure: Disclosure | undefined;
  if (requested !== undefined && prior !== undefined) {
    const { parts, omitted } = narrowParts(full, { previous: prior });
    const delta = { ok: true, ...parts, basis: current.basis, since: { requested, served: 'delta', madeFrom: answerName(prior) },
      ...(omitted.length && { omitted }), overviewCoverage: 'delta' };
    const rebuilt = applySurfaceDelta(complete(prior, requested), delta, { budgetedOverview: true });
    const exact = rebuilt.ok && JSON.stringify(rebuilt.answer) === JSON.stringify(current);
    const reply = exact ? fitReply(delta, maxBytes) : undefined;
    if (reply) return { reply, position: { key, snapshot } };
    disclosure = served => ({ requested, served, ...notServed(exact) });
  } else if (requested !== undefined) {
    disclosure = served => ({ ...fallback(requested), served });
  }
  const whole = fitReply(current, maxBytes);
  if (whole) return { reply: repeatSince(whole, disclosure, maxBytes), position: { key, snapshot } };
  const partial = packOverview(full, undefined, maxBytes);
  return partial && { reply: repeatSince(partial, disclosure, maxBytes) };
}

/** A partial reply. To a request with `since`, the one the same request gets without it, plus `since` where it fits (`repeatSince`). */
export function planPartialOverview(full: FullOverview, asked: OverviewRequest, prior: FullOverview | undefined,
  maxBytes: number, extra?: Reply): Reply | undefined {
  const requested = asked.since;
  const bare = packOverview(full, asked.of, maxBytes, extra);
  if (!bare || requested === undefined) return bare;
  return repeatSince(bare, prior === undefined ? served => ({ ...fallback(requested), served })
    : served => ({ requested, served, reason: 'subset-requested', detail: 'This reply contains only the requested parts.' }), maxBytes);
}

function packOverview(full: FullOverview, wanted: OverviewRequest['of'], maxBytes: number, extra?: Reply): Reply | undefined {
  const { parts, omitted } = narrowParts(full, { wanted });
  const envelope = { ok: true, basis: full.basis, overviewCoverage: 'partial', ...extra };
  const canKeepAllParts = wanted !== undefined || extra !== undefined;
  return fitReply(packPartial(envelope, parts, omitted, maxBytes, canKeepAllParts), maxBytes);
}
