import type { RegisteredAnalysis } from '../../../def/types.js';
import { recordById } from '../../../log/log.js';
import { escapeQuote } from '../../../name/quote.js';
import type { Taking } from '../../names/decide.js';
import { ownTableOf } from '../../names/rule.js';
import { analysisActOf } from '../../namespaces.js';
import { stampCause } from '../../stampCause.js';
import type { DeclareAnalysisOptions } from '../../types.js';
import type { LiveSession } from '../state.js';

/**
 * The shared rule for a commit that carries a declaration, on replay: the
 * declaration it carries takes force, and its commit is who declared it —
 * unless it is the declaration already in force (the same record, carried
 * again by a plain run of it, or re-declared unchanged), whose declarer
 * stands, or the commit says it adopts an agent's declaration. So a plain
 * run never changes who declared a name, a definition's own analysis stays
 * the definition's, and a replay of the log, read in order, answers what
 * the live session answered.
 */
export function adoptDeclaration(session: LiveSession, id: string, module: RegisteredAnalysis, commitId: string, adopts: boolean): void {
  if (!adopts && sameDeclaration(session, id, module)) return;
  session.localAnalyses.set(id, module);
  session.localDeclaredBy.set(id, commitId);
}

/** Is `module` the declaration already in force under `id` — the same record, brought again? */
export function sameDeclaration(session: LiveSession, id: string, module: Pick<RegisteredAnalysis, 'record'>): boolean {
  const inForce = session.analysis(id)?.record;
  return inForce !== undefined && JSON.stringify(inForce) === JSON.stringify(module.record);
}

/**
 * Why the step `commitId` is not run again under `id`, or nothing.
 *
 * An id says which analysis, not which record: a step that is run again on another path
 * (`../navigation/applyRecipe.ts`) runs what is declared under its id NOW, over the table
 * the step read. Where that is a later record whose columns are for ANOTHER table, they
 * would be made of the one's rows and land beside the other's.
 *
 * Asked of a record that lands columns, and of no other: a statistic and a summary are of
 * the rows they read, and where the columns of a module land is known once it has run.
 */
export function declaredForAnotherTable(session: LiveSession, id: string, commitId: string): string | undefined {
  const step = analysisActOf(recordById(session.log, commitId)!.value);
  const now = session.analysis(id);
  if (step === undefined || now?.record === undefined || now.def.produces !== 'columns') return undefined;
  const table = ownTableOf(now.record);
  if (table === step.table || sameDeclaration(session, id, { record: step.def })) return undefined;
  const [its, read] = [escapeQuote(table), escapeQuote(step.table)];
  return `analysis ${escapeQuote(id)} was declared again since, for table ${its}, and this step read table ${read}: run now, it would put values made of the rows of ${read} beside the rows of ${its} — declare what the step ran again on this path, under another id to keep both`;
}

/**
 * WHO TAKES the names an act lands (`../../names/decide.ts` · `Taking`), read at
 * the moment it is asked: the act's actor, who declared what it runs (the
 * declaration in force, or `'this act'`), the record, and the rows it chose
 * — rows it handed the run, or the table it named.
 */
export function declarationOf(session: LiveSession, id: string, analysis: RegisteredAnalysis | undefined, opts: DeclareAnalysisOptions, rowsFixedByHostDoor: boolean): (declarer: 'this act' | undefined) => Taking {
  return (declarer) => ({
    analysisId: id,
    // asked when the act is judged: an unreadable cause has already thrown by then, where it always did
    actor: stampCause(opts.cause ?? { requestedBy: opts.as ?? session.defaultActor, computedBy: 'system' }, 'analyze', opts.as).requestedBy,
    declarer: declarer ?? session.analysisDeclaredBy(id),
    record: analysis?.record,
    declares: declarer === 'this act',
    rows: { input: opts.input !== undefined, table: opts.table, defaultTable: session.defaultTable, fixedByHostDoor: rowsFixedByHostDoor },
    actorStated: actorStated(session, opts),
  });
}

/** Did anyone say who is acting: a `cause` or an `as` on the call, or an `as` when the session was opened? */
export function actorStated(session: LiveSession, opts: DeclareAnalysisOptions): boolean {
  return opts.cause !== undefined || opts.as !== undefined || session.actorStatedBySession;
}
