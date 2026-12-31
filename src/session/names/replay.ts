/**
 * WHAT A REPLAYED LOG MAY SAY ABOUT NAMES.
 *
 * A log is trusted input: the name rule is asked of live acts, and a replay
 * lands what the log says, reading who declared each analysis and who holds
 * each name from the log itself (`./standing.ts`). It does not ask the rule again — a log
 * written by an older build, or one a host edited, replays as it is. A host
 * that takes a log from somewhere it does not trust checks it before it
 * replays it.
 *
 * Two fields the rule writes are checked, because each states a fact about
 * the log itself, and a log that contradicts one is refused:
 *
 * - `adopts` only on an act with a record whose actor is not an agent, where what the
 *   log has under its id may have been an agent's;
 * - `supersedes` only naming an analysis that may have held that name there, as an
 *   agent's: an earlier commit of that analysis on the act's branch names it, and
 *   may have run what an agent declared.
 *
 * What a log CANNOT show is no contradiction, and is taken at its word:
 *
 * - whether an act's values were written. A commit names what its act was about
 *   to write, and the engine may refuse that after the commit. So a later act
 *   that names the same column does not show that an earlier holder lost it;
 * - whose declaration the act of a commit without `declaredBy` ran, where it ran
 *   code or a step of another path, or a record that this session has by itself;
 * - which record an act adopted, where the step of the agent who declared it is on
 *   another path and the log has this one only;
 * - which columns the code of a commit before 11.8.0 computed.
 *
 * Old logs carry neither field and are not checked.
 * Read in log order, one analysis commit at a time ({@link ReplayNames.step}).
 */
import { kindOf } from '../../def/builtin/kinds/index.js';
import { escapeQuote } from '../../name/quote.js';
import type { DeclarationInForce } from './decide.js';
import { heldWith, namesDeclaredBy, type LandedName, type NameDeclarer } from './rule.js';
import { Standings, type StepSaid } from './standing.js';

/** One analysis commit, as the replay reads it. Its `record` is as this library built it (id injected). */
export interface ReplayedAct extends Omit<StepSaid, 'declares' | 'adopts'> {
  readonly parent: string | null;
  /** The columns its commit names (`./landed.ts` · `columnsNamed`). */
  readonly columns: readonly LandedName[] | undefined;
  /** The commit value's own `declares`, `adopts` and `supersedes`, unread. */
  readonly declares: unknown;
  readonly adopts: unknown;
  readonly supersedes: unknown;
}

/** May the act have landed the name, by what its own commit says? Not whether it did: that no commit says. */
function mayHaveLanded({ record, columns }: ReplayedAct, name: LandedName): boolean {
  if (columns !== undefined) return name.kind === 'table' ? columns.length === 0 : columns.some(sameAs(name));
  if (record === undefined) return true;
  const kind = kindOf(record);
  const saysAll = kind.cuts !== undefined || kind.names?.(record).all === true;
  return !saysAll || heldWith(record, namesDeclaredBy(record)).some(sameAs(name));
}

const sameAs = (name: LandedName) => (other: LandedName): boolean => other.kind === name.kind && other.name === name.name && (name.kind === 'table' || other.table === name.table);

const isLandedName = (value: unknown): value is LandedName & { readonly heldBy: string } => {
  if (value === null || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (v['kind'] === 'column' || v['kind'] === 'table') && typeof v['name'] === 'string' && typeof v['table'] === 'string' && typeof v['heldBy'] === 'string';
};

export class ReplayNames {
  private readonly standings: Standings;
  /** commit id → its parent, and its analysis act where an agent's declaration may have stood behind it. */
  private readonly commits = new Map<string, { readonly parent: string | null; readonly mayBeAgents?: ReplayedAct }>();
  /** commit id → who declared what its act ran, for every analysis act that was read. */
  readonly declarers = new Map<string, NameDeclarer | undefined>();

  /** `declarations`: what the session has by itself. */
  constructor(declarations: Iterable<DeclarationInForce>) {
    this.standings = new Standings(declarations);
  }

  /** What the log declared last under each id (`Standings.fromLog`). */
  lastDeclared(): ReturnType<Standings['fromLog']> {
    return this.standings.fromLog();
  }

  /** A commit that is not an analysis act: only its place in the tree. */
  pass(commitId: string, parent: string | null): void {
    this.commits.set(commitId, { parent });
  }

  /** One analysis act, in log order: the sentence that refuses the replay, or `undefined` — and the adoption rule applied. */
  step(act: ReplayedAct): string | undefined {
    const { declarer, mayBeAgents, mayAdopt } = this.standings.read({ ...act, declares: act.declares !== false, adopts: act.adopts === true });
    if (act.adopts !== undefined) {
      if (act.declares === false) return `says it adopts analysis ${escapeQuote(act.analysisId)}, and that it declares nothing`;
      if (act.adopts !== true || act.actor === 'agent' || !mayAdopt) {
        return `says it adopts analysis ${escapeQuote(act.analysisId)}, but an act adopts only the very record an agent's act declared, and only when its own actor is not an agent`;
      }
    }
    if (act.supersedes !== undefined) {
      if (!Array.isArray(act.supersedes)) return 'carries a "supersedes" that is not a list of names';
      for (const entry of act.supersedes as readonly unknown[]) {
        if (!isLandedName(entry)) return 'carries a "supersedes" entry that is not a name { kind, name, table, heldBy }';
        if (!this.mayHaveHeld(act.parent, entry)) {
          return `says it displaced ${entry.kind === 'column' ? `column ${escapeQuote(entry.name)} on table ${escapeQuote(entry.table)}` : `table ${escapeQuote(entry.name)}`} from analysis ${escapeQuote(entry.heldBy)}, which the log does not show holding it there, as an agent's, at that point`;
        }
      }
    }
    this.declarers.set(act.commitId, declarer);
    this.commits.set(act.commitId, { parent: act.parent, ...(mayBeAgents ? { mayBeAgents: act } : {}) });
    return undefined;
  }

  /** May `heldBy` have held the name at `from`, as an agent's? One of its commits back along the branch names it then. */
  private mayHaveHeld(from: string | null, name: LandedName & { readonly heldBy: string }): boolean {
    const seen = new Set<string>();
    for (let at = from; at !== null && !seen.has(at); ) {
      seen.add(at);
      const commit = this.commits.get(at);
      if (commit === undefined) return false;
      if (commit.mayBeAgents?.analysisId === name.heldBy && mayHaveLanded(commit.mayBeAgents, name)) return true;
      at = commit.parent;
    }
    return false;
  }
}
