import { ANALYSIS_VIEW_PREFIX } from '../../../branches/index.js';
import { clauseFields } from '../../../data/index.js';
import { tableFilledBy } from '../../../def/actFilled.js';
import { columnsLandedBy, columnsReadBeside } from '../../../def/builtin/columns.js';
import { builtinChannel, type BuiltinAnalysisDecl } from '../../../def/builtinAnalyses.js';
import type { RegisteredAnalysis } from '../../../def/types.js';
import { recordById } from '../../../log/log.js';
import { escapeQuote } from '../../../name/quote.js';
import { ownTableOf, spoken, type LandedName } from '../../names/rule.js';
import { analysisActOf, columnsOfRows, type AnalysisAct } from '../../namespaces.js';
import type { LiveSession } from '../state.js';
import { builtinContext } from '../analysis/context.js';
import { seekTo } from '../navigation/move.js';
import { declaredColumnsOf, effectiveColumnsOf } from '../read/columns.js';
import { columnsGoneAt, columnsStandingAt, physicalTableOf, tablesGoneAt, tablesStandingAt, type AbsentName, type Standing } from '../read/derived.js';
import { clauseReaches } from '../read/selections.js';

/**
 * WHAT A REPLAY COULD NOT MAKE AGAIN.
 *
 * An act's answer is missing where the app handed in its rows, as no log carries rows, where making it again failed, and
 * where it reads an answer that is missing itself. Nothing stands under its names then (`../read/derived.ts` ·
 * `NotMadeName`). A later act that found an older column of that name there would compute on it, and nobody would see it.
 */

/**
 * What an act landed where it was made: the columns of its code, as its commit says them (`AnalysisAct.lands`), or
 * the names its record gives, or the table that the definition says it fills. An older commit of code does not name its
 * columns, and then nobody can tell. Empty for an act that is wholly in its own answer.
 */
export function landedWhereMade(session: LiveSession, analysisId: string, record: BuiltinAnalysisDecl | undefined, act: AnalysisAct | undefined): readonly LandedName[] {
  const columns = (names: readonly string[], table: string): LandedName[] => names.map((name) => ({ kind: 'column', name, table }));
  if (act?.lands !== undefined && act.lands.length > 0) return columns(act.lands, act.landsOn ?? act.table);
  if (record !== undefined && builtinChannel(record.builtin) === 'columns') return columns(columnsLandedBy(record, session.runtime.relations), ownTableOf(record));
  const table = record?.builtin === 'aggregate' ? cutBy(session, record.name) : tableFilledBy(session.runtime.def, analysisId);
  return table === undefined ? [] : [{ kind: 'table', name: table, table }];
}

/** The table an aggregate cuts, or none where this dashboard has come to declare a table of that name: the declared one is read then. */
function cutBy(session: LiveSession, name: string): string | undefined {
  return session.runtime.tables.includes(name) ? undefined : name;
}

/**
 * From this commit on, nothing stands under these names. Answers the ones that are really missing: a column that the
 * table itself holds was never the act's to land, and whoever reads it reads the table's.
 */
export async function markNotMade(session: LiveSession, { commitId, analysisId }: { readonly commitId: string; readonly analysisId: string }, names: readonly LandedName[], given: boolean): Promise<readonly LandedName[]> {
  seekTo(session, commitId); // which table a name means is a question about the act's own place
  const missing: LandedName[] = [];
  for (const table of new Set(names.map((name) => name.table))) {
    const own = names.some(({ kind }) => kind === 'column') ? await declaredColumnsOf(session, table) : new Set<string>();
    for (const name of names) if (name.table === table && !('has' in own && own.has(name.name))) missing.push(name);
  }
  session.notMade.push(...missing.map((name) => ({ ...name, slot: name.kind === 'table' ? name.name : physicalTableOf(session, name.table), analysisId, commitId, given })));
  return missing;
}

/** An act, as far as what it reads is asked of it: what it ran, over which table, what it landed, and what its commit says. */
export interface ActReading {
  readonly analysis: RegisteredAnalysis;
  readonly table: string;
  readonly lands: readonly LandedName[];
  readonly act: AnalysisAct | undefined;
  /** The commit it was made on, `null` for the first one of a log. What its rows had is asked there, wherever it is to be made. */
  readonly madeOn: string | null;
  /** This session ran it itself. So what was missing there was not on its rows either. */
  readonly ranHere: boolean;
  /** The picks that choose its rows. */
  readonly picks: Iterable<PickSaid>;
}

/** A pick, as far as it is asked which rows it chose. */
export interface PickSaid {
  readonly viewId: string;
  readonly columns: readonly string[];
  /** The commit at which it is asked: the pick is in force there. */
  readonly at: string;
  /** Its view picks otherwise where the step is to be made, because this is missing there. */
  readonly apart?: AbsentName;
  /** The step is to be made under it. Nothing says that it was in force where the step was made. */
  readonly here?: true;
}

