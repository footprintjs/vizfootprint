import type { ApplyResult } from '../narrow.js';
import type { Reply } from './wire.js';

type Overlay = (previous: Reply, delta: Reply) => ApplyResult;

const refusal = (): ApplyResult => ({
  ok: false, detail: 'The held overview does not match this reply. Request a fresh unrestricted overview.',
});
const object = (value: unknown): Reply | undefined =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Reply : undefined;
const position = (value: unknown): value is string =>
  typeof value === 'string' && /^r-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);
function complete(value: Reply): boolean {
  return value.ok === true && value.overviewCoverage === 'complete' && !Object.hasOwn(value, 'omitted');
}

/** The caller enrolls explicitly and keeps only complete snapshots from its own trusted port. */
export function consumeOverview(previous: Reply | undefined, reply: Reply, overlay: Overlay): ApplyResult {
  const next = object(reply.basis);
  if (!next || !position(next.readPosition) || typeof next.session !== 'string' || typeof next.revision !== 'string') {
    return refusal();
  }
  const since = object(reply.since);
  if (complete(reply) && (!Object.hasOwn(reply, 'since') ||
      (since?.served === 'full' && since.reason === 'not-held'))) {
    const { since: _delivery, ...answer } = reply;
    return { ok: true, answer };
  }
  if (reply.ok !== true || reply.overviewCoverage !== 'delta' || since?.served !== 'delta' ||
      !previous || !complete(previous) || Object.hasOwn(previous, 'since')) return refusal();
  const held = object(previous.basis);
  if (!held || !position(held.readPosition) || held.session !== next.session || held.revision !== next.revision) {
    return refusal();
  }
  if (held.readPosition !== since.requested) return refusal();
  if (Object.hasOwn(reply, 'omitted') &&
      (!Array.isArray(reply.omitted) || reply.omitted.some(row => object(row)?.reason !== 'unchanged-since'))) return refusal();

  const applied = overlay(previous, reply);
  if (!applied.ok) return refusal();
  return { ok: true, answer: { ...applied.answer, overviewCoverage: 'complete' } };
}
