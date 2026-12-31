import { ANALYSIS_VIEW_PREFIX } from '../../../branches/index.js';
import { recordById } from '../../../log/log.js';
import type { HeldBy, NameWorld } from '../../names/decide.js';
import { isAgentDeclarer, type LandedName } from '../../names/rule.js';
import { branchPath } from '../navigation/lineage.js';
import type { LiveSession } from '../state.js';
import { declaredLast } from './registry.js';

/** Whose name it is that a commit landed: its analysis, and who declared what it ran. */
export const holderOf = (session: LiveSession, commitId: string): HeldBy => ({ analysisId: recordById(session.log, commitId)!.viewId.slice(ANALYSIS_VIEW_PREFIX.length), declarer: session.stepDeclaredBy.get(commitId) });

/**
 * The WORLD the name rule reads (`../../names/decide.ts`), assembled when it is
 * asked: the analyses that are declared and who declared each, and the names held at
 * the cursor (`../../names/ledger.ts`), or at another `place`, each with who declared
 * what the commit that landed it ran.
 *
 * It answers for one decision, and reads the names of a table once: an act can land many
 * columns, and each time the whole path is read.
 *
 * A name is held to keep it for whoever is not an agent. So a column that went with its
 * table, and that only agents made, is held for nobody.
 */
export function nameWorld(session: LiveSession, place = session._cursor): NameWorld {
  /** …each analysis once. Two of its commits may be writing the name: it is an agent's only where every one of them ran what an agent declared. */
  const holders = (commitIds: readonly string[]): readonly HeldBy[] => {
    const byId = new Map<string, HeldBy>();
    for (const held of commitIds.map((id) => holderOf(session, id))) {
      const known = byId.get(held.analysisId);
      if (known === undefined || isAgentDeclarer(known.declarer)) byId.set(held.analysisId, held);
    }
    return [...byId.values()];
  };
  const known = new Map<string, ReturnType<NameWorld['held']>>();
  const heldAt = (kind: LandedName['kind'], table: string): ReturnType<NameWorld['held']> => {
    const path = branchPath(session, place).map(({ id }) => id);
    const names = [...session.names.held(kind, table, path)].map(([name, { commitIds, gone }]) => ({ name, gone, by: holders(commitIds) }));
    return new Map(names.filter(({ gone, by }) => !gone || !by.every(({ declarer }) => isAgentDeclarer(declarer))).map(({ name, by }) => [name, by]));
  };
  return {
    declarations: () => {
      const ids = new Set([...session.analysisIds(), ...session.localDeclaredBy.keys()]);
      return [...ids].map((id) => ({ id, record: session.analysis(id)?.record, declarer: declaredLast(session, id)!.declarer }));
    },
    declaredUnder: (id) => declaredLast(session, id),
    held: (kind, table) => {
      const of = kind === 'table' ? kind : `columns of ${table}`;
      const names = known.get(of) ?? heldAt(kind, table);
      known.set(of, names);
      return names;
    },
  };
}
