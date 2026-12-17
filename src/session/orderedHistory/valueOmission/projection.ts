import { verbOf } from '../../../branches/features.js';
import type { CommitRecord } from '../../../log/log.js';
import { recordById } from '../../../log/recordIndex.js';
import type { InteractionSession } from '../../contract.js';
import type { OrderedHistory } from '../journal.js';
import { nativeHistoryOwners } from '../nativeEntries.js';
import type { Entry } from '../types.js';
import { projectValue } from './value.js';

export interface ValueOmissionPermissions {
  readonly act?: true;
  readonly value?: true;
  readonly marker?: true;
  readonly reason?: true;
  readonly size?: true;
}

export interface ValueOmissionGrant {
  readonly session: InteractionSession;
  readonly reader: string;
  readonly revision: string;
  readonly proofIdentity: string;
  decide(identity: Readonly<{id: string}>): ValueOmissionPermissions;
}

type Permission = keyof ValueOmissionPermissions;
type ProofRow = { readonly id: string; readonly anchor: string; readonly throughAnchor: string; readonly requires: readonly Permission[] };
export type OmissionSpan = {
  readonly inboxId: string;
  readonly fromAnchor: string;
  readonly throughAnchor: string;
  readonly rows: readonly ProofRow[];
};
type Side = Exclude<Entry, { kind: 'commit' }>;
type ProjectedRow = { readonly act: object; readonly proof: ProofRow };
type Fits = (act: object) => boolean;

function sideAct(entry: Side): object {
  const { id, at, by, kind } = entry;
  const base = { kind, id, at, by };
  switch (entry.kind) {
    case 'seek': case 'fork': return { ...base, to: entry.to };
    case 'switch-path': case 'new-path': return { ...base, name: entry.name, to: entry.to };
    case 'rename-path': return { ...base, from: entry.from, name: entry.name };
    case 'archive': case 'restore': return { ...base, name: entry.name };
    case 'discard': return { ...base, name: entry.name, to: entry.to, kept: entry.kept };
    case 'bookmark': return { ...base, op: entry.op, bookmark: entry.bookmark, name: entry.name };
    case 'refused': return { ...base, op: entry.op, code: entry.code, ...(entry.target !== undefined && { target: entry.target }) };
  }
}

function commitProjection(record: CommitRecord, decision: ValueOmissionPermissions, fits: Fits, limit: number) {
  const id = record.id;
  const verb = verbOf(record) ?? 'commit';
  const nullSensitive = verb === 'select' || verb === 'filter';
  const canReadValue = decision.value === true;
  let kind: string | undefined = nullSensitive ? undefined : verb;
  let reason: 'unsupported' | 'too-large' | 'withheld' = 'withheld';
  let valueBytes: number | undefined;

  if (canReadValue) {
    const value = record.value;
    kind = nullSensitive && value === null ? 'clear' : verb;
    const projected = projectValue(record, value, kind, limit);
    if ('issue' in projected) {
      reason = projected.issue;
    } else {
      const act = { id, at: id, kind, viewId: record.viewId, field: record.field,
        value: projected.value, by: record.cause.requestedBy, computedBy: record.cause.computedBy };
      if (fits(act)) return { act, requires: ['act', 'value'] satisfies Permission[] };
      reason = 'too-large';
      if (decision.size === true && projected.value !== undefined) {
        valueBytes = new TextEncoder().encode(JSON.stringify(projected.value)).length;
      }
    }
  }

  if (decision.marker !== true) return;
  let act = { id, ...(kind !== undefined && { kind }), valueOmitted:true as const };
  if (!fits(act)) return;
  const requires: Permission[] = ['act', 'marker'];
  if (nullSensitive && canReadValue) requires.push('value');
  const add = (extra: object, requirement: Permission, needsValue: boolean) => {
    const proposed = { ...act, ...extra };
    if (!fits(proposed)) return;
    act = proposed;
    requires.push(requirement);
    if (needsValue && !requires.includes('value')) requires.push('value');
  };
  if (decision.reason === true) add({ valueOmissionReason: reason }, 'reason', canReadValue);
  if (valueBytes !== undefined) add({ valueBytes }, 'size', true);
  return { act, requires };
}

export function openOmissionProjection(history: OrderedHistory, grant: ValueOmissionGrant, inboxId: string, limit: number) {
  const found = nativeHistoryOwners.get(history);
  if (!found) return;
  const owner = found;

  function occurrence(position: number) {
    const entry = owner.entries[position];
    const anchor = owner.witness(position);
    const throughAnchor = owner.witness(position + 1);
    if (!entry || !anchor || !throughAnchor || entry.witness !== throughAnchor) return;
    const record = entry.kind === 'commit' ? recordById(owner.log, entry.id) : undefined;
    if (entry.kind === 'commit' && (!record || record.id !== entry.id)) return;
    return { entry, record, identity: Object.freeze({id:entry.id}), anchor, throughAnchor };
  }

  function permits(position: number, saved?: ProofRow): boolean {
    try {
      const row = occurrence(position);
      if (!row || (saved && (saved.id !== row.identity.id || saved.anchor !== row.anchor ||
          saved.throughAnchor !== row.throughAnchor || !Array.isArray(saved.requires) ||
          !saved.requires.includes('act')))) return false;
      const decision = grant.decide(row.identity);
      return decision?.act === true && (!saved || saved.requires.every(permission => decision[permission] === true));
    } catch { return false; }
  }

  return {
    owner, inboxId, permits,
    project(position: number, fits: Fits, current: () => boolean): ProjectedRow | 'unavailable' | undefined {
      try {
        const row = occurrence(position);
        if (!row) return 'unavailable';
        const decision = grant.decide(row.identity);
        if (decision?.act !== true || !current()) return 'unavailable';
        const body = row.entry.kind === 'commit'
          ? commitProjection(row.record!, decision, fits, limit)
          : { act: sideAct(row.entry), requires: ['act'] satisfies Permission[] };
        if (body) return { act: body.act, proof: { id:row.identity.id, anchor:row.anchor,
          throughAnchor:row.throughAnchor, requires:body.requires } };
      } catch { return 'unavailable'; }
    },
    span(from: number, through: number, rows: readonly ProofRow[]): OmissionSpan {
      return { inboxId, fromAnchor:owner.witness(from)!, throughAnchor:owner.witness(through)!, rows };
    },
    recheck(from: number, through: number, span: OmissionSpan | undefined, maxRows: number): boolean {
      if (!span || span.inboxId !== inboxId || !Number.isSafeInteger(from) || !Number.isSafeInteger(through) ||
          from < 0 || through < from || through - from > maxRows ||
          span.fromAnchor !== owner.witness(from) || span.throughAnchor !== owner.witness(through) ||
          !Array.isArray(span.rows) || span.rows.length !== through - from) return false;
      return span.rows.every((row, index) => !!row && permits(from + index, row));
    },
  };
}
