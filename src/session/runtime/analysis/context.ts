import { recordById } from '../../../log/log.js';
import { absenceByTable, keysByTable, unnamedTable, type BuiltinAnalysisContext } from '../../../def/builtinAnalyses.js';
import type { RegisteredAnalysis } from '../../../def/types.js';
import type { NameWorld } from '../../names/decide.js';
import { ANALYSIS_VIEW_PREFIX } from '../../../branches/index.js';
import type { GapCode } from '../../types.js';
import type { LiveSession } from '../state.js';
import { derivedAt, derivedTablesAt, filledTablesAt } from '../read/derived.js';

// ── declareAnalysis (the L3 flags' landing spot) ─────────────────────────────

/**
 * What THIS dashboard knows and a builtin record does not say: its relations,
 * and each table's declared absence vocabulary.
 *
 * One reader for both registration doors — the walk's and the replay's — so a
 * replayed act is built against the same dashboard the live one was. It rides
 * BESIDE the record rather than into it because both facts are the def's to
 * declare: a log that carried them could replay a join this dashboard never
 * permitted, or read a silence it never declared.
 *
 * `reads` is the table the act reads, which a record that names none is about
 * where the dashboard declares no table `data` (`unnamedTable`): the session's
 * default table, unless the act named another.
 */
export function builtinContext(session: LiveSession, reads: string = session.defaultTable): BuiltinAnalysisContext {
  return { relations: session.runtime.relations, absence: absenceByTable(session.runtime.def.data), keys: keysByTable(session.runtime.def.data), ...unnamedTable(session.runtime.tables, reads) };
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
 * committed acts are still writing (`../../names/ledger.ts`).
 */
export function nameWorld(session: LiveSession): NameWorld {
  const landedBy = (commitId: string): string => recordById(session.log, commitId)!.viewId.slice(ANALYSIS_VIEW_PREFIX.length);
  const world: NameWorld = {
    declarations: () => session.analysisIds().map((id) => ({ id, record: session.analysis(id)!.record, declarer: world.declarerOf(id) })),
    declarerOf: (id) => session.analysisDeclaredBy(id),
    held: (kind, table) => {
      const landed = new Map<string, string>();
      if (kind === 'column') for (const [name, entry] of derivedAt(session, table)) landed.set(name, landedBy(entry.commitId));
      else for (const tables of [derivedTablesAt(session), filledTablesAt(session)]) for (const [name, entry] of tables) landed.set(name, landedBy(entry.commitId));
      return session.names.held(kind, table, landed);
    },
  };
  return world;
}

export function gapCodeFor(session: LiveSession, analysisId: string, when: 'invalid' | 'source', analysis: RegisteredAnalysis | undefined = session.analysis(analysisId)): GapCode {
  const derived = analysis?.def.refusalTaxonomy === 'derive';
  if (when === 'invalid') return derived ? 'derive-invalid' : 'guard-failed';
  return derived ? 'derive-source-refused' : 'needs-backend-data';
}
