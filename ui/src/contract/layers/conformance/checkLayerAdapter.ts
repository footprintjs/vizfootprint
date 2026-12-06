import { thrownWords } from '../failure.js';
import type { LayerAdapter } from '../types.js';
import { judge, STEPS, type CaseRun } from './judge.js';
import { observe, type Observation } from './observe.js';
import { preflight, type Preflight } from './preflight.js';
import { readAdapter, readCases, type ReadCase } from './read.js';
import type { LayerConformanceCase, LayerConformanceReport } from './types.js';

/** What stands for a case that could not be read: nothing is asked or drawn for it. */
const UNREAD: LayerConformanceCase = Object.freeze({ name: '', spec: Object.freeze({ kind: '' }), rows: Object.freeze([]), encodings: Object.freeze({}) });

/**
 * One case, asked and drawn. The frame contains a throw from a hook; what it
 * cannot contain (an answer whose fields throw when read) is caught here and
 * said, so the check never throws for the adapter.
 */
async function runCase(adapter: LayerAdapter, read: ReadCase): Promise<CaseRun> {
  const { label } = read;
  if ('refused' in read) return { label, c: UNREAD, pre: { threw: [read.refused], facts: [], words: [], declared: [] }, seen: { failed: read.refused } };
  const { c } = read;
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
  return { label, c, pre, seen };
}

/** The report when the adapter or the list of cases cannot be read: `draws` says why, and nothing else is judged. */
function unread(sentence: string): LayerConformanceReport {
  return { ok: false, steps: STEPS.map((step) => (step === 'draws' ? { step, ok: false, detail: sentence } : { step, ok: true, detail: 'nothing was checked — not judged' })) };
}

/**
 * THE LAYER PORT'S CONFORMANCE CHECK, for any adapter, in its own test suite:
 * each case is asked of the adapter directly and drawn through the frame the
 * library draws every layer with (`layeredRenderer`, the adapter alone in its
 * list, into a real `<g>`), and the report says, per law, whether every case
 * held it, in a sentence. It never throws for its inputs: the adapter and
 * every case are read once, guarded (`read.ts`), and a throw from any hook is
 * a sentence in the report.
 *
 * Needs a DOM (a browser, or jsdom in a test runner). What each step checks,
 * and what it can only check in part, is in `README.md`.
 */
export async function checkLayerAdapter<Spec>(adapter: LayerAdapter<Spec>, cases: readonly LayerConformanceCase[]): Promise<LayerConformanceReport> {
  const port = readAdapter(adapter);
  if ('refused' in port) return unread(port.refused);
  const read = readCases(cases);
  if ('refused' in read) return unread(read.refused);
  const runs: CaseRun[] = [];
  for (const one of read) runs.push(await runCase(port.adapter, one));
  const steps = STEPS.map((step) => judge(step, runs));
  return { ok: steps.every((one) => one.ok), steps };
}
