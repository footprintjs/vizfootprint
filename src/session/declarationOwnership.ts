/**
 * WHO HOLDS A NAME — the session's one rule, in its own words.
 *
 * Every chart, clause and reader bound to an analysis id, a column or a table
 * shows whatever is under that name now. An agent's act that could put its own
 * computation under a name somebody else declared would show it where a person
 * trusts the name. So every name an analysis's act can put into the session —
 * an analysis id, a column on a table, a derived table, a declared table an act
 * fills — is HELD by the DECLARER of the analysis that holds it, never by
 * whoever ran it, and is TAKEN with the authority of whoever CHOSE it:
 *
 * - a name the declaration fixes, landing where the declaration fixes, is the
 *   declarer's choice, judged as the declarer — so running a declaration as
 *   declared is what it always was, whoever runs it;
 * - a name the act's own input chose (the act brings the declaration, reads a
 *   table the declaration does not fix, or hands a module its rows) is the
 *   actor's choice, judged as the actor;
 * - any actor is refused a name the table itself already carries (a source
 *   column, or a table the definition declares);
 * - a taking that is not an agent's may take any other name; taking one an
 *   agent's declaration holds SUPERSEDES it, and the commit says so
 *   (`supersedes` on the act, `./namespaces.ts` · `AnalysisAct`);
 * - an agent's taking may take a name nothing holds, one the same analysis
 *   holds, or one an analysis an agent declared holds — and no other.
 *
 * Pure: the session hands it the name, who holds it (read from the declarations
 * in force and the record at the cursor), who would take it and who chose it,
 * and it answers. No channel carries its own copy (`session.ts` ·
 * `declaringFor` for an id, `claimNames` and the writers for a column or a
 * table), and no caller decides on its own whose authority a taking carries.
 */
import type { BuiltinAnalysisDecl } from '../def/builtinAnalyses.js';
import type { Actor } from '../cause/index.js';
import type { AnalysisDeclarer } from './types.js';

/**
 * Every channel through which an analysis's act puts a name into the session.
 * The README's table (`./README.md`, *Who holds a name*) has rows for each, and
 * the tests are generated from those rows — a channel added here without rows
 * there fails them.
 */
export const NAME_CHANNELS = ['analysis id', 'column', 'derived table', 'filled table'] as const;

/** One name an act would land: a column on a table, or a table (a derived table — its measures with it — or a declared table an act fills). */
export interface LandedName {
  readonly kind: 'column' | 'table';
  readonly name: string;
  /** The table a column lands on; for a table, the table itself. */
  readonly table: string;
}

/** Any name an analysis's act can put into the session: its own id, or a name it lands. */
export type SessionName = { readonly kind: 'analysis'; readonly name: string } | LandedName;

/**
 * Who holds a name now.
 * - `source`: a column of the table itself, or a table the definition declares
 *   — no act's to take, whoever its actor (`as` is the name it collides under).
 * - `analysis`: the analysis whose act landed the name (`landed`), or whose
 *   declaration says it will (`landed: false`), held by that analysis's
 *   DECLARER (`undefined` when this session does not know it).
 */
export type NameHolder =
  | { readonly by: 'source'; readonly as: string }
  | { readonly by: 'analysis'; readonly analysisId: string; readonly declarer: AnalysisDeclarer | undefined; readonly landed: boolean };

/** The act that would take a name: its analysis, its own actor, and the declaration it acts under. */
export interface NameTaker {
  readonly analysisId: string;
  /** The act's own actor — whose authority a name the act chose carries. */
  readonly actor: Actor;
  /**
   * Who declared what the act runs, once it lands — whose authority a name the
   * declaration chose carries: the declaration in force, or `'this act'` when
   * the act's own commit becomes its declarer (it brings a new declaration, or
   * adopts an agent's as its actor's).
   */
  readonly declarer: AnalysisDeclarer | 'this act' | undefined;
}

/** Who chose a name the act would take: the declaration it runs, or the act's own input. */
export type NameChooser = 'declaration' | 'act';

/** What the rule says: the sentence that refuses the taking, or that it may — and whether it supersedes an agent's. */
export type NameVerdict = { readonly refusal: string } | { readonly supersedes: boolean };

/** A name a declaration that is not an agent's took from an agent's, as the commit records it. */
export interface SupersededName extends LandedName {
  /** The analysis that held the name before this act. */
  readonly heldBy: string;
}

/** Is this declaration an agent's act? */
export const isAgentDeclarer = (declarer: AnalysisDeclarer | undefined): boolean => declarer?.by === 'act' && declarer.actor === 'agent';

function whose(declarer: AnalysisDeclarer | undefined): string {
  if (declarer === undefined) return 'whose declarer this session does not know';
  switch (declarer.by) {
    case 'definition':
      return "which the dashboard's definition declares";
    case 'host':
      return 'which the host registered';
    case 'act':
      return `which a ${declarer.actor}'s act declared (commit ${declarer.commitId})`;
  }
}

