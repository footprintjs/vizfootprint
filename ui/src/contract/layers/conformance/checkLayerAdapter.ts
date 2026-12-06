import { thrownWords } from '../failure.js';
import type { LayerAdapter } from '../types.js';
import { judge, STEPS, type CaseRun } from './judge.js';
import { observe, type Observation } from './observe.js';
import { preflight, type Preflight } from './preflight.js';
import type { LayerConformanceCase, LayerConformanceReport } from './types.js';

/**
 * One case, asked and drawn. The frame contains a throw from a hook; what it
 * cannot contain (an answer whose fields throw when read) is caught here and
 * said, so the check never throws for the adapter.
 */
async function runCase(adapter: LayerAdapter, c: LayerConformanceCase): Promise<CaseRun> {
  let pre: Preflight;
  try {
    pre = preflight(adapter, c);
  } catch (thrown) {
    pre = { threw: [`asking the ${adapter.kind} adapter threw ${thrownWords(thrown)}`], facts: [], words: [], declared: [] };
  }
  let seen: Observation;
  try {
    seen = await observe(adapter, c);
  } catch (thrown) {
    seen = { failed: `drawing it through the frame threw ${thrownWords(thrown)}` };
  }
  return { c, pre, seen };
}

/**
 * THE LAYER PORT'S CONFORMANCE CHECK, for any adapter, in its own test suite:
 * each case is asked of the adapter directly and drawn through the frame the
 * library draws every layer with (`layeredRenderer`, the adapter alone in its
 * list, into a real `<g>`), and the report says, per law, whether every case
 * held it, in a sentence. It never throws for the adapter: a throw from any
 * hook is the frame's own sentence in the report.
 *
 * Needs a DOM (a browser, or jsdom in a test runner). What each step checks,
 * and what it can only check in part, is in `README.md`.
 */
export async function checkLayerAdapter<Spec>(adapter: LayerAdapter<Spec>, cases: readonly LayerConformanceCase[]): Promise<LayerConformanceReport> {
  const port = adapter as LayerAdapter;
  const runs: CaseRun[] = [];
  for (const c of cases) runs.push(await runCase(port, c));
  const steps = STEPS.map((step) => judge(step, runs));
  return { ok: steps.every((one) => one.ok), steps };
}
