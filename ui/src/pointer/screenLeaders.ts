import { MAX_BARS } from '../contract/locate.js';

export type ScreenLeaders = {
  readonly ok: true;
  readonly chart: string;
  readonly snapshot: string;
  readonly unit: string;
  readonly measure: number;
  /** Every exact maximum in the chart's display order. */
  readonly leaders: readonly { readonly label: string; readonly mark: string }[];
} | { readonly ok: false; readonly reason: 'incomplete' | 'unavailable' };

const incomplete = Object.freeze({ ok: false, reason: 'incomplete' } as const);
const unavailable = Object.freeze({ ok: false, reason: 'unavailable' } as const);
function value(source: unknown, key: string): unknown {
  return source && typeof source === 'object' ? Object.getOwnPropertyDescriptor(source, key)?.value : undefined;
}

function text(input: unknown): input is string {
  return typeof input === 'string' && input.length > 0;
}

/**
 * Compare one chart from an authorized, fresh, full chart_context or measurement
 * read. The caller verifies provenance and freshness. Never rank a single page,
 * a mark delta or a chart with omitted values.
 */
export function screenLeaders(read: unknown, chart: string): ScreenLeaders {
  if (value(read, 'ok') !== true) return unavailable;
  if (value(read, 'kind') === 'delta') return incomplete;
  const snapshot = value(read, 'snapshot');
  const charts = value(read, 'charts');
  const marks = value(read, 'marks');
  if (!text(snapshot) || !text(chart) || !Array.isArray(charts) || charts.length > MAX_BARS ||
    !Array.isArray(marks) || marks.length > MAX_BARS) return unavailable;
  const match = charts.filter(entry => value(entry, 'chart') === chart);
  const unit = value(match[0], 'unit');
  if (match.length !== 1 || !text(unit)) return unavailable;
  if (value(match[0], 'omitted') !== 0 || value(match[0], 'offset') !== undefined) return incomplete;

  const seen = new Set<string>();
  const labels = new Set<string>();
  const leaders: { label: string; mark: string }[] = [];
  let measure = -Infinity;
  for (const row of marks) {
    const mark = value(row, 'mark');
    const group = value(row, 'chart');
    if (!text(mark) || !text(group) || seen.has(mark)) return unavailable;
    seen.add(mark);
    if (group !== chart) continue;
    const n = value(row, 'measure');
    const label = value(row, 'label');
    if (typeof n !== 'number' || !Number.isFinite(n) || !text(label) || labels.has(label)) return unavailable;
    labels.add(label);
    if (n > measure) {
      leaders.length = 0;
      measure = n;
    }
    if (n === measure) leaders.push({ label, mark });
  }
  return leaders.length ? { ok: true, chart, snapshot, unit, measure, leaders } : unavailable;
}
