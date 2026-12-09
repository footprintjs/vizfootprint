/**
 * THE ONE DECIDING FUNCTION for every name an analysis's act would put into
 * the session: its id, the rows it chose, each name it lands, every name it
 * introduces (is it a name at all, and does it read like a name someone else
 * holds), and the table itself. The session asks it before an act runs and
 * again, synchronously, at the act's commit; the writers ask {@link judgeSource}
 * where a column or a table is written. No caller decides any of it on its own.
 *
 * What it reads is handed in as a {@link NameWorld}, so the rule is pure: the
 * session assembles the world (the declarations in force, the names landed at
 * the cursor, the names still being written — `./ledger.ts`) and this file
 * answers.
 */
import type { BuiltinAnalysisDecl } from '../../def/builtinAnalyses.js';
import { escapeQuote } from '../../name/quote.js';
import { nameProblem, readsAs } from '../../name/visible.js';
import {
  isAgentDeclarer,
  type NameDeclarer,
  judgeName,
  namesDeclaredBy,
  namesIntroducedBy,
  spoken,
  takesAsAgent,
  whose,
  type LandedName,
  type NameHolder,
  type NameTaker,
  type SessionName,
  type SupersededName,
} from './rule.js';

/** One analysis in force under its id: its record when it is data, and who declared it. */
export interface DeclarationInForce {
  readonly id: string;
  readonly record: BuiltinAnalysisDecl | undefined;
  readonly declarer: NameDeclarer | undefined;
}

/** What the rule reads, assembled by the session at the moment it asks. */
export interface NameWorld {
  /** Every analysis in force. */
  declarations(): Iterable<DeclarationInForce>;
  /** Who declared the analysis in force under an id, or `undefined` for an id nothing declares. */
  declarerOf(id: string): NameDeclarer | undefined;
  /**
   * The names HELD, each with the analyses holding it: landed at the cursor, or
   * committed and still being written. For `column`, the columns of `table`;
   * for `table`, every derived or filled table (`table` is ignored).
   */
  held(kind: 'column' | 'table', table: string): ReadonlyMap<string, readonly string[]>;
}

/** The act that would take names, and what it ran: the record, whether it declares, and the rows it chose. */
export interface Taking extends NameTaker {
  /** The record the act runs, when it is data (a module carries none). */
  readonly record: BuiltinAnalysisDecl | undefined;
  /** The act brings a declaration that is not the one in force under its id. */
  readonly declares: boolean;
  /**
   * The rows it runs over, as the act chose them: rows it handed the run
   * (`input`), the table it named (`table`, absent when it named none), and
   * the session's default table — what a run that names none reads.
   */
  readonly rows: { readonly input: boolean; readonly table: string | undefined; readonly defaultTable: string };
}

/** The decision: the sentence that refuses the act, or the names it displaces from an agent's analysis. */
export type TakingDecision = { readonly refusal: string } | { readonly supersedes: readonly SupersededName[] };

/**
 * The table the act named, where a run with no options would read another —
 * `undefined` where it named none or named the default table. A run reads
 * `table ?? defaultTable` whatever its record says (the record's own `table`
 * says where its names LAND, not which rows a plain run reads), so the default
 * table is the one table that is not a choice: for every kind, a module
 * included, and known before any row is read.
 */
function chosenTable(taking: Taking): string | undefined {
  const named = taking.rows.table;
  return named !== undefined && named !== taking.rows.defaultTable ? named : undefined;
}

/**
 * Does the act choose its rows — run over rows other than the ones a run with
 * no options reads? It handed the run rows, or named a table other than the
 * session's default.
 */
export function choseRows(taking: Taking): boolean {
  return taking.rows.input || chosenTable(taking) !== undefined;
}

function chosenRowsRefusal(taking: Taking, declarer: NameDeclarer | undefined): string {
  const how = taking.rows.input ? 'it handed the run its own rows' : `it named table "${chosenTable(taking)!}", and a run that names no table reads table "${taking.rows.defaultTable}"`;
  const by =
    declarer === undefined ? 'this session does not know who declared it'
    : declarer.by === 'definition' ? "the dashboard's definition declares it"
    : declarer.by === 'host' ? 'the host registered it'
    : declarer.by === 'declaring' ? `a ${declarer.actor}'s act is declaring it, its commit not landed yet`
    : `a ${declarer.actor}'s act declared it (commit ${declarer.commitId})`;
  return `analysis "${taking.analysisId}" was not declared by an agent's act (${by}): an agent runs that analysis as declared, or not at all — ${how}`;
}

/** Every reserved name: what a declaration in force that no agent made says its act will land. */
function* reserved(world: NameWorld): Iterable<{ readonly name: LandedName; readonly id: string; readonly declarer: NameDeclarer | undefined }> {
  for (const { id, record, declarer } of world.declarations()) {
    if (record === undefined || isAgentDeclarer(declarer)) continue;
    for (const name of namesDeclaredBy(record)) yield { name, id, declarer };
  }
}

const sameName = (a: LandedName, b: LandedName): boolean => a.kind === b.kind && a.name === b.name && (a.kind === 'table' || a.table === b.table);

/** Who holds one name: every analysis that landed it, and every declaration in force — no agent's — that reserves it. */
export function holdersOf(world: NameWorld, name: LandedName): NameHolder[] {
  const holders: NameHolder[] = [];
  for (const analysisId of world.held(name.kind, name.table).get(name.name) ?? []) holders.push({ by: 'analysis', analysisId, declarer: world.declarerOf(analysisId), landed: true });
  for (const r of reserved(world)) if (sameName(r.name, name)) holders.push({ by: 'analysis', analysisId: r.id, declarer: r.declarer, landed: false });
  return holders;
}

