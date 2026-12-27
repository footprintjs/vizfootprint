import type { AnalysisModule, AnalysisOutput } from '../../analysis/types.js';
import type { Row } from '../../data/index.js';
import type { BuiltinAnalysisContext } from './context.js';
import type { BuiltinAnalysisDecl, BuiltinAnalysisName } from './names.js';

/**
 * One calculation of the library, as a page brings it along: `buildDashboard(def, { analyses: [formula] })`. It has a name and
 * nothing else to read, and only the library makes one: `vizfootprint/calculations` hands them out.
 */
export interface Calculation<N extends BuiltinAnalysisName = BuiltinAnalysisName> {
  readonly builtin: N;
}

/** How one is made from its record, and what has to be loaded before the first one runs (`../types.ts` · `RegisteredAnalysis.load`). */
export interface Making<R extends BuiltinAnalysisDecl = BuiltinAnalysisDecl> {
  /** `context` is what the dashboard knows and the record cannot say. */
  make(record: R, context: BuiltinAnalysisContext): AnalysisModule<readonly Row[], AnalysisOutput>;
  load(): Promise<unknown> | undefined;
}

/** The calculations that a page brought, by the name that their records carry. */
export type Brought = ReadonlyMap<BuiltinAnalysisName, Making>;

/** How each is made, beside it and not in it: so nothing but this library can make one, and nobody can read or change how. */
const MAKING = new WeakMap<object, Making>();

/** Make one of the library's calculations (`../../calculations/`). The core knows no other way to run a record. */
export function calculation<N extends BuiltinAnalysisName>(builtin: N, making: Making<Extract<BuiltinAnalysisDecl, { readonly builtin: N }>>): Calculation<N> {
  const one = Object.freeze({ builtin });
  MAKING.set(one, making);
  return one;
}

/**
 * Judge the calculations that a page brings along: a sentence for each one that is not the library's own. It goes by which object
 * one is, and never looks into it.
 */
export function judgeCalculations(analyses: unknown): string[] {
  if (analyses === undefined) return [];
  if (!Array.isArray(analyses)) return ['options.analyses must be a list of calculations from "vizfootprint/calculations"'];
  // by its places, so that a hole in the list is one too
  const places = Array.from({ length: analyses.length }, (_, at) => at);
  return places.filter((at) => !MAKING.has(analyses[at])).map((at) =>
    `options.analyses[${at}] is not a calculation of the library — import it by name from "vizfootprint/calculations", of the same copy of the library, and hand it in as it is. One of your own goes into the definition, under analyses`);
}

/** The judged list as the dashboard keeps it. */
export function broughtFrom(analyses: readonly Calculation[] = []): Brought {
  return new Map(analyses.map((one) => [one.builtin, MAKING.get(one)!]));
}

/** What is said of a record whose calculation the page did not bring, at every door that meets one. */
export function notBroughtWords(name: string, brought: Brought = new Map()): string {
  const has = [...brought.keys()];
  return `the page did not bring the "${name}" calculation${has.length > 0 ? `, only ${has.join(', ')}` : ''} — import { ${name} } from "vizfootprint/calculations" and name it where the dashboard is built: { analyses: [${[...has, name].join(', ')}] }`;
}
