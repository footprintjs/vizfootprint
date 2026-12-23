import type { RegisteredAnalysis } from '../../../def/types.js';
import type { Taking } from '../../names/decide.js';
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
 *
 * A commit that says it declares nothing leaves what is in force. Where nothing is, as in
 * the log of one path alone, its record is the only one known under the id, and takes force.
 */
export function adoptDeclaration(session: LiveSession, id: string, module: RegisteredAnalysis, commitId: string, said: { readonly adopts: boolean; readonly declares: boolean }): void {
  if (!said.declares && session.hasAnalysis(id)) return;
  if (!said.adopts && sameDeclaration(session, id, module)) return;
  session.localAnalyses.set(id, module);
  session.localDeclaredBy.set(id, commitId);
}

/** Is `module` the declaration already in force under `id` — the same record, brought again? */
export function sameDeclaration(session: LiveSession, id: string, module: Pick<RegisteredAnalysis, 'record'>): boolean {
  const inForce = session.analysis(id)?.record;
  return inForce !== undefined && JSON.stringify(inForce) === JSON.stringify(module.record);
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
