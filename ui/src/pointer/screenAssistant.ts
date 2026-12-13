import type { VizToolResult } from 'vizfootprint/agent';
import { vizScreenInstructions, measuredInstructions, type Investigation } from './screenInstructions.js';
import { createVizScreenContext } from './screenContext.js';
import { createScreenPort, type ScreenToolsOptions } from './screenTools.js';
import { fail, text } from './screenProjection.js';
import { bindFocus, type ScreenFocus, type ScreenSelection, type ScreenSubject } from './screenFocus.js';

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
    /** Explicitly share authorized selection metadata. Return null for no selection. */
    readonly focus?: () => ScreenSelection | null;
    readonly onePointPerMessage?: boolean;
    readonly pointBeforeAnswer?: boolean;
    /** Permit just these extra chart descriptions without exposing any marks. */
    readonly describeOnly?: readonly string[];
    /** Shared history identity for this viewer, conversation, grant and dataset.
     * Keep stable across gestures. Null denies. Defaults conservatively to revision. */
    readonly scope?: () => string | null;
    /** Allow these frame descriptions only. Register each interactive layer separately in charts. */
    readonly frames?: readonly string[];
    /** Share these scatter grid summaries without claiming a point reader for every panel. */
    readonly facets?: readonly string[];
  },
) {
  const { charts, revision, scope: readScope, investigation, focus: readFocus } = options;
  const allowed = new Set(charts.map(chart => chart.viewId));
  const summaries = new Set(options.describeOnly);
  for (const id of summaries) if (allowed.has(id)) throw Error('A description-only view cannot have a mark reader');
  const frames = new Set(options.frames);
  const grids = new Set(options.facets);
  function admitted(chart: Summary['charts'][number]) {
    if (chart.kind === 'frame') return frames.has(chart.viewId);
    if (chart.kind === 'scatter' && chart.facets !== undefined) return grids.has(chart.viewId);
    return allowed.has(chart.viewId) || summaries.has(chart.viewId);
  }
  let closed = false;
  let generation = 0;
  let retained: { scope: string; snapshot: S; measured?: string; delivered?: ScreenSubject | null } | undefined;
  // The port checks authority throughout a glide. Only the turn checks the
  // projected values, so a reader never recurses into its own projection.
  function betweenTurns() {
    const picture = revision();
    const scope = readScope ? readScope() : picture;
    return text(picture) && text(scope) ? JSON.stringify([scope, picture]) : null;
  }
  // A diagnostic read during a turn must observe the same irrevocable grant.
  let active: () => string | null = betweenTurns;
  // Pin the first read of each chart (or whole screen) for this turn. A
  // repeat must also agree with its own fresh projection before delivery.
  // This remains bounded even if the model requests many overlapping pages.
  const checks = new Map<string, () => boolean>();
  const screen = createScreenPort({ ...options, revision: () => active() }, (chart, verify) => {
    checks.set(checks.has(chart) ? 'repeat' : chart, verify);
  });
  const evidence = createVizScreenContext(screen);
  const guidance = { investigation, pairedPoints: options.pairedPoints, focus: !!readFocus, onePointPerMessage: options.onePointPerMessage, pointBeforeAnswer: options.pointBeforeAnswer };
  const system = vizScreenInstructions(guidance);
  const measuredSystem = measuredInstructions(guidance);

  function retire() {
    generation++;
    active = betweenTurns;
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
    const context = dashboard.forTurn(base?.snapshot);
    const focus = readFocus && bindFocus(readFocus, new Set(snapshot.charts.map(chart => chart.viewId)), base?.delivered);
    const packet: U & { readonly focus?: ScreenFocus } = focus ? { ...context, focus: focus.focus } : context;
    let valid = true;
    let measured: string | undefined;

    // An observed revocation is final even when the same ID subsequently reappears.
    function authorized() {
      if (ticket !== generation) return false;
      try {
        const now = revision();
        if (text(now) && (readScope ? readScope() : now) === scope) {
          valid = valid && now === picture && (!focus || focus.current()) && dashboard.read() === snapshot && ticket === generation;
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
        // Preserve only the ordered display states when the turn retired
        // between landings. Never return expired mark IDs or chart data.
        return { ...fail('refresh_context'), ...(Array.isArray(answer.points) && { points: answer.points }) };
      },
      acknowledge(subject?: ScreenSubject | null) {
        if (!current()) return;
        const delivered = focus?.delivered(subject);
        if (!focus || current()) retained = { scope, snapshot, measured, delivered };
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
    bar: screen.bar, marks: screen.marks, reset, usable: screen.usable, cueShowing: screen.cueShowing,
    rebind(viewId: string) {
      reset();
      return screen.rebind(viewId);
    },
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
