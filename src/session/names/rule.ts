/**
 * WHO HOLDS A NAME — the rule for one name and one holder, in its own words.
 *
 * Every chart, clause and reader bound to an analysis id, a column or a table
 * shows whatever is under that name now. An agent's act that could put its own
 * computation under a name somebody else gave a meaning would show it where a
 * person trusts the name. So:
 *
 * - a name is HELD by the analysis whose act LANDED it (at the cursor, or
 *   committed and still being written), and RESERVED by a declaration in force
 *   that no agent made, where that declaration says its act will land it;
 * - a held name answers for who DECLARED what the act that landed it ran, never
 *   for whoever ran it: a plain run never changes who holds a name. Nor does what
 *   stands under that analysis's id by now, which may be another declaration;
 * - the table itself (a source column, a table the definition declares) is no
 *   act's to take, whoever its actor — the source law, as old as the session;
 * - an act whose actor is not an agent is never refused by this rule. Where it
 *   displaces a landed name an agent's analysis held, its commit says so
 *   (`supersedes`), once;
 * - an agent's act takes with an agent's authority when it brings its own
 *   declaration or runs one an agent's act declared. Then it may take a name
 *   nothing holds or reserves, or one that an agent's analysis holds, its own
 *   among them — and no other. An agent's act that runs a declaration no
 *   agent made runs it as declared, with that declaration's authority, or not
 *   at all (`./decide.ts`, chosen rows): over no table it names, the
 *   session's default table, or the table its record fixes ({@link fixedTableOf}),
 *   and never over rows it hands the run;
 * - a library door that FIXED the table of the act it dispatches may vouch for
 *   it (`./hostDoor.ts`): the table is then not the act's choice. One door
 *   does — the dashboard join's `analyze()` (`../columnHistory/join.ts`), whose
 *   table the host's join profile fixes. The vouch is about the table only:
 *   rows handed to the run are still refused, and it never lets an act take a
 *   name it could not take without it.
 *
 * Pure: it is handed the name, one holder, and the taker, and answers.
 * `./decide.ts` asks it for every holder of every name an act would take.
 */
import { columnsCutBy } from '../../def/builtin/columns.js';
import { kindOf } from '../../def/builtin/kinds/index.js';
import type { BuiltinAnalysisDecl } from '../../def/builtinAnalyses.js';
import type { Actor } from '../../cause/index.js';
import { escapeQuote } from '../../name/quote.js';
import type { AnalysisDeclarer } from '../types.js';

/** One name an act would land: a column on a table, or a table (a derived table — its measures with it — or a declared table an act fills). */
export interface LandedName {
  readonly kind: 'column' | 'table';
  readonly name: string;
  /** The table a column lands on; for a table, the table itself. */
  readonly table: string;
}

/** Are they one name? A column is on its table, and a table may have the name of a column. */
export const sameName = (a: LandedName, b: LandedName): boolean => a.kind === b.kind && a.name === b.name && (a.kind === 'table' || a.table === b.table);

/**
 * Any name an analysis's act can put into the session: its own id, or a name it lands.
 * The README's table (`../README.md`, *Who holds a name*) has rows for each kind, and the
 * tests are generated from those rows: a kind added here without rows there fails them.
 */
export type SessionName = { readonly kind: 'analysis'; readonly name: string } | LandedName;

/**
 * Who holds a name now.
 * - `source`: a column of the table itself, or a table the definition declares
 *   — no act's to take, whoever its actor (`as` is the name it collides under).
 * - `analysis`: the analysis whose act landed the name (`landed: true`, HELD),
 *   or whose declaration in force — no agent's — says it will (`landed: false`,
 *   RESERVED), and who declared it: what that act ran, or what is in force
 *   (`undefined` when this session does not know).
 */
export type NameHolder =
  | { readonly by: 'source'; readonly as: string }
  | AnalysisHolder;

/** …an analysis among them ({@link NameHolder}). */
export interface AnalysisHolder {
  readonly by: 'analysis';
  readonly analysisId: string;
  readonly declarer: NameDeclarer | undefined;
  readonly landed: boolean;
}

/** Who declared an analysis, as the name rule speaks of it: the session's own answer (`analysisDeclaredBy`). */
export type NameDeclarer = AnalysisDeclarer;

