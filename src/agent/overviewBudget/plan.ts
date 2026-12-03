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
 * The `since` of a reply to a position this port holds, when no delta from it
 * is served: the reply is what the same request without `since` gets, and
 * `served` says which ("full" or "partial"), never "delta".
 */
const notServed = (requested: string, served: 'full' | 'partial', exact: boolean) => ({
  requested, served, reason: 'delta-not-served',
  detail: exact ? 'A delta from the requested position does not fit the reply budget.'
    : 'A delta from the requested position would not rebuild this answer exactly.',
});

/**
 * Plan an exact delta, complete replacement or standalone partial. Publication stays with the reader.
 *
 * A `since` never costs a reply: when no reply that repeats `since` fits, the
 * reply is the one the same request gets without it, and that reply carries no
 * `since` (its `overviewCoverage` says what it is). So a request with `since`
 * is refused only when the same request without it is refused too.
 */
export function planOverview(full: FullOverview, snapshot: string, asked: OverviewRequest, prior: FullOverview | undefined,
  position: () => string, maxBytes: number): PendingOverview | undefined {
  const planned = planAsked(full, snapshot, asked, prior, position, maxBytes);
  if (planned || asked.since === undefined) return planned;
  return planAsked(full, snapshot, asked.of === undefined ? {} : { of: asked.of }, undefined, position, maxBytes);
}

function planAsked(full: FullOverview, snapshot: string, asked: OverviewRequest, prior: FullOverview | undefined,
  position: () => string, maxBytes: number): PendingOverview | undefined {
  const requested = asked.since;
  if (asked.of === undefined) {
    const key = position();
    const current = complete(full, key);
    if (requested !== undefined && prior !== undefined) {
      const { parts, omitted } = narrowParts(full, { previous: prior });
      const delta = { ok: true, ...parts, basis: current.basis, since: { requested, served: 'delta', madeFrom: answerName(prior) },
        ...(omitted.length && { omitted }), overviewCoverage: 'delta' };
      const rebuilt = applySurfaceDelta(complete(prior, requested), delta, { budgetedOverview: true });
      const exact = rebuilt.ok && JSON.stringify(rebuilt.answer) === JSON.stringify(current);
      const reply = exact ? fitReply(delta, maxBytes) : undefined;
      if (reply) return { reply, position: { key, snapshot } };
      // No delta is served, so the reply is what this request gets without `since`: the whole answer when it fits.
      const whole = fitReply({ ...current, since: notServed(requested, 'full', exact) }, maxBytes) ?? fitReply(current, maxBytes);
      if (whole) return { reply: whole, position: { key, snapshot } };
      const partial = packOverview(full, asked, notServed(requested, 'partial', exact), maxBytes);
      return partial && { reply: partial };
    }
    const fullReply = requested === undefined ? current : { ...current, since: { ...fallback(requested), served: 'full' } };
    const reply = fitReply(fullReply, maxBytes);
    if (reply) return { reply, position: { key, snapshot } };
  }

  const reply = planPartialOverview(full, asked, prior, maxBytes);
  return reply && { reply };
}

export function planPartialOverview(full: FullOverview, asked: OverviewRequest, prior: FullOverview | undefined,
  maxBytes: number, extra?: Reply): Reply | undefined {
  const requested = asked.since;
  const since = requested === undefined ? undefined : prior === undefined
    ? { ...fallback(requested), served: 'partial' }
    : { requested, served: 'partial', reason: 'subset-requested', detail: 'This reply contains only the requested parts.' };
  return packOverview(full, asked, since, maxBytes, extra);
}

function packOverview(full: FullOverview, asked: OverviewRequest, since: Reply | undefined, maxBytes: number, extra?: Reply): Reply | undefined {
  const { parts, omitted } = narrowParts(full, { wanted: asked.of });
  const envelope = { ok: true, basis: full.basis, ...(since && { since }), overviewCoverage: 'partial', ...extra };
  const canKeepAllParts = asked.of !== undefined || extra !== undefined;
  return fitReply(packPartial(envelope, parts, omitted, maxBytes, canKeepAllParts), maxBytes);
}