/** The sentence for a name that reads like one another holder holds or reserves. */
function alikeRefusal(taker: string, name: SessionName, other: SessionName, holder: string, landed: boolean, declarer: NameDeclarer | undefined): string {
  return `analysis "${taker}" would bring ${spoken(name)}, which reads like ${spoken(other)}, which ${name.kind === 'analysis' ? 'is declared' : `analysis "${holder}" ${landed ? 'holds' : 'is declared to write'}`}, ${whose(declarer)} — a reader cannot tell the two apart; choose a name that reads differently`;
}

/** Is `name` a name a reader can see and tell apart? The sentence that says what is wrong, or `undefined`. */
function badName(taker: string, name: SessionName): string | undefined {
  const problem = nameProblem(name.name);
  return problem === undefined ? undefined : `analysis "${taker}": the ${name.kind === 'analysis' ? 'analysis id' : name.kind === 'column' ? 'column name' : 'table name'} ${escapeQuote(name.name)} ${problem}`;
}

/** A name an agent's act brings that reads like — but is not — a name another holder holds or reserves. */
function readsLikeAnother(world: NameWorld, taker: string, name: LandedName): string | undefined {
  const reads = readsAs(name.name);
  for (const [other, holders] of world.held(name.kind, name.table)) {
    if (other === name.name || readsAs(other) !== reads) continue;
    const holder = holders.find((h) => h !== taker);
    if (holder !== undefined) return alikeRefusal(taker, name, { ...name, name: other }, holder, true, world.declarerOf(holder));
  }
  for (const r of reserved(world)) {
    if (r.id === taker || r.name.kind !== name.kind || (name.kind === 'column' && r.name.table !== name.table)) continue;
    if (r.name.name !== name.name && readsAs(r.name.name) === reads) return alikeRefusal(taker, name, r.name, r.id, false, r.declarer);
  }
  return undefined;
}

/**
 * DECIDE an act's names. `landed` is what its output would land — empty
 * before it runs, so the same function answers the early question (the id,
 * the rows, the names its record brings) and the final one at its commit.
 *
 * An act whose actor is not an agent is never refused here; it is told only
 * which landed names it displaces from an analysis an agent declared.
 */
export function decideTaking(world: NameWorld, taking: Taking, landed: readonly LandedName[]): TakingDecision {
  const id = taking.analysisId;
  if (taking.actor === 'agent') {
    if (taking.declares) {
      const bad = badName(id, { kind: 'analysis', name: id });
      if (bad !== undefined) return { refusal: bad };
      const declarer = world.declarerOf(id);
      const verdict = judgeName({ kind: 'analysis', name: id }, declarer === undefined ? undefined : { by: 'analysis', analysisId: id, declarer, landed: true }, taking);
      if ('refusal' in verdict) return verdict;
      const reads = readsAs(id);
      for (const other of world.declarations()) {
        if (other.id !== id && readsAs(other.id) === reads) return { refusal: alikeRefusal(id, { kind: 'analysis', name: id }, { kind: 'analysis', name: other.id }, other.id, true, other.declarer) };
      }
    }
    // the rows: an analysis an agent did not declare runs as declared, or not at all
    // (an agent's act bringing its own declaration takes as an agent, so the declarer here is one in force)
    if (choseRows(taking) && !takesAsAgent(taking)) return { refusal: chosenRowsRefusal(taking, taking.declarer as NameDeclarer | undefined) };
    if (takesAsAgent(taking)) {
      const introduced = [...landed, ...(taking.record === undefined ? [] : namesIntroducedBy(taking.record))];
      for (const name of introduced) {
        const refusal = badName(id, name) ?? readsLikeAnother(world, id, name);
        if (refusal !== undefined) return { refusal };
      }
    }
  }
  const supersedes: SupersededName[] = [];
  for (const name of landed) {
    for (const holder of holdersOf(world, name)) {
      const verdict = judgeName(name, holder, taking);
      if ('refusal' in verdict) return verdict;
      const heldBy = (holder as Extract<NameHolder, { by: 'analysis' }>).analysisId;
      // a landed name comes once per act, and each analysis holds it once (`NameWorld.held`)
      if (verdict.supersedes) supersedes.push({ ...name, heldBy });
    }
  }
  return { supersedes };
}

/**
 * THE SOURCE LAW, decided here for the writers (`session.ts` · `writeColumns`,
 * `writeTable`): a name the table itself carries is no act's to take, whoever
 * its actor — `exact` is the source name it collides under, when it does. A
 * name an agent's act brought (`takenAsAgent`) may not read like one of
 * `sources` either. The sentence, or `undefined` when the name may land.
 */
export function judgeSource(analysisId: string, name: LandedName, exact: string | undefined, sources: Iterable<string>, takenAsAgent: boolean): string | undefined {
  if (exact !== undefined) {
    const verdict = judgeName(name, { by: 'source', as: exact }, { analysisId, actor: 'system', declarer: undefined });
    return (verdict as { readonly refusal: string }).refusal;
  }
  if (!takenAsAgent) return undefined;
  const reads = readsAs(name.name);
  for (const source of sources) {
    if (source !== name.name && readsAs(source) === reads) {
      return `analysis "${analysisId}" would bring ${spoken(name)}, which reads like the source ${name.kind === 'column' ? `column ${escapeQuote(source)} of table ${escapeQuote(name.table)}` : `table ${escapeQuote(source)}`} — a reader cannot tell the two apart; choose a name that reads differently`;
    }
  }
  return undefined;
}