/** The act that would take a name: its analysis, its own actor, and the declaration it runs. */
export interface NameTaker {
  readonly analysisId: string;
  /** The act's own actor. */
  readonly actor: Actor;
  /**
   * Who declared what the act runs: the declaration in force, or `'this act'`
   * when the act brings a declaration that is not the one in force (its commit
   * becomes the declarer).
   */
  readonly declarer: NameDeclarer | 'this act' | undefined;
}

/** What the rule says: the sentence that refuses the taking, or that it may — and whether it displaces a name an agent's analysis held. */
export type NameVerdict = { readonly refusal: string } | { readonly supersedes: boolean };

/** A landed name an act displaced from an analysis an agent declared, as the commit records it. */
export interface SupersededName extends LandedName {
  /** The analysis that held the name before this act. */
  readonly heldBy: string;
}

/** Is this declaration an agent's act? */
export const isAgentDeclarer = (declarer: NameDeclarer | undefined): boolean => declarer?.by === 'act' && declarer.actor === 'agent';

/**
 * Does this taking carry an agent's authority? The one place that is decided:
 * an agent's act that brings its own declaration, or runs one an agent's act
 * declared. An agent's act running a declaration nobody's agent made runs it
 * with that declaration's authority — as declared, or not at all.
 */
export const takesAsAgent = (taker: NameTaker): boolean => taker.actor === 'agent' && (taker.declarer === 'this act' || isAgentDeclarer(taker.declarer));

/** `an agent's act`, `a user's act`. */
export const actOf = (actor: Actor): string => `${actor === 'agent' ? 'an' : 'a'} ${actor}'s act`;

/** Who declared it, as a clause: "which the dashboard's definition declares". */
export function whose(declarer: NameDeclarer | undefined): string {
  if (declarer === undefined) return 'whose declarer this session does not know';
  switch (declarer.by) {
    case 'definition':
      return "which the dashboard's definition declares";
    case 'host':
      return 'which the host registered';
    case 'act':
      return `which ${actOf(declarer.actor)} declared (commit ${declarer.commitId})`;
    case 'unlanded':
      return declarer.ended
        ? `which ${actOf(declarer.actor)} brought, though its commit did not land`
        : `which ${actOf(declarer.actor)} is declaring (its commit has not landed yet)`;
  }
}

/** The id's own sentences: who declared it, and that an agent's act may not declare over it. */
function idRefusal(id: string, declarer: NameDeclarer | undefined): string {
  switch (declarer?.by) {
    case 'definition':
      return `analysis "${id}" is the dashboard's own: its definition declares it, and an agent's act may not declare over it — choose another id`;
    case 'host':
      return `analysis "${id}" is the host's own: the host registered it on this session, and an agent's act may not declare over it — choose another id`;
    case 'act':
      return `analysis "${id}" was declared by ${actOf(declarer.actor)} (commit ${declarer.commitId}), and an agent's act may not replace it — choose another id`;
    case 'unlanded':
      return declarer.ended
        ? `analysis "${id}" was brought by ${actOf(declarer.actor)} whose commit did not land, and an agent's act may not replace it — choose another id`
        : `analysis "${id}" is being declared by ${actOf(declarer.actor)} whose commit has not landed yet, and an agent's act may not replace it — choose another id`;
    default:
      return `analysis "${id}" is declared, and this session does not know by whom, so an agent's act may not declare over it — choose another id`;
  }
}

/** A name in a sentence, quoted so a character a reader cannot see is shown. */
export const spoken = (name: SessionName): string =>
  name.kind === 'analysis' ? `analysis ${escapeQuote(name.name)}` : name.kind === 'column' ? `column ${escapeQuote(name.name)} on table ${escapeQuote(name.table)}` : `table ${escapeQuote(name.name)}`;

/**
 * THE RULE for one name and one holder. The source law's sentences are the
 * session's own, word for word as they always were; every other refusal names
 * the name, the analysis that holds it and who declared that analysis.
 */
