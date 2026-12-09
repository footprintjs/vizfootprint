import type { AnalysisCommit, DispatchResult, ProposeChartResult } from '../../session/index.js';
import type { VizCompactAnalysisResult } from '../compactAnalysis.js';

/** The successful arm of a dispatch, as the port projects it: every decision the session made, with `analysis` projected and absent keys OMITTED (never `undefined` on the wire). */
export type VizDispatchOk = Omit<Extract<DispatchResult, { ok: true }>, 'analysis'> & { readonly analysis?: VizAnalysisResult }
  & {
    /** On a port given `meanings`: the app's meaning of the selection just landed, labelled as the app's; absent when it declared none. */
    readonly declared?: { readonly means: string; readonly from: 'app' };
  };

/** The refused arm: the session's typed gap, under the name the served answer uses for every refusal (`gap`, not `rejection`). */
export type VizDispatchRefusal = Omit<Extract<DispatchResult, { ok: false }>, 'rejection'> & { readonly gap: Extract<DispatchResult, { ok: false }>['rejection'] };

/** What `dispatch` (and `declare_analysis`, `fork`, `bookmark`, which route through it) answers. */
export type VizDispatchResult = VizDispatchOk | VizDispatchRefusal;

/** The default/full analysis answer — the session's own {@link AnalysisCommit}. Compact readers use VizCompactAnalysisResult or VizServedAnalysisResult. */
export type VizAnalysisResult = AnalysisCommit;
/** Mode-aware readers use this union; the default/full aliases above remain source-compatible. */
export type VizServedAnalysisResult = Omit<AnalysisCommit, 'result'> & { readonly result: AnalysisCommit['result'] | VizCompactAnalysisResult['result'] };
export type VizServedDispatchResult = (Omit<VizDispatchOk, 'analysis'> & { readonly analysis?: VizServedAnalysisResult }) | VizDispatchRefusal;

/**
 * What `propose_chart` answers. `commitId`, not the commit: the
 * spec-registration commit's VALUE is the spec, and this surface does not echo
 * a spec back at the agent that sent it — the id alone is the moment the claim
 * was made, and the anchor a reply cites or a person seeks to.
 */
export type VizProposeChartResult =
  | {
      readonly ok: true;
      readonly chartId: string;
      readonly viewId: string;
      readonly commitId: string;
      readonly claim: Extract<ProposeChartResult, { ok: true }>['view']['claim'];
      readonly authoredBy: Extract<ProposeChartResult, { ok: true }>['view']['authoredBy'];
      readonly ledgered: true;
      readonly tested: Extract<ProposeChartResult, { ok: true }>['hypothesis']['tested'];
      readonly ledgerStep: number;
      readonly fdrStep: Extract<ProposeChartResult, { ok: true }>['fdrStep'];
    }
  | { readonly ok: false; readonly gap: Extract<ProposeChartResult, { ok: false }>['gap'] };
