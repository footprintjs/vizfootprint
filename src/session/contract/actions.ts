import type {
  ViewAdapter, RefusalGap, DispatchAction, DispatchOptions, DispatchResult,
  DeclareAnalysisOptions, AnalysisCommit, ProposeChartInput, ProposeChartResult, ChartView,
  AnalysisDeclarer,
} from '../types.js';
import type { Actor } from '../../cause/index.js';
import type { AgentCallIdentity, StatedApproval } from '../../log/index.js';
import type { AnalysisSlot } from '../../def/types.js';
import type { WhyTarget, AgentEventFrame, WhyResult } from '../../why/index.js';

export interface SessionActions {
  /** Register a view adapter under a declared view identity (R3). */
  mountView(viewId: string, adapter: ViewAdapter): { ok: true } | { ok: false; gap: RefusalGap };

  /** THE single semantic entry point (R4). */
  dispatch(action: DispatchAction, opts?: DispatchOptions): Promise<DispatchResult>;

  /** Run a declared analysis: stamp cause, land the AnalysisCommit, step L4, materialize columns (R11). */
  declareAnalysis(id: string, opts?: DeclareAnalysisOptions): Promise<AnalysisCommit>;

  /**
   * RP-3 — an agent PROPOSES a chart at runtime as a Vega-Lite spec, through a
   * GOVERNED pipeline, never trust-and-render (renderer-protocol.md §5 / D28):
   *   schema-valid → capability-check (no host-owned transforms, no unsupported
   *   composition) → registered as a HYPOTHESIS in the LORD++ ledger BEFORE it
   *   renders → registered as a session view under `chart:${id}` with
   *   agent-authored provenance.
   * Any stage failure lands a TYPED gap (chart-invalid-spec |
   * chart-transforms-not-owned | chart-unsupported-composition |
   * chart-hypothesis-rejected) and renders NOTHING — the agent reads the reason
   * back and repairs. A rejected proposal never registers a hypothesis and so
   * never advances the FDR wealth ("alpha spent only on real claims").
   */
  proposeChart(input: ProposeChartInput, opts?: { as?: Actor; agentCall?: AgentCallIdentity; approval?: StatedApproval }): Promise<ProposeChartResult>;

  /** The agent-authored charts registered this session (with their gated specs) — the host's render source. */
  charts(): readonly ChartView[];

  /** Register (and validate) an analysis under `id` at runtime. */
  registerAnalysis(id: string, slot: AnalysisSlot): void;
  hasAnalysis(id: string): boolean;
  analysisIds(): string[];
  /**
   * Who declared the analysis now in force under `id`, or `undefined` for an id
   * the session does not know. Read-only, and read from the record: the act's
   * own commit names its actor, so the answer survives a replay. The agent door
   * asks it before an agent's declaration may take an id.
   */
  analysisDeclaredBy(id: string): AnalysisDeclarer | undefined;

  /**
   * The L6 cross-tier `why(target)` — the MINIMAL commit set the target depends
   * on, machine-shaped (viz declaring + input-selection commits, agent frame,
   * kernel stages), or a typed miss. FIVE target kinds, ONE join: a
   * materialised COLUMN, a SCALAR/hypothesis (analysis id), a view's WORDS
   * (`{viewId, slot}`), what a view HOLDS (`{kind:'selection', viewId}`) and
   * what a view SHOWS (`{kind:'chart', viewId}`) — each with its own anchor
   * law, all through one algorithm (`../why/README.md`). Pass a
   * caller-harvested `agentEventLog` (sanctioned `EventMeta` frames) to thread
   * the agent tier; omit it for an honest `no-agent-tier` miss.
   */
  why(target: WhyTarget, opts?: { agentEventLog?: readonly AgentEventFrame[] }): WhyResult;

}