export function judgeName(name: SessionName, holder: NameHolder | undefined, taker: NameTaker): NameVerdict {
  if (holder === undefined) return { supersedes: false };
  if (holder.by === 'source') {
    return {
      refusal:
        name.kind === 'column'
          ? `analysis "${taker.analysisId}" would write column "${name.name}" over the declared source column "${holder.as}" of table "${name.table}" — a computed column may not take a source column's name`
          : `analysis "${taker.analysisId}" would land the derived table "${name.name}" over the declared table "${holder.as}" — a computed table may not take a declared table's name`,
    };
  }
  if (name.kind === 'analysis') {
    // an id is the analysis itself: only an agent's declaration may be declared over by an agent
    return !takesAsAgent(taker) || isAgentDeclarer(holder.declarer) ? { supersedes: false } : { refusal: idRefusal(name.name, holder.declarer) };
  }
  const agents = isAgentDeclarer(holder.declarer);
  // WHY its own id is no reason: the id may have stood for a person's declaration when the name landed.
  // Only a name that LANDED can be displaced, and only another analysis displaces it
  if (agents || !takesAsAgent(taker)) return { supersedes: agents && holder.landed && holder.analysisId !== taker.analysisId };
  return {
    refusal: `analysis "${taker.analysisId}" would land ${spoken(name)}, which analysis "${holder.analysisId}" ${holder.landed ? 'holds' : 'is declared to write'}, ${whose(holder.declarer)} — an analysis an agent declared may not take it; choose another name`,
  };
}

/** A name a declaration says its act will land, and the table it lands on. */
export type DeclaredName = LandedName;

/**
 * The table a record FIXES: the one it names (`table`), else the one its
 * builtin has of its own (`nodes` for a layout, `edges` for a bringOver).
 * `undefined` for a record that names none and whose builtin has none — it
 * fixes no table. An agent may run a declaration no agent made over this
 * table (`./decide.ts`): the record chose it, not the act.
 */
export function fixedTableOf(record: BuiltinAnalysisDecl): string | undefined {
  const table = 'table' in record ? record.table : undefined;
  if (typeof table === 'string') return table;
  return kindOf(record).ownTable;
}

/**
 * The table a builtin record's act lands its columns on: the table it fixes
 * ({@link fixedTableOf}), else `data`, the builtins' own landing table for a
 * record that fixes none (`../../def/builtinAnalyses.ts`). The table a run
 * READS may differ (`DeclareAnalysisOptions.table`); where the record's names
 * LAND does not move with it. An act that brings such a record to a dashboard
 * without a table `data` first writes one into it
 * (`../../def/builtin/context.ts` · `unnamedTable`), so there it fixes one.
 */
export function ownTableOf(record: BuiltinAnalysisDecl): string {
  return fixedTableOf(record) ?? 'data';
}

/**
 * The names a declaration says its act will land, read from the record:
 * a formula's, a derive's or a keyed column's `name`; a clustering's
 * `outColumn` and a layout's `xColumn`/`yColumn` when the record names them —
 * each on the table the record lands on ({@link ownTableOf}); an aggregate's
 * table `name`, which carries its measures with it; a rollup's measures, each a
 * column under its own name. Everything else is known only once it runs
 * (a default name, a column brought over, a module's output), and for those
 * only landed names are held.
 *
 * Each kind says its own (`../../def/builtin/kind.ts` · `names`, `cuts`). A kind
 * this version does not know, in a record read as JSON, says none.
 */
export function namesDeclaredBy(record: BuiltinAnalysisDecl): readonly DeclaredName[] {
  const kind = kindOf(record);
  const cut = kind.cuts?.(record);
  if (cut !== undefined) return [{ kind: 'table', name: cut.name, table: cut.name }];
  const table = ownTableOf(record);
  return (kind.names?.(record).columns ?? []).map((name) => ({ kind: 'column', name, table }));
}

/** The columns of the table that a record cuts, its groups and its measures. None for a record that cuts none. */
export function columnsOfCut(record: BuiltinAnalysisDecl): readonly LandedName[] {
  const cut = kindOf(record).cuts?.(record);
  return cut === undefined ? [] : columnsCutBy(record).map((name) => ({ kind: 'column', name, table: cut.name }));
}

/** The names that an act holds from its commit on: those it landed, and with a table that its record cut, the columns of that table. */
export function heldWith(record: BuiltinAnalysisDecl | undefined, landed: readonly LandedName[]): readonly LandedName[] {
  return record === undefined || !landed.some(({ kind }) => kind === 'table') ? landed : [...landed, ...columnsOfCut(record)];
}

/** Every name a record brings that a reader will see: the names it lands ({@link namesDeclaredBy}) and an aggregate's measures, the columns of its table. */
export function namesIntroducedBy(record: BuiltinAnalysisDecl): readonly LandedName[] {
  const { name: table, measures } = kindOf(record).cuts?.(record) ?? { name: '', measures: [] };
  return [...namesDeclaredBy(record), ...measures.map(({ as }): LandedName => ({ kind: 'column', name: as, table }))];
}
