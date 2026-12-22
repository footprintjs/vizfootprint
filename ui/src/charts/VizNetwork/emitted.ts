/** AN ACT AS THE EMISSION A CHART SENDS FOR IT, and what a host says back as the answer to that act. */
import type { ChartEmission } from 'vizfootprint/selection';
import type { DispatchAction, DispatchResult } from 'vizfootprint/session';
import { matchEmission, pointEmission, walkEmission } from '../../primitives/pointSelect.js';

/** The layer an act on a selection is meant for, and the ordinary emission of its kind. A `null` lets go, as everywhere. */
export function emissionOf(action: DispatchAction): { readonly viewId: string; readonly emission: ChartEmission } {
  const act = action as Exclude<Extract<DispatchAction, { verb: 'select' | 'filter' }>, { clear: unknown }>;
  const { viewId } = act;
  if (act.verb === 'filter') return { viewId, emission: { rawValue: null, encoding: { kind: 'interval', field: act.field } } };
  if ('fields' in act) return { viewId, emission: { rawValue: act.values, encoding: { kind: 'cell', fields: act.fields } } };
  if ('seed' in act) return { viewId, emission: walkEmission(act.field, act.seed) };
  if ('values' in act) return { viewId, emission: matchEmission(act.field, act.values, act.exclude) };
  return { viewId, emission: pointEmission(act.field, act.value) };
}

/** What a host returned from `emit`: `{ ok: true }`, or `{ ok: false, sentence }`. Anything else says nothing, and then nothing is claimed. */
export function heard(answer: unknown): DispatchResult {
  const { ok, sentence } = Object(answer) as { readonly ok?: unknown; readonly sentence?: unknown };
  if (ok === true) return { ok } as DispatchResult;
  if (ok !== false) return undefined as unknown as DispatchResult;
  return { ok, rejection: { detail: typeof sentence === 'string' ? sentence : 'This step was refused, and nobody said why.' } } as unknown as DispatchResult;
}
