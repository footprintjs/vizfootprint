import { declaredUnchanged, isMadeFrom, omittedRows, sameSession } from '../admitDelta.js';
import { asPlainObject as object } from '../plainObject.js';
import type { ApplyResult } from '../narrow.js';
import type { Reply } from './wire.js';

type Overlay = (previous: Reply, delta: Reply) => ApplyResult;

const refusal = (): ApplyResult => ({
  ok: false, detail: 'The held overview does not match this reply. Request a fresh unrestricted overview.',
});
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
  if (!held || !position(held.readPosition) || !sameSession(held, next)) return refusal();
  if (held.readPosition !== since.requested) return refusal();
  if (!omittedRows(reply)?.every(declaredUnchanged)) return refusal();
  if (!isMadeFrom(previous, since)) return refusal();

  const applied = overlay(previous, reply);
  if (!applied.ok) return refusal();
  return { ok: true, answer: { ...applied.answer, overviewCoverage: 'complete' } };
}
