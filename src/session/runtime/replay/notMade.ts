import { clauseFields } from '../../../data/index.js';
import { tableFilledBy } from '../../../def/actFilled.js';
import { columnsLandedBy, columnsReadBeside } from '../../../def/builtin/columns.js';
import { builtinChannel, type BuiltinAnalysisDecl } from '../../../def/builtinAnalyses.js';
import type { RegisteredAnalysis } from '../../../def/types.js';
import { ownTableOf, spoken, type LandedName } from '../../names/rule.js';
import type { AnalysisAct } from '../../namespaces.js';
import type { LiveSession } from '../state.js';
import { builtinContext } from '../analysis/context.js';
import { seekTo } from '../navigation/move.js';
import { declaredColumnsOf } from '../read/columns.js';
import { columnsGoneAt, physicalTableOf, tablesGoneAt, type NotMadeName } from '../read/derived.js';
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
 * the names its record gives. An older commit of code says nothing, and then nobody can tell. Empty for an act that is
 * wholly in its own answer.
 */
export function landedWhereMade(session: LiveSession, analysisId: string, record: BuiltinAnalysisDecl | undefined, act: AnalysisAct | undefined): readonly LandedName[] {
  const columns = (names: readonly string[], table: string): LandedName[] => names.map((name) => ({ kind: 'column', name, table }));
  if (act?.lands !== undefined) return columns(act.lands, act.landsOn ?? act.table);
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

/**
 * The first thing that is not here and that an act reads, asked at the act's own place: a table it runs over, reads beside
 * or lands columns on, a column that a pick of its rows names, or one that a calculation of the library reads. Which
 * columns code reads is not known before it runs, so its rows note it (`./codeRows.ts`).
 *
 * `columns`: the ones its rows had, for an act whose commit names them (`AnalysisAct.rows`).
 */
export function readsNotMade(session: LiveSession, { def, record }: RegisteredAnalysis, table: string, lands: readonly LandedName[], columns: readonly string[] | undefined): NotMadeName | undefined {
  if (session.notMade.length === 0) return undefined;
  const beside = def.reads ?? [];
  const tables = tablesGoneAt(session);
  const cut = [table, ...beside, ...lands.filter(({ kind }) => kind === 'column').map((name) => name.table)].find((name) => tables.has(name));
  if (cut !== undefined) return tables.get(cut);

  const picked = (on: string): readonly string[] => [...session.activeFilters].filter(([from]) => clauseReaches(session, from, on)).flatMap(([, clause]) => clauseFields(clause));
  const own = record === undefined ? [] : def.inputs.map(({ column }) => column).filter((name) => columns === undefined || columns.includes(name));
  const others = record === undefined ? [] : columnsReadBeside(record, builtinContext(session));
  // a columns act reads its own table whole, whatever is picked there (`../analysis/rows.ts`)
  const read = [[table, [...own, ...(def.produces === 'columns' ? [] : picked(table))]] as const, ...beside.map((on) => [on, [...others, ...picked(on)]] as const)];
  for (const [on, names] of read) {
    const gone = columnsGoneAt(session, on);
    const missing = names.find((name) => gone.has(name));
    if (missing !== undefined) return gone.get(missing);
  }
  return undefined;
}

/** `column "k" on table "data" is`, as a sentence goes on after it. */
function theseAre(names: readonly LandedName[]): string {
  return names.length === 0 ? 'what it landed is' : `${names.map(spoken).join(' and ')} ${names.length === 1 ? 'is' : 'are'}`;
}

/** An act over rows that the app handed in, in words. */
export function rowsGivenWords(commitId: string, analysisId: string, names: readonly LandedName[]): string {
  return `commit ${commitId} ran analysis "${analysisId}" over rows that the app handed in, and no log carries them: ${theseAre(names)} not here until it is run again`;
}

/** An act that reads what is not here, in words. */
export function readsNotMadeWords(commitId: string, analysisId: string, names: readonly LandedName[], missing: NotMadeName): string {
  return `commit ${commitId} ran analysis "${analysisId}" over ${spoken(missing)}, which commit ${missing.commitId} landed and which is not here: ${theseAre(names)} not here either`;
}

/** An act of code that computes other columns here than its commit says, in words. */
export function otherColumnsWords(commitId: string, analysisId: string, names: readonly LandedName[]): string {
  return `commit ${commitId} ran analysis "${analysisId}" and says that it computed ${names.map(spoken).join(' and ')}, but re-running it computes none of that name: its code is not the code that ran there`;
}
