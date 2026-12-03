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

/** Plan an exact delta, complete replacement or standalone partial. Publication stays with the reader. */
export function planOverview(full: FullOverview, snapshot: string, asked: OverviewRequest, prior: FullOverview | undefined,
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
      if (!rebuilt.ok || JSON.stringify(rebuilt.answer) !== JSON.stringify(current)) return undefined;
      const reply = fitReply(delta, maxBytes);
      return reply && { reply, position: { key, snapshot } };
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
  const { parts, omitted } = narrowParts(full, { wanted: asked.of });
  const since = requested === undefined ? undefined : prior === undefined
    ? { ...fallback(requested), served: 'partial' }
    : { requested, served: 'partial', reason: 'subset-requested', detail: 'This reply contains only the requested parts.' };
  const envelope = { ok: true, basis: full.basis, ...(since && { since }), overviewCoverage: 'partial', ...extra };
  const canKeepAllParts = asked.of !== undefined || extra !== undefined;
  return fitReply(packPartial(envelope, parts, omitted, maxBytes, canKeepAllParts), maxBytes);
}
