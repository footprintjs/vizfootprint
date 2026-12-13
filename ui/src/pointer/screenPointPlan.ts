/** A host resolves intent against an authorized read. Never use the chart title as its address. */
export interface ScreenPointSubject {
  readonly chart: string;
  readonly label: string;
  /** A linked focus may additionally bind the exact ID. */
  readonly mark?: string;
  readonly snapshot?: string;
}
export interface ScreenPointRequest {
  readonly snapshot: string;
  readonly subject: ScreenPointSubject;
  readonly peer?: ScreenPointSubject;
  readonly textOnly?: boolean;
  readonly pairedPoints?: boolean;
}

type Evidence = {
  readonly ok?: unknown;
  readonly snapshot?: unknown;
  readonly charts?: unknown;
  readonly marks?: unknown;
};
type Refusal = 'text_only' | 'refresh_context' | 'missing_or_ambiguous' | 'pair_unavailable';
function skip(reason: Refusal) { return { ok: false as const, reason }; }

/**
 * Convert one finding into a single permitted display request, independent of provider.
 * No tool runs here. The current turn must still validate and execute the call.
 * A raw delta or unavailable page needs a full, same-page read first.
 */
export function planScreenPoint(evidence: Evidence, request: ScreenPointRequest) {
  if (request.textOnly) return skip('text_only');
  const { snapshot, subject, peer } = request;
  if (peer !== undefined && request.pairedPoints !== true) return skip('pair_unavailable');
  const { marks, charts } = evidence;
  if (evidence.ok !== true || !snapshot || typeof snapshot !== 'string' || snapshot !== evidence.snapshot ||
      !Array.isArray(marks) || !Array.isArray(charts)) return skip('refresh_context');
  const match = (target: ScreenPointSubject): string | undefined => {
    if (!target || typeof target.chart !== 'string' || !target.chart ||
        typeof target.label !== 'string' || !target.label.trim() ||
        (target.snapshot !== undefined && target.snapshot !== snapshot) ||
        charts.filter(c => c?.chart === target.chart).length !== 1) return;
    const rows = marks.filter(m => m?.chart === target.chart && m.label === target.label);
    if (rows.length !== 1 || !Number.isFinite(rows[0].measure)) return;
    const id: unknown = rows[0].mark;
    if (typeof id !== 'string' || !id || (target.mark !== undefined && target.mark !== id) ||
        marks.filter(m => m?.mark === id).length !== 1) return;
    return id;
  };
  const mark = match(subject);
  const secondMark = peer === undefined ? undefined : match(peer);
  if (!mark || (peer !== undefined && (!secondMark || mark === secondMark))) return skip('missing_or_ambiguous');
  return {
    ok: true as const, name: 'point_at_mark' as const,
    args: { snapshot, mark, ...(secondMark && { secondMark }) },
  };
}
