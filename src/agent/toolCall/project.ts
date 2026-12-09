import type { AnalysisCommit, DispatchResult } from '../../session/index.js';
import type { analysisResultProjector } from '../compactAnalysis.js';
import type { VizServedAnalysisResult, VizServedDispatchResult } from './results.js';
import { servedCommit } from './servedCommit.js';

export function dispatchProjector(projectAnalysisResult: ReturnType<typeof analysisResultProjector>) {
  /**
   * The `DispatchResult` as the agent reads it. Everything the session DECIDED
   * rides — the four that used to be dropped are the ones the agent cannot
   * learn any other way:
   *
   *  - `coerced` — the binding did not fit as asked and a named coercer took
   *    it. Without it a re-encode reads as "done" when the surface is showing
   *    something else.
   *  - `linked` — the edge as it now stands after an edit (or the base edge an
   *    un-declare fell back to), which is not what was asked for.
   *  - `described` — the slot as it now stands, including whether it is already
   *    STALE against what is on screen.
   *  - `proposed` — the proposal as it now stands, carrying the PROPOSING
   *    COMMIT's id. An accept names a proposal that landed earlier, so this is
   *    the only place that id is served; without it an agent cannot cite the
   *    words it just put on the table.
   *
   * A commit is served through `servedCommit`: who KIND approved it, never the
   * host's label for them.
   *
   * `described` is deliberately spread with an `undefined` check rather than a
   * truthiness one: a describe that goes back to the def's own words answers
   * `described: null`, and `null` is the answer, not an absence.
   */
  function projectDispatch(result: DispatchResult): VizServedDispatchResult {
    if (!result.ok) {
      return { ok: false, verb: result.verb, intent: result.intent, gap: result.rejection };
    }
    return {
      ok: true,
      verb: result.verb,
      intent: result.intent,
      ...(result.commit ? { commit: servedCommit(result.commit) } : {}),
      ...(result.analysis ? { analysis: projectAnalysis(result.analysis) } : {}),
      ...(result.bookmark ? { bookmark: result.bookmark } : {}),
      ...(result.annotated ? { annotated: result.annotated } : {}),
      ...(result.navigatedTo ? { navigatedTo: result.navigatedTo } : {}),
      ...(result.reencoded ? { reencoded: result.reencoded } : {}),
      ...(result.coerced ? { coerced: result.coerced } : {}),
      ...(result.linked ? { linked: result.linked } : {}),
      ...(result.described !== undefined ? { described: result.described } : {}),
      ...(result.proposed ? { proposed: result.proposed } : {}),
    };
  }

  function projectAnalysis(a: AnalysisCommit): VizServedAnalysisResult {
    return {
      analysisId: a.analysisId,
      kind: a.kind,
      result: projectAnalysisResult(a),
      ...(a.commit ? { commit: servedCommit(a.commit) } : {}),
      ...(a.hypothesis ? { hypothesis: a.hypothesis } : {}),
      ...(a.fdrStep ? { fdrStep: a.fdrStep } : {}),
      ...(a.materialized ? { materialized: a.materialized } : {}),
      ...(a.gap ? { gap: a.gap } : {}),
    };
  }
  return projectDispatch;
}
