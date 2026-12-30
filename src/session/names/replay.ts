/**
 * WHAT A REPLAYED LOG MAY SAY ABOUT NAMES.
 *
 * A log is trusted input: the name rule is asked of live acts, and a replay
 * lands what the log says, reading who declared each analysis and who holds
 * each name from the log itself. It does not ask the rule again — a log
 * written by an older build, or one a host edited, replays as it is. A host
 * that takes a log from somewhere it does not trust checks it before it
 * replays it.
 *
 * Two fields the rule writes are checked, because each states a fact about
 * the log itself, and a log that contradicts one is refused:
 *
 * - `adopts` only on an act whose actor is not an agent, carrying the very
 *   record in force under its id, which an agent's act declared;
 * - `supersedes` only naming an analysis the log shows holding that name on
 *   that table at that point: the nearest earlier commit on the act's branch
 *   that lands the name is that analysis's, and an agent's act declared it.
 *
 * What a log CANNOT show is no contradiction, and is taken at its word. No commit
 * says who brought the code it ran, or that anybody did: an analysis that ran
 * code may be an agent's. So may what was in force be the host's where a commit
 * says `declares: false`. Old logs carry neither field and are not checked.
 * Read in log order, one analysis commit at a time ({@link ReplayNames.step}).
 */
import { kindOf } from '../../def/builtin/kinds/index.js';
import type { BuiltinAnalysisDecl } from '../../def/builtinAnalyses.js';
import { escapeQuote } from '../../name/quote.js';
import { namesDeclaredBy, type LandedName } from './rule.js';

/** One analysis commit, as the replay reads it. */
export interface ReplayedAct {
  readonly commitId: string;
  readonly parent: string | null;
  readonly analysisId: string;
  /** `cause.requestedBy` of the commit. */
  readonly actor: string;
  /** The record it carries, as this library built it (id injected), when it carries one. */
  readonly record: BuiltinAnalysisDecl | undefined;
  /** The commit value's own `declares`, `adopts` and `supersedes`, unread. */
  readonly declares: unknown;
  readonly adopts: unknown;
  readonly supersedes: unknown;
}

/** The names a record says its act lands, or `'unknown'` where a default or a module decides them only when it runs. */
function landsOf(record: BuiltinAnalysisDecl | undefined): readonly LandedName[] | 'unknown' {
  if (record === undefined) return 'unknown';
  const kind = kindOf(record);
  return kind.cuts !== undefined || kind.names?.(record).all === true ? namesDeclaredBy(record) : 'unknown';
}

const isLandedName = (value: unknown): value is LandedName & { readonly heldBy: string } => {
  if (value === null || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (v['kind'] === 'column' || v['kind'] === 'table') && typeof v['name'] === 'string' && typeof v['table'] === 'string' && typeof v['heldBy'] === 'string';
};

export class ReplayNames {
  /** analysis id → its record in force (as JSON, `undefined` for a module) and whether an agent's act declared it. */
  private readonly inForce = new Map<string, { readonly json: string | undefined; readonly agent: boolean }>();
  /** commit id → its parent, and what an analysis commit lands and whether an agent's declaration stood behind it (`'unknown'` for code). */
  private readonly commits = new Map<string, { readonly parent: string | null; readonly analysisId?: string; readonly lands?: readonly LandedName[] | 'unknown'; readonly agent?: boolean | 'unknown' }>();

  constructor(declarations: Iterable<{ readonly id: string; readonly record: BuiltinAnalysisDecl | undefined; readonly agent: boolean }>) {
    for (const { id, record, agent } of declarations) this.inForce.set(id, { json: record === undefined ? undefined : JSON.stringify(record), agent });
  }

  /** A commit that is not an analysis act: only its place in the tree. */
  pass(commitId: string, parent: string | null): void {
    this.commits.set(commitId, { parent });
  }

  /** One analysis act, in log order: the sentence that refuses the replay, or `undefined` — and the adoption rule applied. */
  step(act: ReplayedAct): string | undefined {
    const json = act.record === undefined ? undefined : JSON.stringify(act.record);
    const before = this.inForce.get(act.analysisId);
    if (act.adopts !== undefined) {
      if (act.declares === false) return `says it adopts analysis ${escapeQuote(act.analysisId)}, and that it declares nothing`;
      if (act.adopts !== true || act.actor === 'agent' || json === undefined || before?.json !== json || !before.agent) {
        return `says it adopts analysis ${escapeQuote(act.analysisId)}, but an act adopts only the very record an agent's act declared, and only when its own actor is not an agent`;
      }
    }
    if (act.supersedes !== undefined) {
      if (!Array.isArray(act.supersedes)) return 'carries a "supersedes" that is not a list of names';
      for (const entry of act.supersedes as readonly unknown[]) {
        if (!isLandedName(entry)) return 'carries a "supersedes" entry that is not a name { kind, name, table, heldBy }';
        if (!this.heldAt(act.parent, entry)) {
          return `says it displaced ${entry.kind === 'column' ? `column ${escapeQuote(entry.name)} on table ${escapeQuote(entry.table)}` : `table ${escapeQuote(entry.name)}`} from analysis ${escapeQuote(entry.heldBy)}, which the log does not show holding it there, as an agent's, at that point`;
        }
      }
    }
    // the rule of `adoptDeclaration` (`../runtime/analysis/declaration.ts`)
    if (json !== undefined && (act.declares !== false || before === undefined) && (act.adopts === true || before?.json !== json)) this.inForce.set(act.analysisId, { json, agent: act.actor === 'agent' });
    this.commits.set(act.commitId, { parent: act.parent, analysisId: act.analysisId, lands: landsOf(act.record), agent: json === undefined ? 'unknown' : (this.inForce.get(act.analysisId)?.agent ?? false) });
    return undefined;
  }

  /** May `heldBy`, declared by an agent's act, hold the name at `from`, by all that the log shows (walking back along the branch)? */
  private heldAt(from: string | null, name: LandedName & { readonly heldBy: string }): boolean {
    const same = (n: LandedName): boolean => n.kind === name.kind && n.name === name.name && (n.kind === 'table' || n.table === name.table);
    const seen = new Set<string>();
    for (let at = from; at !== null && !seen.has(at); ) {
      seen.add(at);
      const commit = this.commits.get(at);
      if (commit === undefined) return false;
      if (commit.analysisId !== undefined) {
        const lands = commit.lands!;
        if (commit.analysisId === name.heldBy && (lands === 'unknown' || lands.some(same))) return commit.agent !== false;
        if (lands !== 'unknown' && lands.some(same)) return false;
      }
      at = commit.parent;
    }
    return false;
  }
}