/** What a step read and what is missing. The act is the one that had landed it for the step ({@link landedBy}). */
export interface MissingRead extends AbsentName {
  /** It was read through this pick, which had chosen the rows of the step. */
  readonly pick?: PickSaid;
  /** It is, or is on, another table than the step's own. */
  readonly beside?: boolean;
  /** Code does not say whether it read this column. It stood on a table that the code was handed. */
  readonly stood?: boolean;
  /** It is missing where the step was MADE. It may stand where the step is to go. */
  readonly there?: true;
}

/** The names that are missing at one place. */
export interface Absent {
  readonly tables: ReadonlyMap<string, AbsentName>;
  readonly columnsOf: (table: string) => ReadonlyMap<string, AbsentName>;
}

/**
 * The first pick that chose rows of a table and that is not here as it was: a column that it names is missing, or its view
 * picks otherwise. A pick chooses rows only of a table that has every column it names (`../../clausesReaching.ts`), so one
 * on a table that never had them changed nothing there, and is passed over.
 */
export async function pickMissing(session: LiveSession, table: string, picks: Iterable<PickSaid>, gone: ReadonlyMap<string, AbsentName>): Promise<MissingRead | undefined> {
  for (const pick of picks) {
    const missing = pick.apart ?? pick.columns.map((name) => gone.get(name)).find((name) => name !== undefined);
    if (missing !== undefined && clauseReaches(session, pick.viewId, table) && (await hadColumns(session, table, pick))) return { ...missing, pick };
  }
  return undefined;
}

/** Whether a table has every column of a pick at the pick's place, or had it before a replay lost it. A table that no engine can describe may have. */
async function hadColumns(session: LiveSession, table: string, { columns, at }: PickSaid): Promise<boolean> {
  const shown = await effectiveColumnsOf(session, table, at);
  if ('rejected' in shown) return true;
  const names = new Set([...shown.map(({ name }) => name), ...columnsGoneAt(session, table, at).keys()]);
  return columns.every((name) => names.has(name));
}

/**
 * The first missing thing that an act reads: a table it runs over, reads beside or lands columns on, one that a pick of its
 * rows is missing, a column that a calculation of the library reads, or any column that stood on the rows of code.
 *
 * It is missing where the act is to be made. The act that had landed it is the one before the step, on the step's own path:
 * another path may miss that name by another act.
 */
export async function readsAbsent(session: LiveSession, act: ActReading, absent: Absent): Promise<MissingRead | undefined> {
  const { analysis: { def }, table, lands, madeOn, picks } = act;
  const beside = def.reads ?? [];
  const cut = [table, ...beside, ...lands.filter(({ kind }) => kind === 'column').map((name) => name.table)].find((name) => absent.tables.has(name));
  if (cut !== undefined) return { ...landedBy(session, absent.tables.get(cut)!, tablesStandingAt(session, madeOn).get(cut)), beside: cut !== table };

  for (const on of [table, ...beside]) {
    const gone = absent.columnsOf(on);
    const column = gone.size === 0 ? undefined : readsColumn(session, act, on, gone);
    if (column !== undefined) return column;
    // a columns act reads its own table whole, whatever is picked there (`../analysis/rows.ts`)
    const picked = on === table && def.produces === 'columns' ? undefined : await pickMissing(session, on, picks, gone);
    if (picked !== undefined) return picked;
  }
  return undefined;
}

/**
 * The first missing column of one table that an act reads: one that a calculation of the library names, or any that stood
 * on the rows of code where it was made.
 *
 * WHY any: code says which columns it reads (`AnalysisDef.inputs`), and nobody holds it to that. Rows that note who asks
 * for a cell are not the rows it had: code that looks at them closely, or hands them on, answers otherwise. So its answer
 * may always depend on a column that it was handed, and a session shows nothing rather than an answer that may be wrong.
 * It never depends on one that it was not handed, whatever it says that it reads.
 *
 * A commit of code from before 11.8.0 does not say what it landed (`AnalysisAct.lands`). Where the act before it FAILED,
 * such an act is made again as it always was, unless its code says that it reads the missing column. So the logs of that
 * time come back as they did.
 */
function readsColumn(session: LiveSession, { analysis: { def, record }, table, act, madeOn, ranHere }: ActReading, on: string, gone: ReadonlyMap<string, AbsentName>): MissingRead | undefined {
  const own = on === table;
  const code = record === undefined;
  const older = act?.lands === undefined;
  const rows = own ? columnsOfRows(act) : undefined;
  const named = own ? def.inputs.map(({ column }) => column) : code ? [] : columnsReadBeside(record, builtinContext(session));
  const handed = code ? [...gone.values()].filter(({ given }) => given || !older).map(({ name }) => name) : [];
  const stood = columnsHadAt(session, on, madeOn);
  for (const name of [...named, ...handed]) {
    const [missing, had] = [gone.get(name), stood.get(name)];
    if (missing === undefined || (rows !== undefined && !rows.includes(name))) continue;
    if (code && (had === undefined || (ranHere && 'given' in had))) continue;
    return { ...landedBy(session, missing, had), beside: !own, stood: code };
  }
  return undefined;
}

