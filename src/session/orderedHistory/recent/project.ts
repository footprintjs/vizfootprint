import { isActor } from '../../../cause/index.js';
import { verbOf } from '../../../branches/features.js';
import { isDetachedValueArray } from '../../../detach/copyValue.js';
import type { CommitRecord } from '../../../log/index.js';
import type { OrderedHistory } from '../journal.js';
import { admitRecent, own, type Candidate, type RecentCut } from './authority.js';
import { recentByteLimit, recentWork, type RecentWork } from './limits.js';
import { encodeMetadata, readyRecent, RecentFragment, rowRoom, unavailableRecent, type Scalar } from './wire.js';

type Value = { kind: 'none' | 'omitted' } | { kind: 'present'; data: Scalar | Scalar[] };
type ProjectedValue = Value | { kind: 'raw-limit' };
type RowField = readonly [name: string, value: string];

function scalar(value: unknown): value is Scalar {
  return value === null || typeof value === 'string' || typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value) && !Object.is(value, -0));
}

function valueOf(value: unknown, work: RecentWork): ProjectedValue {
  if (scalar(value)) {
    if (typeof value === 'string') {
      if (value.length > recentByteLimit) return { kind: 'raw-limit' };
      work.rawValueUnits += value.length;
    }
    return { kind: 'present', data: value };
  }
  if (!isDetachedValueArray(value)) return { kind: 'omitted' };
  // A proven native array has an own, non-configurable numeric length.
  const length = value.length;
  if (length > recentByteLimit) return { kind: 'raw-limit' };
  const data: Scalar[] = [];
  let units = 0;
  for (let i = 0; i < length; i++) {
    work.members++;
    const member = own(value, i);
    if (!scalar(member)) return { kind: 'omitted' };
    const charge = 1 + (typeof member === 'string' ? member.length : 0);
    if (charge > recentByteLimit - units) return { kind: 'raw-limit' };
    units += charge;
    work.rawValueUnits += charge;
    data.push(member);
  }
  return { kind: 'present', data };
}

function project(candidate: Candidate, work: RecentWork): { fields: RowField[]; value: ProjectedValue } | 'too-large' | undefined {
  const { entry, record, grant } = candidate;
  if (!record) {
    const by = own(entry, 'by');
    if (!isActor(by) && by !== 'unknown') return;
    return { fields: [['id', entry.id], ['kind', entry.kind], ['by', by]], value: { kind: 'none' } };
  }
  const viewId = own(record, 'viewId'), field = own(record, 'field'), kind = own(record, 'kind');
  const cause = own(record, 'cause');
  if (typeof viewId !== 'string' || typeof field !== 'string' || typeof kind !== 'string' ||
      !cause || typeof cause !== 'object') return;
  const by = own(cause, 'requestedBy'), computedBy = own(cause, 'computedBy');
  if (!isActor(by) || !isActor(computedBy)) return;
  const verb = verbOf({ viewId, kind: kind as CommitRecord['kind'] }) ?? 'commit';
  const selection = verb === 'select' || verb === 'filter';
  const mayReadValue = grant.value && (!selection || grant.nullState);
  // A size fallback cannot serve a prefix when this row still requires an unavailable omission.
  if (!mayReadValue && !grant.omission) return;
  if (viewId.length + field.length + entry.id.length + kind.length + by.length + computedBy.length > recentByteLimit) return 'too-large';
  let value: ProjectedValue = { kind: 'omitted' };
  if (mayReadValue) {
    work.valueSlots++;
    value = valueOf(own(record, 'value'), work);
  }
  const label = selection && value.kind === 'present' && value.data === null ? 'clear' : verb;
  return { fields: [['id', entry.id], ['kind', label], ['by', by], ['viewId', viewId],
    ['field', field], ['computedBy', computedBy]], value };
}

function dataToken(fragment: RecentFragment, data: Scalar | Scalar[]): boolean {
  if (!Array.isArray(data)) return fragment.scalar(data);
  if (!fragment.literal('[')) return false;
  for (const [index, item] of data.entries()) {
    if ((index > 0 && !fragment.literal(',')) || !fragment.scalar(item)) return false;
  }
  return fragment.literal(']');
}

function encodeValue(value: Value, room: number, work: RecentWork): RecentFragment | undefined {
  const fragment = new RecentFragment(room, work);
  if (!fragment.literal(`,"value":{"status":"${value.kind}"`)) return;
  if (value.kind === 'present' && (!fragment.literal(',"data":') || !dataToken(fragment, value.data))) return;
  return fragment.literal('}}') ? fragment : undefined;
}

export function projectRecent(history: OrderedHistory, cut: RecentCut, limit: number) {
  const work = recentWork();
  const unavailable = () => {
    work.wireBytes = unavailableRecent.length;
    return { body: unavailableRecent, work };
  };
  const selected = admitRecent(history, cut, limit, work);
  if (!selected) return unavailable();
  const rows: string[] = [];
  let bytes = 0;
  const remaining = (n: number) => cut.count ? cut.through - cut.from - n : undefined;
  for (const candidate of selected) {
    work.projected++;
    const row = project(candidate, work);
    if (row === 'too-large') {
      if (!rows.length) return unavailable();
      break;
    }
    if (!row || (row.value.kind === 'omitted' && !candidate.grant.omission)) return unavailable();
    // An authorized value over a size limit ends the contiguous prefix if a marker cannot be served.
    if (row.value.kind === 'raw-limit' && !candidate.grant.omission) {
      if (!rows.length) return unavailable();
      break;
    }
    const projectedValue: Value = row.value.kind === 'raw-limit' ? { kind: 'omitted' } : row.value;
    const raw = row.fields.reduce((sum, [, value]) => sum + value.length, 0);
    if (raw > recentByteLimit) {
      if (!rows.length) return unavailable();
      break;
    }
    work.rawMetadataUnits += raw;
    const room = rowRoom(bytes, rows.length, remaining(rows.length + 1));
    const meta = encodeMetadata(row.fields, room, work);
    const valueRoom = meta ? room - meta.bytes : -1;
    const value = meta && (encodeValue(projectedValue, valueRoom, work) ??
      (projectedValue.kind === 'present' && candidate.grant.omission ? encodeValue({ kind: 'omitted' }, valueRoom, work) : undefined));
    if (!meta || !value) {
      if (!rows.length) return unavailable();
      break;
    }
    bytes += meta.bytes + value.bytes + Number(rows.length > 0);
    work.scratchBytes = Math.max(work.scratchBytes, meta.bytes + value.bytes);
    rows.push(meta.text + value.finish());
  }
  return { body: readyRecent(rows, bytes, remaining(rows.length), work), work };
}
