import type { VizToolResult } from 'vizfootprint/agent';
import { vizScreenInstructions, measuredInstructions } from './screenInstructions.js';
import { createVizScreenContext } from './screenContext.js';
import { createScreenPort, type ScreenToolsOptions } from './screenTools.js';
import { fail, text } from './screenProjection.js';

/** A host chooses the investigation. No layout, provider or additional tool is required. */
const investigations = {
  compare: 'Compare peers on matching units. Name ties, missing marks and the comparison set. Structure a report as a comparison followed by the evidence for each peer.',
  trend: 'Verify the time axis, periods and units before comparing. Leave missing intervals as gaps. Structure a report in time order, with a baseline and the latest observed period.',
  distribution: 'Check the bin boundaries, counts, population and missing observations. Do not infer an exact value from a bin. Structure a report around the distribution and its limits.',
} as const;
export type Investigation = keyof typeof investigations;

/** Structural subset of DashboardContext. The optional pointer import keeps React out of its dependency graph. */
type Summary = { readonly revision: number; readonly dataVersion?: string | number; readonly charts: readonly { readonly viewId: string; readonly kind?: string; readonly facets?: unknown }[]; readonly omittedCharts: number };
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
    /** Shared history identity for this viewer, conversation, grant and dataset.
     * Keep stable across gestures. Null denies. Defaults conservatively to revision. */
    readonly scope?: () => string | null;
    /** Allow these frame descriptions only. Register each interactive layer separately in charts. */
    readonly frames?: readonly string[];
    /** Share these scatter grid summaries without claiming a point reader for every panel. */
    readonly facets?: readonly string[];
  },
) {
  const { charts, revision, scope: readScope, investigation } = options;
  const allowed = new Set(charts.map(chart => chart.viewId));
  const frames = new Set(options.frames);
  const grids = new Set(options.facets);
  function admitted(chart: Summary['charts'][number]) {
    if (chart.kind === 'frame') return frames.has(chart.viewId);
    if (chart.kind === 'scatter' && chart.facets !== undefined) return grids.has(chart.viewId);
    return allowed.has(chart.viewId);
  }
  let closed = false;
  let generation = 0;
  let retained: { scope: string; snapshot: S; measured?: string } | undefined;
  // The port checks authority throughout a glide. Only the turn checks the
  // projected values, so a reader never recurses into its own projection.
  let active: () => string | null;
  // Pin the first read of each chart (or whole screen) for this turn. A
  // repeat must also agree with its own fresh projection before delivery.
  // This remains bounded even if the model requests many overlapping pages.
  const checks = new Map<string, () => boolean>();
  const screen = createScreenPort({ ...options, revision: () => active() }, (chart, verify) => {
    checks.set(checks.has(chart) ? 'repeat' : chart, verify);
  });
  const evidence = createVizScreenContext(screen);
  const task = investigation ? '\n' + investigations[investigation] : '';
  const system = vizScreenInstructions() + task;
  const measuredSystem = measuredInstructions() + task;

  function retire() {
    generation++;
    checks.clear();
    retained = undefined;
    screen.reset();
  }
  function reset() {
    retire();
    evidence.reset();
  }

  function begin(hasHistory: boolean) {
    const prior = retained;
    retire();
    const ticket = generation;
    const picture = revision();
    const scope = readScope ? readScope() : picture;
    if (closed || !text(picture) || !text(scope)) throw Error('View unavailable');
    const snapshot = dashboard.read();
    if (snapshot.omittedCharts || snapshot.charts.some(chart => !admitted(chart))) throw Error('View unavailable');
    const base = hasHistory && prior?.scope === scope && prior.snapshot.dataVersion === snapshot.dataVersion
      ? prior : undefined;
    const packet = dashboard.forTurn(base?.snapshot);
    let valid = true;
    let measured: string | undefined;

    // An observed revocation is final even when the same ID subsequently reappears.
    function authorized() {
      if (ticket !== generation) return false;
      try {
        const now = revision();
        if (text(now) && (readScope ? readScope() : now) === scope) {
          valid = valid && now === picture && dashboard.read() === snapshot && ticket === generation;
          return valid;
        }
      } catch {
        // A failed host read denies sharing and discards the old chain.
      }
      if (ticket === generation) retained = undefined;
      valid = false;
      return false;
    }
    function current(): boolean {
      if (!authorized()) return false;
      for (const verify of checks.values()) {
        if (!verify()) {
          valid = false;
          return false;
        }
      }
      if (!authorized()) return false;
      checks.delete('repeat');
      return true;
    }
    if (packet.revision !== snapshot.revision || !authorized()) throw Error('View unavailable');
    active = () => authorized() ? picture : null;
    const turn = {
      packet, current, system, tools: screen.tools(),
      async call(name: string, args?: unknown): Promise<VizToolResult> {
        if (!current()) return fail('refresh_context');
        const answer = await screen.call(name, args);
        if (current()) return answer;
        if (ticket === generation) screen.reset();
        return fail('refresh_context');
      },
      acknowledge() {
        if (current()) retained = { scope, snapshot, measured };
      },
    };
    const withMeasurements = async () => {
      const measurements = await evidence.read({ scope, retained: base?.measured });
      if (measurements.ok) measured = measurements.snapshot;
      if (!current()) throw Error('View unavailable');
      return { ...turn, measurements, system: measuredSystem };
    };
    return { turn, withMeasurements };
  }

  return {
    bar: screen.bar, marks: screen.marks, reset,
    prepare(hasHistory = false) {
      evidence.reset();
      return begin(hasHistory).turn;
    },
    /** Read committed descriptions and bounded measurements together, once per question. */
    async prepareWithMeasurements(hasHistory = false) {
      return begin(hasHistory).withMeasurements();
    },
    dispose() {
      closed = true;
      reset();
      screen.dispose();
    },
  };
}