/** The id's own sentences: who declared it, and that an agent's act may not declare over it. */
function idRefusal(id: string, declarer: AnalysisDeclarer | undefined): string {
  switch (declarer?.by) {
    case 'definition':
      return `analysis "${id}" is the dashboard's own: its definition declares it, and an agent's act may not declare over it — choose another id`;
    case 'host':
      return `analysis "${id}" is the host's own: the host registered it on this session, and an agent's act may not declare over it — choose another id`;
    case 'act':
      return `analysis "${id}" was declared by a ${declarer.actor}'s act (commit ${declarer.commitId}), and an agent's act may not replace it — choose another id`;
    default:
      return `analysis "${id}" is declared, and this session does not know by whom, so an agent's act may not declare over it — choose another id`;
  }
}

const spoken = (name: LandedName): string => (name.kind === 'column' ? `column "${name.name}" on table "${name.table}"` : `table "${name.name}"`);

/** Does this taking carry an agent's authority? The one place that is decided, from who chose the name. */
function takesAsAgent(taker: NameTaker, chosenBy: NameChooser): boolean {
  if (chosenBy === 'act' || taker.declarer === 'this act') return taker.actor === 'agent';
  return isAgentDeclarer(taker.declarer);
}

/**
 * THE RULE, for every name an analysis's act can put into the session, in one
 * place: the name, who holds it, who would take it and who chose it.
 */
export function judgeName(name: SessionName, holder: NameHolder | undefined, taker: NameTaker, chosenBy: NameChooser): NameVerdict {
  if (holder === undefined) return { supersedes: false };
  if (holder.by === 'source') {
    return {
      refusal:
        name.kind === 'column'
          ? `analysis "${taker.analysisId}" would write column "${name.name}" over the declared source column "${holder.as}" of table "${name.table}" — a computed column may not take a source column's name`
          : `analysis "${taker.analysisId}" would land the derived table "${name.name}" over the declared table "${holder.as}" — a computed table may not take a declared table's name`,
    };
  }
  const same = name.kind !== 'analysis' && holder.analysisId === taker.analysisId;
  if (!takesAsAgent(taker, chosenBy)) return { supersedes: !same && name.kind !== 'analysis' && isAgentDeclarer(holder.declarer) };
  if (same || isAgentDeclarer(holder.declarer)) return { supersedes: false };
  // an id is the analysis itself: there is no "same analysis" to re-land it
  if (name.kind === 'analysis') return { refusal: idRefusal(name.name, holder.declarer) };
  const who = chosenBy === 'act' && taker.declarer !== 'this act' && !isAgentDeclarer(taker.declarer) ? "an agent's act chose where it lands, and may not take it" : 'an analysis an agent declared may not take it';
  return {
    refusal: `analysis "${taker.analysisId}" would land ${spoken(name)}, which analysis "${holder.analysisId}" ${holder.landed ? 'holds' : 'is declared to write'}, ${whose(holder.declarer)} — ${who}; choose another name`,
  };
}

/** A name a declaration says its act will land, before it has run; a column with no `table` may land on any table. */
export interface DeclaredName {
  readonly kind: 'column' | 'table';
  readonly name: string;
  readonly table?: string;
}

/**
 * The names a declaration says its act will land, read from the record alone:
 * a formula's, a derive's or a keyed column's `name` (on its `table`, or on any
 * table when it names none, because the act chooses the table it runs over); a
 * clustering's `outColumn` and a layout's `xColumn`/`yColumn` when the record
 * names them; an aggregate's table `name`, which carries its measures with it.
 * Everything else is known only once it runs (a default name, a column brought
 * over, a module's output), and for those the rule holds for landed names only.
 */
export function namesDeclaredBy(record: BuiltinAnalysisDecl): readonly DeclaredName[] {
  const on = (name: string, table: string | undefined): DeclaredName => ({ kind: 'column', name, ...(table === undefined ? {} : { table }) });
  switch (record.builtin) {
    case 'formula':
    case 'derive':
    case 'keyedColumn':
      return [on(record.name, record.table)];
    case 'clustering':
      return record.outColumn === undefined ? [] : [on(record.outColumn, record.table)];
    case 'layout':
      return [record.xColumn, record.yColumn].filter((name) => name !== undefined).map((name) => on(name, record.table));
    case 'aggregate':
      return [{ kind: 'table', name: record.name }];
    default:
      return [];
  }
}

/** The sentence for an act that would land a name another act, still running, is landing. */
export function landingRefusal(taker: string, name: LandedName, holder: string): string {
  return `analysis "${taker}" would land ${spoken(name)}, which analysis "${holder}" is landing in an act still running — nothing was done; try again once it settles`;
}

/** The sentence for an act on an id while another act that declares under it has not settled. */
export function inFlightRefusal(id: string): string {
  return `analysis "${id}": another declaration of that name is still being judged — nothing was done; try again once it settles`;
}
