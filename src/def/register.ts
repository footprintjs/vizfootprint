/**
 * `registerAnalysisSlot` — the one heterogeneous-registry boundary where a
 * declared analysis (a pre-built {@link AnalysisModule}, or a builtin RECORD
 * naming one as data) is normalized into a {@link RegisteredAnalysis} the
 * session drives uniformly with `readonly Row[]`.
 *
 * Lives in its own module (imported by BOTH `buildDashboard` and the session)
 * so neither the def nor the session layer has to import the other for it — the
 * only value edge between the two layers stays `def → session`
 * (`buildDashboard` → `createInteractionSession`), never a cycle.
 */
import { detachedRecord, isBuiltinRecord, kindOf, notBroughtWords, settledRecord, type BuiltinAnalysisContext, type BuiltinAnalysisDecl } from './builtinAnalyses.js';
import type { AnalysisSlot, RegisteredAnalysis } from './types.js';

/** What a slot has to be, at both doors that take one: the definition's and an act's. */
export const NOT_AN_ANALYSIS = 'must be a builtin record { builtin, …options }, or an analysis in code made with defineAnalysis from "vizfootprint/calculations"';

/** Thrown for a record whose calculation the page did not bring. */
export class CalculationNotBrought extends Error {
  override readonly name = 'CalculationNotBrought';
}

const isAnalysisModule = (slot: unknown): slot is Extract<AnalysisSlot, { run: unknown }> => typeof (slot as { run?: unknown } | null | undefined)?.run === 'function';

/** The module that each analysis in code runs. A record is not here: it is data, and compared as data. */
const moduleOf = new WeakMap<RegisteredAnalysis, object>();

/**
 * Do both run the very same code: one module, handed over twice? Two functions cannot be compared, so
 * code made anew is not known to be the same, however equal it looks.
 */
export function sameCode(one: RegisteredAnalysis, other: RegisteredAnalysis): boolean {
  const code = moduleOf.get(one);
  return code !== undefined && code === moduleOf.get(other);
}

/** An analysis that somebody hands over: the definition, the host or an act. One that cannot be made throws, and says why. */
export function registerAnalysisSlot(id: string, slot: AnalysisSlot, context: BuiltinAnalysisContext = {}): RegisteredAnalysis {
  if (isAnalysisModule(slot)) return fromModule(id, slot);
  if (!isBuiltinRecord(slot)) throw new Error(`analysis "${id}" ${NOT_AN_ANALYSIS}`);
  const made = fromRecord(id, slot, context);
  if (made.notBrought !== undefined) throw new CalculationNotBrought(made.notBrought);
  return made;
}

function fromModule(id: string, module: Extract<AnalysisSlot, { run: unknown }>): RegisteredAnalysis {
  // the input generic is erased HERE, so the session can drive any analysis with `readonly Row[]`
  const registered: RegisteredAnalysis = { id, kind: module.kind, def: module.def, run: (input, opts) => module.run(input, opts) };
  moduleOf.set(registered, module);
  return registered;
}

/**
 * The analysis that a record names. A commit carries its record, so a saved session comes here too, and may name a
 * calculation that the page did not bring. That one stands for itself: it says what it reads and lands, so the history
 * is read as ever, and `notBrought` says why it cannot run.
 *
 * A RECORD with no `id` takes the key it was declared under. A module carries
 * its own identity because a developer wrote it and may register it anywhere;
 * a record has no identity except the name a person gave it, and that name is
 * the one they will look for in `why`, in the FDR ledger and in a citation. A
 * factory spelling (`groupby:disease:cases`) leaking into provenance would be
 * an implementation detail wearing a person's name badge. An explicit `id` on
 * a record still wins; modules are untouched.
 *
 * The record is kept beside the module it built, because a record is DATA and a
 * module is not: an act declared from one can carry its own declaration onto
 * the trace, and a replay can then rebuild it from bytes alone (law 6). The
 * record kept is the one that was actually built — id injected — so what
 * replays is what ran, not what was typed. `settledRecord` writes in the one
 * other thing a person may leave out: which declared relation a rollup follows.
 *
 * `context` is what the DASHBOARD knows and the record does not say — its
 * relations, and the calculations its page brought. It rides beside the record
 * rather than into it for the same reason: a relation is the def's to declare,
 * so a log that carried one could replay a join this dashboard never permitted.
 *
 * …and the record kept is a COPY, judged, cloned and frozen where it is
 * admitted (`detachedRecord`): the caller's object stays the caller's, so
 * changing it after the call changes no act, no commit and no declarer.
 */
export function fromRecord(id: string, slot: BuiltinAnalysisDecl, context: BuiltinAnalysisContext): RegisteredAnalysis {
  const record = detachedRecord(settledRecord({ ...slot, id: slot.id ?? id } as BuiltinAnalysisDecl, context));
  const making = context.calculations?.get(record.builtin);
  if (making === undefined) return standIn(id, record, context);
  const module = making.make(record, context);
  return { id, kind: module.kind, def: module.def, load: () => making.load(), run: (input, opts) => module.run(input, opts), record };
}

function standIn(id: string, record: BuiltinAnalysisDecl, context: BuiltinAnalysisContext): RegisteredAnalysis {
  const kind = kindOf(record);
  const { own, beside } = kind.reads(record, context);
  const notBrought = notBroughtWords(record.builtin, context.calculations);
  return {
    id,
    kind: kind.tests === true ? 'test' : 'transform',
    def: { id: record.id!, inputs: own.map((column) => ({ column })), ...(beside !== undefined ? { reads: [beside.table] } : {}), produces: kind.lands },
    run: () => Promise.reject(new CalculationNotBrought(notBrought)),
    record,
    notBrought,
  };
}
