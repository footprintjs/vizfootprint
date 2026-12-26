/**
 * IS EVERY SENTENCE OF A RECORD SO, AND IS NONE MISSING? Each one is read back into what it claims, and the log is asked, or an open
 * session that stands where the step was made. The other way round, what has to be said of a step is said: of code, of rows that the
 * page handed in, of a step that no session counts, and of words that state what does not stand there. The sentences are spelled here
 * once more, so that nobody changes one without asking again whether it is so.
 */
import { encodingKey, linkKey } from '../branches/keys.js';
import type { CommitRecord } from '../log/index.js';
import { sameData } from '../prose/status.js';
import type { ProseBasis, ProseProposal, ProseRecord } from '../prose/types.js';
import { RESERVED_PROBE_FIELDS } from '../session/namespaces.js';
import { effectiveColumnsOf } from '../session/runtime/read/columns.js';
import { columnsGoneAt, derivedAt, tablesGoneAt } from '../session/runtime/read/derived.js';
import type { LiveSession } from '../session/runtime/state.js';
import { actOf, isOlderCode, picksIn, usedBy, type Found, type RecordOf } from './checks.coverage.helpers.js';
import { columnKey, sessionRecord, tableKey } from './index.js';
import type { RandomSession, Session } from './sessions.coverage.helpers.js';
import { shownBy, stepsOf, type StepOfSession } from './shown.coverage.helpers.js';

/** Where a step was made: the steps of its path before it, and an open session that stands there. */
interface Place {
  readonly one: RandomSession;
  readonly step: StepOfSession;
  readonly before: readonly CommitRecord[];
  readonly at: LiveSession;
  /** What every step of the log touched, by its commit. */
  readonly touched: ReadonlyMap<string, ReadonlySet<string>>;
}
type IsSo = (place: Place, ...names: readonly string[]) => boolean | Promise<boolean>;

const TABLES = ['nodes', 'edges', 'made', 'cutA', 'cutB'];
const live = (session: Session): LiveSession => session as unknown as LiveSession;
const hasStep = ({ before }: Place, id: string): boolean => before.some((commit) => commit.id === id);
const madeBySteps = (at: LiveSession, table: string): readonly string[] => [...derivedAt(at, table).keys(), ...columnsGoneAt(at, table).keys()];
const isNamed = ({ one }: Place, table: string, column: string): boolean => {
  const { rows = [], columns = {} } = one.def.data[table] ?? {};
  return column in (rows[0] ?? columns);
};
const isOlderCodeOn = (table: string) => (commit: CommitRecord): boolean => isOlderCode(commit) && (actOf(commit).landsOn ?? actOf(commit).table) === table;
/** Every step that touched the same after this one, and before the place. */
const wasTouchedAgain = ({ before, touched }: Place, id: string): boolean => {
  const later = before.slice(before.findIndex((commit) => commit.id === id) + 1);
  return [...touched.get(id)!].every((key) => later.some((commit) => touched.get(commit.id)!.has(key)));
};

/** The code ran over that table, and these are the columns that steps had made there, of those that its rows had. Rows that are not the table's have none of them. */
const isCodeOver = ({ step: { commit }, at }: Place, table: string, listed?: string): boolean => {
  const { def, table: read, rows } = actOf(commit) as ReturnType<typeof actOf> & { readonly rows?: 'given' | { readonly columns: readonly string[] } };
  const made = rows === 'given' ? [] : madeBySteps(at, table).filter((name) => rows === undefined || rows.columns.includes(name));
  return def === undefined && read === table && (tablesGoneAt(at).has(table) || sameData([...made].sort(), (listed?.split(', ').map((name) => JSON.parse(name) as string) ?? []).sort()));
};
/** Its commit does not say whether it made columns, because a test stays a step where none of them could land, and a pick is there that would have counted if not. */
const mayBePicked = ({ step }: Place): boolean => step.commit.field === 'pValue' && sameData(actOf(step.commit).lands, []) && actOf(step.commit).landsOn === undefined && picksIn(usedBy(step)).length > 0;
const CODE = 'This step ran the page\'s own code over table "(.+?)"\\. Its commit does not say which columns the code read, ';
const MADE_THERE = '\\.(?: Steps before it made these columns there: (.+)\\.)?$';

