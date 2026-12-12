import type { VizToolResult } from 'vizfootprint/agent';
import { vizScreenInstructions } from './screenInstructions.js';
import { createVizScreenTools, type ScreenToolsOptions } from './screenTools.js';
import { fail, text } from './screenProjection.js';

/** A host chooses the investigation. No layout, provider or additional tool is required. */
const investigations = {
  compare: 'Compare peers on matching units. Name ties, missing marks and the comparison set. Structure a report as a comparison followed by the evidence for each peer.',
  trend: 'Verify the time axis, periods and units before comparing. Leave missing intervals as gaps. Structure a report in time order, with a baseline and the latest observed period.',
  distribution: 'Check the bin boundaries, counts, population and missing observations. Do not infer an exact value from a bin. Structure a report around the distribution and its limits.',
} as const;
export type Investigation = keyof typeof investigations;

/** Structural subset of DashboardContext. The optional pointer import keeps React out of its dependency graph. */
type Summary = { readonly revision: number; readonly charts: readonly { readonly viewId: string; readonly kind?: string }[]; readonly omittedCharts: number };
type Update = { readonly revision: number };
type Dashboard<S extends Summary, U extends Update> = {
  read(): S;
  forTurn(retained?: S): U;
};

/**
 * Use one instance per viewer and conversation. Only acknowledge a packet
 * after delivery and only pass retained=true if its entire chain is in the
 * next model request. A temporary mark never survives a change of turn.
 */
export function createVizDashboardAssistant<S extends Summary, U extends Update>(
  dashboard: Dashboard<S, U>,
  options: ScreenToolsOptions & {
    readonly investigation?: Investigation;
    /** Allow these frame descriptions only. Register each interactive layer separately in charts. */
    readonly frames?: readonly string[];
  },
) {
  const { charts, revision, investigation } = options;
  const allowed = new Set(charts.map(chart => chart.viewId));
  const frames = new Set(options.frames);
  const admitted = (chart: Summary['charts'][number]) =>
    allowed.has(chart.viewId) || (chart.kind === 'frame' && frames.has(chart.viewId));
  let closed = false;
  let generation = 0;
  let retained: { grant: string; snapshot: S } | undefined;
  // The port consults the same turn throughout an animation, including its final hit test.
  let active: () => string | null;
  const screen = createVizScreenTools({ ...options, revision: () => active() });
  const system = vizScreenInstructions() + (investigation ? '\n' + investigations[investigation] : '');

  function reset() {
    generation++;
    retained = undefined;
    screen.reset();
  }

  function prepare(hasHistory = false) {
    const prior = retained;
    reset();
    const ticket = generation;
    const grant = revision();
    if (closed || !text(grant)) throw Error('View unavailable');
    const snapshot = dashboard.read();
    if (snapshot.omittedCharts || snapshot.charts.some(chart => !admitted(chart))) throw Error('View unavailable');
    const packet = dashboard.forTurn(hasHistory && prior?.grant === grant ? prior.snapshot : undefined);
    const current = () => revision() === grant && dashboard.read() === snapshot && ticket === generation;
    if (packet.revision !== snapshot.revision || !current()) throw Error('View unavailable');
    active = () => current() ? grant : null;
    return {
      packet, current, system, tools: screen.tools(),
      async call(name: string, args?: unknown): Promise<VizToolResult> {
        if (!current()) return fail('refresh_context');
        const answer = await screen.call(name, args);
        if (current()) return answer;
        if (ticket === generation) screen.reset();
        return fail('refresh_context');
      },
      acknowledge() {
        if (current()) retained = { grant, snapshot };
      },
    };
  }
  return {
    bar: screen.bar, marks: screen.marks, prepare, reset,
    dispose() {
      closed = true;
      reset();
      screen.dispose();
    },
  };
}
