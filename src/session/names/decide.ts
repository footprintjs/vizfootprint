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
  actOf,
  fixedTableOf,
  isAgentDeclarer,
  type NameDeclarer,
  columnsOfCut,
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

/** One analysis that is declared under its id: its record when it is data, and who declared it. */
export interface DeclarationInForce {
  readonly id: string;
  /** `undefined` for code, also where a replayed log ran it and it is not here. */
  readonly record: BuiltinAnalysisDecl | undefined;
  readonly declarer: NameDeclarer | undefined;
}

/** One analysis holding a landed name, and who declared what its act ran (`undefined` when this session does not know). */
export interface HeldBy {
  readonly analysisId: string;
  readonly declarer: NameDeclarer | undefined;
}

/** What the rule reads, assembled by the session at the moment it asks. */
export interface NameWorld {
  /** Every analysis that is declared, also one whose code is not here. */
  declarations(): Iterable<DeclarationInForce>;
  /** Who declared what was declared last under an id, whether it is here or not; `undefined` for an id nothing was declared under. */
  declaredUnder(id: string): Pick<DeclarationInForce, 'declarer'> | undefined;
  /**
   * The names HELD at the cursor, each with the analyses holding it, once each
   * (`./ledger.ts`). For `column`, the columns of `table`; for `table`, every
   * derived or filled table (`table` is ignored). A column that only agents made
   * and that went with its table is held for nobody, and is not among them.
   */
  held(kind: 'column' | 'table', table: string): ReadonlyMap<string, readonly HeldBy[]>;
}

/** The act that would take names, and what it ran: the record, whether it declares, and the rows it chose. */
export interface Taking extends NameTaker {
  /** The record the act runs, when it is data (a module carries none). */
  readonly record: BuiltinAnalysisDecl | undefined;
  /** The act brings a declaration that is not the one in force under its id. */
  readonly declares: boolean;
  /**
   * The rows it runs over, as the act chose them: rows it handed the run
   * (`input`), the table it named (`table`, absent when it named none), the
   * session's default table — what a run that names none reads — and whether
   * a library door vouched that it fixed the table itself
   * (`fixedByHostDoor`, `./hostDoor.ts`; the vouch is on no package entry).
   */
  readonly rows: { readonly input: boolean; readonly table: string | undefined; readonly defaultTable: string; readonly fixedByHostDoor: boolean };
  /**
   * Did anyone say who is acting — a `cause` or an `as` on the call, or an
   * `as` when the session was opened? When nothing did, the act is an
   * agent's by the session's default, and a refusal says how to name the actor.
   */
  readonly actorStated: boolean;
}

/** The decision: the sentence that refuses the act, or the names it displaces from an agent's analysis. */
export type TakingDecision = { readonly refusal: string } | { readonly supersedes: readonly SupersededName[] };

/**
 * The table the act named that it CHOSE — `undefined` where it named none,
 * the session's default table, or the table its record fixes
 * ({@link fixedTableOf}). Each of those is fixed by the session or by the
 * record, so the act chooses nothing; any other table is its choice. Known
 * for every kind, a module included (a module fixes no table), before any row
 * is read.
 */
function chosenTable(taking: Taking): string | undefined {
  const named = taking.rows.table;
  if (named === undefined || named === taking.rows.defaultTable) return undefined;
  return taking.record !== undefined && named === fixedTableOf(taking.record) ? undefined : named;
}

/**
 * Does the act choose its rows? It handed the run rows, or named a table that
 * neither the session nor the record fixes. A library door's vouch answers
 * for the TABLE only: rows handed to the run are the act's choice, whoever
 * dispatched it.
 */
export function choseRows(taking: Taking): boolean {
  if (taking.rows.input) return true;
  return !taking.rows.fixedByHostDoor && chosenTable(taking) !== undefined;
}

function chosenRowsRefusal(taking: Taking, declarer: NameDeclarer | undefined): string {
  const fixed = taking.record === undefined ? undefined : fixedTableOf(taking.record);
  const may = fixed === undefined || fixed === taking.rows.defaultTable
    ? `it may name only the session's default table "${taking.rows.defaultTable}"${fixed === undefined ? ', its record fixing no table' : ''}`
    : `it may name only the session's default table "${taking.rows.defaultTable}" or the table its record fixes, "${fixed}"`;
  const how = taking.rows.input ? 'it handed the run its own rows' : `it named table "${chosenTable(taking)!}", and ${may}`;
  return `analysis "${taking.analysisId}" was not declared by an agent's act (${by(declarer)}): an agent runs that analysis as declared, or not at all — ${how}`;
}

