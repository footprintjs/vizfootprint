import { recordById } from '../../../log/log.js';
import { absenceByTable, absenceRead, keysByTable, kindOf, unnamedTable, type BuiltinAnalysisContext } from '../../../def/builtinAnalyses.js';
import { registerAnalysisSlot } from '../../../def/register.js';
import type { RegisteredAnalysis } from '../../../def/types.js';
import type { HeldBy, NameWorld } from '../../names/decide.js';
import { isAgentDeclarer } from '../../names/rule.js';
import { ANALYSIS_VIEW_PREFIX } from '../../../branches/index.js';
import type { GapCode } from '../../types.js';
import type { LiveSession } from '../state.js';
import { columnsGoneAt, derivedAt, derivedTablesAt, filledTablesAt, tablesGoneAt } from '../read/derived.js';

// ── declareAnalysis (the L3 flags' landing spot) ─────────────────────────────

/**
 * What THIS dashboard knows and a builtin record does not say: the calculations
 * its page brought, its relations, and each table's declared absence vocabulary.
 *
 * One reader for both registration doors — the walk's and the replay's — so a
 * replayed act is built against the same dashboard the live one was. It rides
 * BESIDE the record rather than into it because both facts are the def's to
 * declare: a log that carried them could replay a join this dashboard never
 * permitted, or read a silence it never declared.
 */
export function builtinContext(session: LiveSession): BuiltinAnalysisContext {
  return { calculations: session.runtime.calculations, relations: session.runtime.relations, absence: absenceByTable(session.runtime.def.data), keys: keysByTable(session.runtime.def.data) };
}

/**
 * {@link builtinContext} for a record an ACT brings, which reads `table`: a record that
 * names none is given that one, where the dashboard declares no table `data`
 * (`unnamedTable`). The act says which table it means, and its commit then says it too.
 *
 * Only for that door. A record the definition declares, the host registers or a log
 * carries is taken as it is written: nothing there says which table was meant, and a
 * saved session must replay to what it was.
 */
export function broughtContext(session: LiveSession, table: string = session.defaultTable): BuiltinAnalysisContext {
  return { ...builtinContext(session), ...unnamedTable(session.runtime.tables, table) };
}

/**
 * `analysis` as it runs over `table`: itself, or — for a kind that keeps
 * a table's missing cells, and a record that names no table — built again where these rows keep another absence
 * vocabulary than the one it was registered with (`absenceRead`). The record is the same
 * one, so the commit carries the same bytes and the declaration in force does not move.
 *
 * Asked by both doors that run an analysis, the walk's and the replay's.
 */
export function analysisOver(session: LiveSession, analysis: RegisteredAnalysis, table: string): RegisteredAnalysis {
  const { record } = analysis;
  if (record === undefined || analysis.notBrought !== undefined || kindOf(record).keepsAbsence === undefined) return analysis;
  const context = builtinContext(session);
  const over = { ...context, reads: table };
  const about = record as { readonly table?: string };
  return absenceRead(about, context) === absenceRead(about, over) ? analysis : registerAnalysisSlot(analysis.id, record, over);
}

/**
 * The code a refusal about one analysis carries.
 *
 * Two questions, and an analysis may answer them in its own taxonomy
 * (`AnalysisDef.refusalTaxonomy`): `invalid` is "what you declared is not a
 * column", `source` is "the rows it would read could not be read". A declared
 * column answers in the derive codes so an agent can tell a tree it can
 * repair from a source it cannot reach; everything else answers in the
 * general two, exactly as it always has.
 */
/**
 * The WORLD the name rule reads (`../../names/decide.ts`), assembled when it is
 * asked: the analyses in force and who declared each, and the names held —
 * landed at the cursor (a derived column or table resolves only along the
 * cursor's branch path, whose commits are all in the log), with the names
 * committed acts are still writing (`../../names/ledger.ts`) — each with who
 * declared what the commit that landed it ran.
 */
export function nameWorld(session: LiveSession): NameWorld {
  const holder = (commitId: string): HeldBy => ({ analysisId: recordById(session.log, commitId)!.viewId.slice(ANALYSIS_VIEW_PREFIX.length), declarer: session.stepDeclaredBy.get(commitId) });
  /** …each analysis once. Two of its commits may be writing the name: it is an agent's only where every one of them ran what an agent declared. */
  const holders = (commitIds: readonly string[]): readonly HeldBy[] => {
    const byId = new Map<string, HeldBy>();
    for (const held of commitIds.map(holder)) {
      const known = byId.get(held.analysisId);
      if (known === undefined || isAgentDeclarer(known.declarer)) byId.set(held.analysisId, held);
    }
    return [...byId.values()];
  };
  const world: NameWorld = {
    declarations: () => session.analysisIds().map((id) => ({ id, record: session.analysis(id)!.record, declarer: world.declarerOf(id) })),
    declarerOf: (id) => session.analysisDeclaredBy(id),
    held: (kind, table) => {
      const landed = new Map<string, string>();
      // …with the names whose act could not be made again: they stay that analysis's, though nothing stands under them
      const lists = kind === 'column' ? [derivedAt(session, table), columnsGoneAt(session, table)] : [derivedTablesAt(session), filledTablesAt(session), tablesGoneAt(session)];
      for (const names of lists) for (const [name, entry] of names) landed.set(name, entry.commitId);
      return new Map([...session.names.held(kind, table, landed)].map(([name, commitIds]) => [name, holders(commitIds)]));
    },
  };
  return world;
}

export function gapCodeFor(session: LiveSession, analysisId: string, when: 'invalid' | 'source', analysis: RegisteredAnalysis | undefined = session.analysis(analysisId)): GapCode {
  const derived = analysis?.def.refusalTaxonomy === 'derive';
  if (when === 'invalid') return derived ? 'derive-invalid' : 'guard-failed';
  return derived ? 'derive-source-refused' : 'needs-backend-data';
}
