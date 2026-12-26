import { BUILTIN_ANALYSES, type BuiltinAnalysisName } from './names.js';

/**
 * One calculation of the library, as a page brings it along: `buildDashboard(def, { analyses: [formula] })`. **Experimental.** It has a
 * name and nothing else to read, and only the library makes one: `vizfootprint/calculations` hands them out.
 */
export interface Calculation<N extends BuiltinAnalysisName = BuiltinAnalysisName> {
  readonly builtin: N;
}

/** Each of the twelve, under its name. */
export const CALCULATIONS = Object.fromEntries(BUILTIN_ANALYSES.map((builtin) => [builtin, Object.freeze({ builtin })])) as { readonly [N in BuiltinAnalysisName]: Calculation<N> };

const OF_THE_LIBRARY: ReadonlySet<unknown> = new Set(Object.values(CALCULATIONS));

/**
 * Judge the calculations that a page brings along: a sentence for each one that is not the library's own. It goes by which object
 * one is, and never looks into it.
 *
 * Version 11 has all twelve on every dashboard, so the list changes nothing yet. It is judged all the same, so that a mistake in it
 * shows today and not in version 12, where a dashboard has the ones that are brought (`../../calculations/README.md`).
 */
export function judgeCalculations(analyses: unknown): string[] {
  if (analyses === undefined) return [];
  if (!Array.isArray(analyses)) return ['options.analyses must be a list of calculations from "vizfootprint/calculations"'];
  // by its places, so that a hole in the list is one too
  const places = Array.from({ length: analyses.length }, (_, at) => at);
  return places.filter((at) => !OF_THE_LIBRARY.has(analyses[at])).map((at) =>
    `options.analyses[${at}] is not a calculation of the library — import it by name from "vizfootprint/calculations", of the same copy of the library, and hand it in as it is. One of your own goes into the definition, under analyses`);
}
