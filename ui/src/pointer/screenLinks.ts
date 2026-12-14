import { resolveFinding } from './screenFinding.js';
import { MAX_BYTES, type project } from './screenProjection.js';
import type { ScreenFocus, ScreenSubject } from './screenFocus.js';
import { planScreenPoint, type ScreenPointRequest } from './screenPointPlan.js';
import { screenLeaders } from './screenLeaders.js';

type Picture = Extract<ReturnType<typeof project>, { ok: true }>;
type Issued = Pick<Picture, 'json' | 'chartTokens' | 'highestBins'>;

/** Keep only bounded public bytes and private lookup maps. Never
 * retain a DOM target, use the caller's mutable reply or guess a chart order. */
export function focusRead() {
  let issued: Issued | undefined;
  function read(): Picture['answer'] | undefined {
    return issued && JSON.parse(issued.json);
  }

  function link(focus: ScreenFocus, snapshot: string): ScreenFocus {
    const result = read();
    if (result?.snapshot !== snapshot) return focus;
    const tokens = issued!.chartTokens;
    const { marks } = result;
    function attach<T extends ScreenSubject>(value: T | null): T | null {
      if (!value || value.source === 'table') return value;
      const chart = tokens.get(value.viewId);
      if (!chart) return value;
      // project() rejects duplicate labels across the entire chart, even on a page.
      const match = marks.find(row => row.chart === chart && row.label === value.label);
      const mark = 'rowCount' in value && value.rowCount === 0 ? undefined : match?.mark;
      return Object.freeze({ ...value, chart, snapshot, ...(mark && { mark }) });
    }
    return Object.freeze({ selection: attach(focus.selection), lastDelivered: attach(focus.lastDelivered) });
  }

  return {
    remember({ json, chartTokens, highestBins }: Picture) { issued = { json, chartTokens, highestBins }; },
    clear() { issued = undefined; },
    finding(snapshot: string, focus: ScreenFocus | undefined, args: unknown, histograms: boolean) {
      const picture = read();
      if (!picture || picture.snapshot !== snapshot) return { ok: false as const, reason: 'refresh_context' };
      return resolveFinding(picture, focus && link(focus, snapshot), args, histograms ? issued!.highestBins : undefined);
    },
    plan(request: ScreenPointRequest) { return planScreenPoint(read() ?? {}, request); },
    leaders(chart: string) { return screenLeaders(read(), chart); },
    link,
    reply(answer: Record<string, unknown>, focus: ScreenFocus) {
      if (!answer.ok || typeof answer.snapshot !== 'string') return answer;
      const next = { ...answer, focus: link(focus, answer.snapshot) };
      return new TextEncoder().encode(JSON.stringify(next)).length <= MAX_BYTES ? next : answer;
    },
  };
}
