import { clauseFields } from '../../../data/index.js';
import { tableFilledBy } from '../../../def/actFilled.js';
import { columnsLandedBy, columnsReadBeside } from '../../../def/builtin/columns.js';
import { builtinChannel, type BuiltinAnalysisDecl } from '../../../def/builtinAnalyses.js';
import type { RegisteredAnalysis } from '../../../def/types.js';
import { escapeQuote } from '../../../name/quote.js';
import { ownTableOf, spoken, type LandedName } from '../../names/rule.js';
import { columnsOfRows, type AnalysisAct } from '../../namespaces.js';
import type { LiveSession } from '../state.js';
import { builtinContext } from '../analysis/context.js';
import { seekTo } from '../navigation/move.js';
import { declaredColumnsOf, effectiveColumnsOf } from '../read/columns.js';
import { columnsGoneAt, physicalTableOf, tablesGoneAt, type AbsentName } from '../read/derived.js';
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
  /** The picks in force there. */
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
}

/** What a step read and what is missing. */
export interface MissingRead extends AbsentName {
  /** It was read through this pick, which had chosen the rows of the step. */
  readonly pick?: PickSaid;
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
 * WHY any: code says which columns it reads (`AnalysisDef.inputs`), and nobody holds it to that. Rows that note who asks
 * for a cell are not the rows it had: code that looks at them closely, or hands them on, answers otherwise. So its answer
 * may always depend on the missing column, and a session shows nothing rather than an answer that may be wrong.
 *
 * A commit of code from before 11.8.0 does not say what it landed (`AnalysisAct.lands`). Where the act before it FAILED,
 * such an act is made again as it always was, unless its code says that it reads the missing column. So the logs of that
 * time come back as they did.
 */
export async function readsAbsent(session: LiveSession, { analysis: { def, record }, table, lands, act, picks }: ActReading, absent: Absent): Promise<MissingRead | undefined> {
  const beside = def.reads ?? [];
  const cut = [table, ...beside, ...lands.filter(({ kind }) => kind === 'column').map((name) => name.table)].find((name) => absent.tables.has(name));
  if (cut !== undefined) return absent.tables.get(cut);

  const older = act?.lands === undefined;
  const had = columnsOfRows(act);
  const others = record === undefined ? [] : columnsReadBeside(record, builtinContext(session));
  for (const on of [table, ...beside]) {
    const gone = absent.columnsOf(on);
    const mayRead = record === undefined ? [...gone.values()].filter(({ given }) => given || !older).map(({ name }) => name) : [];
    const read = on === table ? [...def.inputs.map(({ column }) => column), ...mayRead].filter((name) => had === undefined || had.includes(name)) : [...others, ...mayRead];
    const column = read.find((name) => gone.has(name));
    if (column !== undefined) return gone.get(column);
    // a columns act reads its own table whole, whatever is picked there (`../analysis/rows.ts`)
    const picked = on === table && def.produces === 'columns' ? undefined : await pickMissing(session, on, picks, gone);
    if (picked !== undefined) return picked;
  }
  return undefined;
}

/** What no replay made again and is missing where the session stands. */
export function absentHere(session: LiveSession): Absent {
  return { tables: tablesGoneAt(session), columnsOf: (table) => columnsGoneAt(session, table) };
}

/** The picks in force where the session stands. */
export function picksHere(session: LiveSession): readonly PickSaid[] {
  return [...session.activeFilters].map(([viewId, clause]) => ({ viewId, columns: clauseFields(clause), at: session._cursor! }));
}

/** {@link readsAbsent} of what no replay made again, asked where the session stands: the place where the act is to be made. */
export async function readsNotMade(session: LiveSession, act: Omit<ActReading, 'picks'>): Promise<MissingRead | undefined> {
  return session.notMade.length === 0 ? undefined : readsAbsent(session, { ...act, picks: picksHere(session) }, absentHere(session));
}

/** `column "k" on table "data" is`, as a sentence goes on after it. */
function theseAre(names: readonly LandedName[]): string {
  return names.length === 0 ? 'what it landed is' : `${names.map(spoken).join(' and ')} ${names.length === 1 ? 'is' : 'are'}`;
}

/** An act over rows that the app handed in, in words. */
export function rowsGivenWords(commitId: string, analysisId: string, names: readonly LandedName[]): string {
  return `commit ${commitId} ran analysis "${analysisId}" over rows that the app handed in, and no log carries them: ${theseAre(names)} not here until it is run again`;
}

/** How a pick on what is missing had chosen the rows of a step, in words. */
export function pickMissingWords({ pick, commitId, ...name }: MissingRead & { readonly pick: PickSaid }): string {
  return pick.apart === undefined
    ? `under a pick on ${spoken(name)}, which commit ${commitId} landed and which is not here`
    : `where view ${escapeQuote(pick.viewId)} picked other rows than here, because ${spoken(name)}, which commit ${commitId} landed, is not here`;
}

/** The missing thing that an act read, in words that go on with what follows from it. Of code nobody can say that it read the column, only that its rows had it. */
export function readsAbsentWords(commitId: string, analysisId: string, missing: MissingRead, code: boolean): string {
  const [ran, { pick }] = [`commit ${commitId} ran analysis "${analysisId}"`, missing];
  if (pick !== undefined) return `${ran} ${pickMissingWords({ ...missing, pick })}: `;
  const maybe = code && missing.kind === 'column';
  return `${ran} over ${maybe ? 'rows with ' : ''}${spoken(missing)}, which commit ${missing.commitId} landed and which is not here: ${maybe ? 'its answer may depend on it, so ' : ''}`;
}

/** …where the act is not made again. */
export function readsNotMadeWords(commitId: string, analysisId: string, names: readonly LandedName[], missing: MissingRead, code: boolean): string {
  return `${readsAbsentWords(commitId, analysisId, missing, code)}${theseAre(names)} not here either`;
}

/** An act of code that computes other columns here than its commit says, in words. */
export function otherColumnsWords(commitId: string, analysisId: string, names: readonly LandedName[]): string {
  return `commit ${commitId} ran analysis "${analysisId}" and says that it computed ${names.map(spoken).join(' and ')}, but re-running it computes none of that name: its code is not the code that ran there`;
}