const CLAIMS = {
  handedIn: [/^The page handed in the rows of this calculation\. No log carries rows, so nobody can say here where they came from\.$/, ({ one, step }) => one.handed.has(step.commit.id)],
  code: [new RegExp(`^${CODE}or whether it read another table${MADE_THERE}`), isCodeOver],
  codeUnderPicks: [
    new RegExp(`^${CODE}whether it read another table, or whether a pick narrowed its rows${MADE_THERE}`),
    (place, table, made) => isCodeOver(place, table!, made) && mayBePicked(place),
  ],
  olderCode: [/^This step ran the page's own code, and a version before 11\.8\.0 recorded it\. Its commit does not say what the code read, which columns it made, or whether a pick narrowed its rows\.$/, ({ step }) => isOlderCode(step.commit)],
  tableNotHere: [/^The definition has no table "(.+)", and no step of this path made one\.$/, ({ at, one }, table) => !(table! in one.def.data) && !at.tablesAt().includes(table!) && !tablesGoneAt(at).has(table!)],
  columnNotHere: [
    /^As far as this definition and the steps before it say, table "(.+)" has no column "(.+)" at this step\.$/,
    async ({ at }, table, column) => {
      const here = await effectiveColumnsOf(at, table!);
      // a column that the session lost was made by a step all the same
      return !columnsGoneAt(at, table!).has(column!) && ('rejected' in here || !here.some(({ name }) => name === column));
    },
  ],
  columnMayBeMade: [/^The definition does not name column "(.+)" of table "(.+)"\. A step before this one may have made it: one of them does not say which columns it made\.$/, (place, column, table) => !isNamed(place, table!, column!) && place.before.some(isOlderCodeOn(table!))],
  columnMadeAgain: [
    /^After the step that made column "(.+)" of table "(.+)", another one may have made it again: that one does not say which columns it made\.$/,
    ({ before, touched }, column, table) => before.some(({ id }, step) => touched.get(id)!.has(columnKey(table!, column!)) && before.slice(step + 1).some(isOlderCodeOn(table!))),
  ],
  pickMayReach: [
    /^The pick on "(.+)" is on column "(.+)"\. Neither the definition nor the steps say whether table "(.+)" has a column of that name, so nobody can say here whether the pick narrowed its rows\.$/,
    (place, viewId, column, table) => {
      const { field, fields = [field] } = (place.at.activeFilters.get(viewId!) ?? {}) as { readonly field?: string; readonly fields?: readonly (string | undefined)[] };
      return fields.includes(column) && !isNamed(place, table!, column!) && !derivedAt(place.at, table!).has(column!);
    },
  ],
  chartNotHere: [/^The definition has no chart "(.+)", so a session shows nothing of this step\.$/, ({ step, one, touched }, viewId) => !(viewId!.split('~')[0]! in one.def.actors) && touched.get(step.commit.id)!.size === 0],
  nameKept: [/^A session keeps the name "(.+)" for itself, so it does not count this step\.$/, ({ step, touched }, name) => step.commit.field === name && RESERVED_PROBE_FIELDS.has(name!) && touched.get(step.commit.id)!.size === 0],
  notOnPath: [/^It names commit "(.+)", which is no earlier step of this path\.$/, (place, id) => !hasStep(place, id!)],
  leavesNothing: [/^It names commit "(.+)"\. That step changed nothing that this record holds, so the way back does not lead to it\.$/, (place, id) => hasStep(place, id!) && place.touched.get(id!)!.size === 0],
  overwritten: [/^It names commit "(.+)"\. Later steps have set or cleared the same things since, so the way back does not lead to it\.$/, (place, id) => hasStep(place, id!) && place.touched.get(id!)!.size > 0 && wasTouchedAgain(place, id!)],
  otherPick: [/^It was written against a pick on "(.+)" that is not the one in force at this step\.$/, ({ step, at }, viewId) => !sameData(basisOf(step.commit).filters![viewId!], { ...at.activeFilters.get(viewId!) })],
  otherAxis: [/^It was written against "(.+)" on "(.+)", and that is not the column there at this step\.$/, ({ step, at }, column, channel) => at.viewEncodings(step.commit.viewId.slice('prose:'.length))[channel!] !== column],
  neverRan: [/^It was written against the calculation "(.+)", which no step of this path had run\.$/, ({ before }, id) => !before.some(({ viewId }) => viewId === `analysis:${id}`)],
} as const satisfies Readonly<Record<string, readonly [sentence: RegExp, isSo: IsSo]>>;
type Claim = keyof typeof CLAIMS;
const CLAIM_LIST = Object.entries(CLAIMS) as unknown as readonly (readonly [claim: Claim, [sentence: RegExp, isSo: IsSo]])[];

/** The words of a commit, also where they are a draft. */
const wordsOf = ({ field, value }: CommitRecord): ProseRecord => (field.endsWith(':proposal') ? (value as ProseProposal).record : (value as ProseRecord));
const basisOf = (commit: CommitRecord): ProseBasis => wordsOf(commit).basis ?? {};

/** What has to be said of a step, each with the names that its sentence begins with, wherever it is so. */
function askedOf(place: Place): readonly (readonly [claim: Claim, ...names: readonly string[]])[] {
  const { one, step: { commit } } = place;
  const citing = (id: string) => (['notOnPath', 'leavesNothing', 'overwritten'] as const).map((claim) => [claim, id] as const);
  const { viewId, field, value } = commit;
  if (one.uncounted.has(commit.id)) return [viewId in one.def.actors || viewId.includes('~') ? ['nameKept', field] : ['chartNotHere', viewId]];
  if (viewId.startsWith('analysis:')) {
    const { table, def, rows } = actOf(commit);
    const ofCode = isOlderCode(commit) ? (['olderCode'] as const) : ([mayBePicked(place) ? 'codeUnderPicks' : 'code', table] as const);
    return [...(rows === 'given' ? [['handedIn'] as const] : []), ...(def === undefined ? [ofCode] : [])];
  }
  if (viewId.startsWith('annotation:')) return one.session.log.records.some(({ id }) => id === field) ? citing(field) : [];
  if (!viewId.startsWith('prose:') || value === null) return [];
  const { refs = [], author } = wordsOf(commit);
  const { filters = {}, encodings = {}, columns = [], analysisId } = basisOf(commit);
  const cited = [(value as { readonly proposal?: string }).proposal, author.acceptedFrom, ...refs.map((ref) => ref.commit)];
  return [
    ...cited.flatMap((id) => (id === undefined ? [] : citing(id))),
    ...Object.keys(filters).map((chart) => ['otherPick', chart] as const),
    ...Object.entries(encodings).map(([channel, column]) => ['otherAxis', column, channel] as const),
    ...columns.map((name) => ['columnNotHere', 'nodes', name] as const),
    ...(analysisId === undefined ? [] : [['neverRan', analysisId] as const]),
  ];
}

/** What a session shows, and who set it: two steps that put the same column on an axis are two steps. What it lost was made all the same. */
function marksOf(session: Session): ReadonlyMap<string, string> {
  const at = live(session);
  const marks = new Map(shownBy(session));
  for (const [viewId, axes] of at.activeEncodingCommits) for (const [channel, commitId] of Object.entries(axes)) marks.set(encodingKey(viewId, channel), commitId);
  for (const [edgeId, commitId] of at.activeLinkCommits) marks.set(linkKey(edgeId), commitId);
  for (const { name, commitId } of tablesGoneAt(at).values()) marks.set(tableKey(name), commitId);
  for (const table of TABLES) for (const { name, commitId } of columnsGoneAt(at, table).values()) marks.set(columnKey(table, name), commitId);
  return marks;
}

/** What each step of the log touched, seen in an open session before it and after it. The last run of a calculation is in no one place there, so that key is added. */
function touchedIn({ session, again }: RandomSession): ReadonlyMap<string, ReadonlySet<string>> {
  const marks = new Map<string | null, ReadonlyMap<string, string>>([[null, marksOf(again())]]);
  const touched = new Map<string, ReadonlySet<string>>();
  for (const { id, parent, viewId } of session.log.records) {
    session.seek(id, 'user');
    const [before, after] = [marks.get(parent)!, marksOf(session)];
    marks.set(id, after);
    touched.set(id, new Set([...(viewId.startsWith('analysis:') ? [viewId] : []), ...[...before.keys(), ...after.keys()].filter((key) => before.get(key) !== after.get(key))]));
  }
  return touched;
}

/** What foottrace is told of a step for a sentence: the rows came with the call, nothing is missing, or a key may be. */
const markFor = (claim: Claim | undefined): readonly string[] => (claim === 'handedIn' ? ['args'] : claim === 'chartNotHere' || claim === 'nameKept' ? [] : ['silent']);

/** Every sentence of every step is so, none is missing, and foottrace has the marks that they ask for. */
export async function saysWhatIsSo(one: RandomSession, recordOf: RecordOf = sessionRecord): Promise<Found> {
  const wrong: string[] = [];
  let looked = 0;
  const commits = new Map(one.session.log.records.map((commit) => [commit.id, commit]));
  const touched = touchedIn(one);
  for (const step of stepsOf(one, recordOf)) {
    const { commit, made, at, id } = step;
    if (commit.parent !== null) one.session.seek(commit.parent, 'user');
    const before = made.record.commitLog.slice(0, at).map(({ runtimeStageId }) => commits.get(made.commitOf.get(runtimeStageId)!)!);
    const place: Place = { one, step, before, touched, at: live(commit.parent === null ? one.again() : one.session) };
    const claimed: (readonly [claim: Claim | undefined, ...names: readonly string[]])[] = [];
    for (const sentence of made.unknown.get(id) ?? []) {
      looked += 1;
      const [claim, [words, isSo]] = CLAIM_LIST.find(([, [words]]) => words.test(sentence)) ?? [undefined, [/^/, () => false]];
      const names = words.exec(sentence)!.slice(1);
      claimed.push([claim, ...names]);
      if (!(await isSo(place, ...names))) wrong.push(`${commit.id}: ${claim === undefined ? 'nobody here can ask' : 'it is not so'}: ${sentence}`);
    }
    for (const [claim, ...names] of askedOf(place)) {
      const isSaid = claimed.some(([its, ...of]) => its === claim && names.every((name, nth) => of[nth] === name));
      // what is said of code names the columns made there, and which those are is asked of the sentence itself
      if (!isSaid && (claim.startsWith('code') || (await (CLAIMS[claim][1] as IsSo)(place, ...names)))) wrong.push(`${commit.id}: no sentence says ${claim} of ${names.join(', ')}`);
    }
    const [marks, askedFor] = [[...(made.record.commitLog[at]!.untrackedSources ?? [])].sort(), [...new Set(claimed.flatMap(([claim]) => markFor(claim)))].sort()];
    if (!sameData(marks, askedFor)) wrong.push(`${commit.id}: marked ${marks.join(', ')}, and its sentences ask for ${askedFor.join(', ')}`);
  }
  return { looked, wrong };
}
