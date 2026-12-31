import { ANALYSIS_VIEW_PREFIX } from '../../../branches/index.js';
import { recordById } from '../../../log/log.js';
import type { HeldBy, NameWorld } from '../../names/decide.js';
import { isAgentDeclarer } from '../../names/rule.js';
import { branchPath } from '../navigation/lineage.js';
import type { LiveSession } from '../state.js';
import { declaredLast } from './registry.js';

/**
 * The WORLD the name rule reads (`../../names/decide.ts`), assembled when it is
 * asked: the analyses in force and who declared each, and the names held at the
 * cursor (`../../names/ledger.ts`), each with who declared what the commit that
 * landed it ran.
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
  return {
    declarations: () => session.analysisIds().map((id) => ({ id, record: session.analysis(id)!.record, declarer: session.analysisDeclaredBy(id) })),
    declaredUnder: (id) => declaredLast(session, id),
    held: (kind, table) => {
      const path = branchPath(session, session._cursor).map(({ id }) => id);
      return new Map([...session.names.held(kind, table, path)].map(([name, commitIds]) => [name, holders(commitIds)]));
    },
  };
}