/** Who declared it, as the clause a run's refusal gives. */
function by(declarer: NameDeclarer | undefined): string {
  if (declarer === undefined) return 'this session does not know who declared it';
  switch (declarer.by) {
    case 'definition': return "the dashboard's definition declares it";
    case 'host': return 'the host registered it';
    case 'act': return `${actOf(declarer.actor)} declared it (commit ${declarer.commitId})`;
    case 'unlanded': return declarer.ended ? `${actOf(declarer.actor)} brought it, its commit did not land` : `${actOf(declarer.actor)} is declaring it, its commit not landed yet`;
  }
}

/**
 * The clause a refusal of an agent's act ends with when nobody said who is
 * acting: the act counted as an agent's by the session's default.
 */
export const UNNAMED_ACTOR =
  "this call named no actor, so it counts as an agent's; if a person or the host is acting, say so: `as` or `cause` on the call, or `as` when the session is opened";

/** A refusal of an agent's act, with {@link UNNAMED_ACTOR} when no actor was stated. */
export function refusalFor(refusal: string, actorStated: boolean): string {
  return actorStated ? refusal : `${refusal} — ${UNNAMED_ACTOR}`;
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
  for (const held of world.held(name.kind, name.table).get(name.name) ?? []) holders.push({ by: 'analysis', ...held, landed: true });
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

/**
 * A name an agent's act brings that reads like — but is not — a name another holder holds or reserves.
 * `cutAnew`: a column of a table that the act cuts. What agents made on the table before goes with it.
 */
function readsLikeAnother(world: NameWorld, taker: string, name: LandedName, cutAnew: boolean): string | undefined {
  const reads = readsAs(name.name);
  for (const [other, holders] of world.held(name.kind, name.table)) {
    if (other === name.name || readsAs(other) !== reads) continue;
    const holder = holders.find((h) => !isAgentDeclarer(h.declarer) || (h.analysisId !== taker && !cutAnew));
    if (holder !== undefined) return alikeRefusal(taker, name, { ...name, name: other }, holder.analysisId, true, holder.declarer);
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
  const decision = decide(world, taking, landed);
  return 'refusal' in decision && taking.actor === 'agent' ? { refusal: refusalFor(decision.refusal, taking.actorStated) } : decision;
}

function decide(world: NameWorld, taking: Taking, landed: readonly LandedName[]): TakingDecision {
  const id = taking.analysisId;
  /** The columns of a table that it cuts: that table's own from then on. */
  const cut = taking.record === undefined ? [] : columnsOfCut(taking.record);
  if (taking.actor === 'agent') {
    if (taking.declares) {
      const bad = badName(id, { kind: 'analysis', name: id });
      if (bad !== undefined) return { refusal: bad };
      // a record carries the id it is declared under, and an agent's carries no other
      const recordId = taking.record?.id;
      if (recordId !== undefined && recordId !== id) {
        return { refusal: `analysis "${id}": its record says it is analysis ${escapeQuote(recordId)} — an agent's record may carry only the id it is declared under` };
      }
      const last = world.declaredUnder(id);
      const verdict = judgeName({ kind: 'analysis', name: id }, last === undefined ? undefined : { by: 'analysis', analysisId: id, declarer: last.declarer, landed: true }, taking);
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
      for (const name of [...landed, ...(taking.record === undefined ? [] : namesIntroducedBy(taking.record))]) {
        const refusal = badName(id, name);
        if (refusal !== undefined) return { refusal };
      }
      for (const name of [...landed, ...(taking.record === undefined ? [] : namesDeclaredBy(taking.record)), ...cut]) {
        const refusal = readsLikeAnother(world, id, name, cut.includes(name));
        if (refusal !== undefined) return { refusal };
      }
    }
  }
  const supersedes: SupersededName[] = [];
  for (const name of [...landed, ...cut]) {
    for (const holder of holdersOf(world, name)) {
      const verdict = judgeName(name, holder, taking);
      if ('refusal' in verdict) return verdict;
      const heldBy = (holder as Extract<NameHolder, { by: 'analysis' }>).analysisId;
      // a landed name comes once per act, and each analysis holds it once (`NameWorld.held`). A column
      // of the table before is not displaced: it went with that table, whose name the act says it took
      if (verdict.supersedes && !cut.includes(name)) supersedes.push({ ...name, heldBy });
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