/** The columns that acts had given a table at a place, here or not: the ones landed on it, and the ones it was cut with. */
function columnsHadAt(session: LiveSession, table: string, at: string | null): ReadonlyMap<string, Standing> {
  const cut = tablesStandingAt(session, at).get(table);
  const record = cut === undefined ? undefined : analysisActOf(recordById(session.log, cut.commitId)!.value)?.def;
  const own = record?.builtin === 'aggregate' ? [...record.groupBy, ...record.measures.map((measure) => measure.as)] : [];
  return new Map([...own.map((name) => [name, cut!] as const), ...columnsStandingAt(session, table, at)]);
}

/** What is missing, as the answer of the act that had landed it for a step. Where none had, it stays that of the act missing here. */
function landedBy(session: LiveSession, missing: AbsentName, had: Standing | undefined): MissingRead {
  if (had === undefined) return missing;
  return { ...missing, commitId: had.commitId, analysisId: recordById(session.log, had.commitId)!.viewId.slice(ANALYSIS_VIEW_PREFIX.length) };
}

/** What no replay made again and is missing at one place, by default where the session stands. */
export function absentAt(session: LiveSession, place = session._cursor): Absent {
  return { tables: tablesGoneAt(session, place), columnsOf: (table) => columnsGoneAt(session, table, place) };
}

/** The picks in force where the session stands. */
function picksInForce(session: LiveSession): readonly PickSaid[] {
  return [...session.activeFilters].map(([viewId, clause]) => ({ viewId, columns: clauseFields(clause), at: session._cursor! }));
}

/** …as the picks of the place that a step is carried to. */
export function picksHere(session: LiveSession): readonly PickSaid[] {
  return picksInForce(session).map((pick) => ({ ...pick, here: true }));
}

/** {@link readsAbsent} of an act that a replay is to make again. The session stands at the act's own place, so what is missing and what is picked there is what the act had. */
export async function readsNotMade(session: LiveSession, act: Omit<ActReading, 'picks' | 'ranHere'>): Promise<MissingRead | undefined> {
  return session.notMade.length === 0 ? undefined : readsAbsent(session, { ...act, ranHere: false, picks: picksInForce(session) }, absentAt(session));
}

/** `column "k" on table "data" is`, as a sentence goes on after it. */
function theseAre(names: readonly LandedName[]): string {
  return names.length === 0 ? 'what it landed is' : `${names.map(spoken).join(' and ')} ${names.length === 1 ? 'is' : 'are'}`;
}

/** An act over rows that the app handed in, in words. */
export function rowsGivenWords(commitId: string, analysisId: string, names: readonly LandedName[]): string {
  return `commit ${commitId} ran analysis "${analysisId}" over rows that the app handed in, and no log carries them: ${theseAre(names)} not here until it is run again`;
}

/** How a pick on what is missing chooses the rows of a step, in words. */
export function pickMissingWords({ pick, commitId, ...name }: MissingRead & { readonly pick: PickSaid }): string {
  if (pick.apart !== undefined) return `where view ${escapeQuote(pick.viewId)} picked other rows than here, because ${spoken(name)}, which commit ${commitId} landed, is not here`;
  return `under ${pick.here ? `the pick of view ${escapeQuote(pick.viewId)}` : 'a pick'} on ${spoken(name)}, which commit ${commitId} landed and which is not here`;
}

/** The missing thing that an act reads, in words that go on with what follows from it. Of code nobody can say that it read the column, and of its rows only what the log says: that the column had been landed there. */
export function readsAbsentWords(commitId: string, analysisId: string, missing: MissingRead): string {
  const { kind, name, table, pick, beside, stood, there } = missing;
  const lost = there ? 'which this session could not make again' : 'which is not here';
  const ran = `commit ${commitId} ran analysis "${analysisId}"`;
  if (pick !== undefined) return `${ran}${pick.here ? ', and would read its rows here' : ''} ${pickMissingWords({ ...missing, pick })}: `;
  if (stood) return `${ran}${beside ? ', which also reads' : ' over'} table ${escapeQuote(table)}, where commit ${missing.commitId} had landed column ${escapeQuote(name)}, ${lost}: its answer may depend on it, so `;
  return `${ran} ${beside && kind === 'table' ? 'with' : 'over'} ${spoken(missing)}, which commit ${missing.commitId} landed and ${lost}: `;
}

/** …where the act is not made again. */
export function readsNotMadeWords(commitId: string, analysisId: string, names: readonly LandedName[], missing: MissingRead): string {
  return `${readsAbsentWords(commitId, analysisId, missing)}${theseAre(names)} not here either`;
}

/** An act of code that computes other columns here than its commit says, in words. */
export function otherColumnsWords(commitId: string, analysisId: string, names: readonly LandedName[]): string {
  return `commit ${commitId} ran analysis "${analysisId}" and says that it computed ${names.map(spoken).join(' and ')}, but re-running it computes none of that name: its code is not the code that ran there`;
}
