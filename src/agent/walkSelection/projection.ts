import type { SettledWalk, WalkAddress } from '../../session/walkSelection/source.js';
import { isKnownWalk } from '../../session/walkNames.js';
import { fitReply, utf8, type Reply } from '../overviewBudget/wire.js';

export const walkWireLimit = 8_192;
export const walkPageLimit = 256;
export const unavailableWalk = Object.freeze({ ok: false as const, reason: 'WALK_SELECTION_UNAVAILABLE' as const });
export const walkRefusalBytes = utf8(JSON.stringify(unavailableWalk));
const maxIdUnits = 1_024;
const nextReserve = 9_999; // A four-byte continuation covers every offset and null.

type Id = string | number | boolean;

function id(value: unknown): Id | undefined {
  if (typeof value === 'boolean' || (typeof value === 'string' && value.length <= maxIdUnits) ||
      (typeof value === 'number' && Number.isFinite(value) && !Object.is(value, -0))) return value;
}

function question(walk: SettledWalk): Reply | undefined {
  const native = walk.question;
  const seed = id(native.seed);
  const { derivation, hops } = native;
  if (seed === undefined || !isKnownWalk(derivation) ||
      (hops !== null && (typeof hops !== 'number' || !Number.isInteger(hops) || hops < 0 || Object.is(hops, -0)))) return;
  const base = { seed, derivation, hops };
  if (derivation === 'path') {
    const to = id(native.to);
    return to === undefined ? undefined : { ...base, to };
  }
  if (hops !== null && !Object.hasOwn(native, 'to')) return base;
}

export function walkSummary(walk: SettledWalk, address: WalkAddress, maxBytes: number): Reply | undefined {
  const sample: Id[] = [];
  const reply = { ok: true, overviewCoverage: 'partial', activeSelections: [{
    viewId: address.viewId, kind: 'neighbourhood', value: { count: walk.count, sample, commitId: address.commitId },
  }] };
  if (utf8(JSON.stringify(reply)) > maxBytes) return;
  for (let at = 0; at < Math.min(3, walk.count); at++) {
    const entry = id(walk.readId(at));
    if (entry === undefined) return;
    sample.push(entry);
  }
  return fitReply(reply, maxBytes);
}

export function walkPage(walk: SettledWalk, address: WalkAddress, read: string, offset: number): Reply | undefined {
  const header = offset === 0 ? question(walk) : undefined;
  if (offset === 0 && !header) return;
  const ids: Id[] = [];
  const shell = { ok: true, read, ...address, count: walk.count, offset, ids, next: nextReserve,
    ...(header && { question: header }) };
  let bytes = utf8(JSON.stringify(shell));
  if (bytes > walkWireLimit) return;
  const end = Math.min(walk.count, offset + walkPageLimit);
  for (let at = offset; at < end; at++) {
    const entry = id(walk.readId(at));
    if (entry === undefined) break;
    const cost = utf8(JSON.stringify(entry)) + (ids.length === 0 ? 0 : 1);
    if (bytes + cost > walkWireLimit) break;
    bytes += cost;
    ids.push(entry);
  }
  if (!ids.length && offset < walk.count) return;
  const next = offset + ids.length;
  return fitReply({ ...shell, next: next === walk.count ? null : next }, walkWireLimit);
}
