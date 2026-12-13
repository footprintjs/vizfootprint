/**
 * The host knows what the next prompt still contains. A retained transcript
 * in the UI alone says nothing about that. Every read still consults the port.
 */
import type { VizToolResult } from 'vizfootprint/agent';
import type { ScreenBar } from '../contract/locate.js';
import { MAX_BYTES, type VizScreenTools } from './screenTools.js';
import { axisFields, type ScreenAxis } from './screenFields.js';
import { refusal, type ScreenReadRefusal } from './screenRefusal.js';

// Near-equal JSON sizes can reverse under tokenization. This is a byte heuristic.
const MIN_SAVING_BYTES = 64;

export interface ScreenContextRead {
  /** Private host epoch for this viewer, dataset and grant. Never a tool argument. */
  readonly scope: string;
  /** Supply only when the entire chain ending at this snapshot survives in the next prompt. */
  readonly retained?: string;
}

type Chart = ScreenAxis & { readonly chart: string; readonly title: string; readonly unit: string; readonly omitted: number };
type Row = ScreenBar & { readonly chart: string };
type Mark = Row & { readonly mark: string };
type Full = { readonly ok: true; readonly kind: 'full'; readonly snapshot: string; readonly charts: readonly Chart[]; readonly marks: readonly Mark[] };
type Delta = {
  readonly ok: true;
  readonly kind: 'delta';
  readonly base: string;
  readonly snapshot: string;
  /** The new length and ALL current pointing IDs, in order. Chart metadata stays unchanged. */
  readonly markIds: readonly string[];
  /** Replace all fields at each listed zero-based position. Unlisted positions retain their fields. */
  readonly changes: readonly (Row & { readonly index: number })[];
};
export type ScreenContextResult = Full | Delta | ScreenReadRefusal;

export interface VizScreenContext {
  read(options: ScreenContextRead): Promise<ScreenContextResult>;
  /** Use one or two distinct IDs issued with the latest snapshot. A pair requires a pairedPoints port. */
  point(snapshot: string, mark: string, secondMark?: string): Promise<VizToolResult>;
  /** Forget this chain and retire pending work. The host still owns the port and its lifetime. */
  reset(): void;
}

const fail = (reason: string) => ({ ok: false as const, reason });
const bytes = (value: Full | Delta) => new TextEncoder().encode(JSON.stringify(value)).length;
type Baseline = {
  scope: string;
  snapshot: string;
  charts: string;
  rows: string[];
  markIds: string[];
  pointing: boolean;
};

/** One host-owned chain for one createVizScreenTools port. No history of raw tool calls is kept. */
export function createVizScreenContext(port: Pick<VizScreenTools, 'call'>): VizScreenContext {
  let held: Baseline | undefined;
  let generation = 0;
  function reset() {
    held = undefined;
    generation++;
  }

  async function read({ scope, retained }: ScreenContextRead): Promise<ScreenContextResult> {
    const previous = held && held.scope === scope && held.snapshot === retained ? held : undefined;
    reset();
    const ticket = generation;
    if (typeof scope !== 'string' || !scope) return fail('unavailable');
    try {
      const result = await port.call('chart_context', {});
      if (ticket !== generation) return fail('refresh_context');
      if (result.ok !== true) return refusal(result);
      // The same chart_context producer as the original tool. Copy only its public fields.
      const { snapshot } = result;
      if (typeof snapshot !== 'string' || !snapshot) return fail('unavailable');
      const charts = (result.charts as Chart[]).map(entry => {
        const { chart, title, unit, omitted } = entry;
        return { chart, title, unit, ...axisFields(entry), omitted };
      });
      const marks = (result.marks as Mark[]).map(({ mark, chart, label, measure, outline }) => ({ mark, chart, label, measure, outline }));
      const full: Full = { ok: true, kind: 'full', snapshot, charts, marks };
      const fullBytes = bytes(full);
      if (fullBytes > MAX_BYTES) return fail('context_too_large');
      const fields = marks.map(({ chart, label, measure, outline }) => ({ chart, label, measure, outline }));
      const markIds = marks.map(item => item.mark);
      // Keep independent strings so a host modifying a returned object cannot rewrite the baseline.
      const next = { scope, snapshot, charts: JSON.stringify(charts), rows: fields.map(row => JSON.stringify(row)), markIds, pointing: false };
      let answer: Full | Delta = full;
      if (previous && previous.charts === next.charts) {
        const changes = fields.flatMap((row, index) => previous.rows[index] === next.rows[index] ? [] : [{ index, ...row }]);
        const delta: Delta = { ok: true, kind: 'delta', base: previous.snapshot, snapshot, markIds: markIds.slice(), changes };
        if (fullBytes - bytes(delta) >= MIN_SAVING_BYTES) answer = delta;
      }
      if (ticket !== generation) return fail('refresh_context');
      held = next;
      return answer;
    } catch {
      return fail('unavailable');
    }
  }

  async function point(snapshot: string, mark: string, secondMark?: string): Promise<VizToolResult> {
    const saved = held;
    if (!saved || snapshot !== saved.snapshot) return fail('refresh_context');
    if (secondMark === mark) return fail('bad_arguments');
    if (!saved.markIds.includes(mark) || (secondMark !== undefined && !saved.markIds.includes(secondMark))) return fail('unknown_mark');
    // Only this picture is busy. A superseding read can point from its own baseline immediately.
    if (saved.pointing) return fail('busy');
    saved.pointing = true;
    let result: VizToolResult;
    try {
      result = await port.call('point_at_mark', { snapshot, mark, ...(secondMark !== undefined && { secondMark }) });
    } catch {
      result = fail('unavailable');
    } finally {
      saved.pointing = false;
    }
    if (saved !== held) return fail('refresh_context');
    if (!result.ok) reset();
    return result;
  }

  return { read, point, reset };
}
