/**
 * IS EVERY SENTENCE OF A RECORD SO, AND IS NONE MISSING? Each one is read back into what it claims, and the log is asked, or an open
 * session that stands where the step was made. The other way round, what has to be said of a step is said: of code, of rows that the
 * page handed in, of a step that no session counts, and of words that state what does not stand there. The sentences are spelled here
 * once more, so that nobody changes one without asking again whether it is so.
 */
import type { LinkDecl } from '../links/index.js';
import type { CommitRecord } from '../log/index.js';
import { sameData } from '../prose/status.js';
import { RESERVED_PROBE_FIELDS } from '../session/namespaces.js';
import { derivedAt, tablesGoneAt } from '../session/runtime/read/derived.js';
import { selectionKey } from '../branches/keys.js';
import { actOf, isOlderCode, picksIn, usedBy, type Found, type RecordOf } from './checks.coverage.helpers.js';
import { columnKey, sessionRecord, tableKey } from './index.js';
import { columnsCarried, columnsNamed, lanesOf } from './named.coverage.helpers.js';
import { hasNone, isLeftOpen, isNamed, isNoTable, isUnreadable, madeAt, mayBeAnother } from './open.coverage.helpers.js';
import { basisOf, citedBy, countsOf, editsWordsThere, hasStep, isEdit, isUntouchedSince, madeBySteps, pickedAt, placesOf, stillStandingOf, wordsOf, type Place } from './place.coverage.helpers.js';
import type { RandomSession } from './sessions.coverage.helpers.js';
import { axesOf, isHere } from './shown.coverage.helpers.js';

type IsSo = (place: Place, ...names: readonly string[]) => boolean | Promise<boolean>;

/** Is a pick on that chart in force, and on that column? */
const isPicked = ({ at }: Place, viewId: string, column: string): boolean => {
  const { field, fields = [field] } = (at.activeFilters.get(viewId) ?? {}) as { readonly field?: string; readonly fields?: readonly (string | undefined)[] };
  return fields.includes(column);
};
/** The code ran over that table, and these are the columns that steps had made there, of those that its rows had. Rows that are not the table's have none of them. */
const isCodeOver = (place: Place, table: string, listed?: string): boolean => {
  const { step: { commit }, at } = place;
  const { def, table: read, rows } = actOf(commit) as ReturnType<typeof actOf> & { readonly rows?: 'given' | { readonly columns: readonly string[] } };
  const made = rows === 'given' ? [] : madeBySteps(place, table).filter((name) => rows === undefined || rows.columns.includes(name));
  return def === undefined && read === table && (tablesGoneAt(at).has(table) || sameData([...made].sort(), (listed?.split(', ').map((name) => JSON.parse(name) as string) ?? []).sort()));
};
/** Its commit does not say whether it made columns, because a test stays a step where none of them could land, and a pick is there that would have counted if not. */
const mayBePicked = ({ step }: Place): boolean => step.commit.field === 'pValue' && sameData(actOf(step.commit).lands, []) && actOf(step.commit).landsOn === undefined && picksIn(usedBy(step)).length > 0;
const CODE = 'This step ran the page\'s own code over table "(.+?)"\\. Its commit does not say which columns the code read, ';
const MADE_THERE = '\\.(?: Steps before it made these columns there: (.+)\\.)?$';
/** The chart that a step is about, or the two of a link. */
const chartsOf = ({ viewId, value }: CommitRecord): readonly string[] => (viewId.startsWith('link:') ? [(value as LinkDecl).source, (value as LinkDecl).target] : [viewId.slice(viewId.indexOf(':') + 1)]);
/** The columns on an axis of the chart that words are about: its own, and one that a link brings it. */
const onAxis = async ({ step: { commit }, at }: Place, channel: string): Promise<{ readonly own: string | undefined; readonly brought: string | undefined }> => {
  const { own, brought } = await axesOf(at, commit.viewId.slice('prose:'.length));
  return { own: own[channel], brought: brought.get(channel)?.column };
};

const CLAIMS = {
  handedIn: [/^The page handed in the rows of this calculation\. No log carries rows, so nobody can say here where they came from\.$/, ({ one, step }) => one.handed.has(step.commit.id)],
  code: [new RegExp(`^${CODE}or whether it read another table${MADE_THERE}`), isCodeOver],
  codeUnderPicks: [
    new RegExp(`^${CODE}whether it read another table, or whether a pick narrowed its rows${MADE_THERE}`),
    (place, table, made) => isCodeOver(place, table!, made) && mayBePicked(place),
  ],
  olderCode: [/^This step ran the page's own code, and a version before 11\.8\.0 recorded it\. Its commit does not say what the code read, which columns it made, or whether a pick narrowed its rows\.$/, ({ step }) => isOlderCode(step.commit)],
  unreadable: [
    /^With this definition, this version cannot read the record that this calculation ran\. So nobody can say here which columns it read or made, or whether a pick narrowed its rows\.$/,
    (place) => isUnreadable(place, place.step.commit),
  ],
  tableMayBeMade: [/^The definition has no table "(.+)"\. A step before this one may have made it: one of them does not say what it made\.$/, (place, table) => isNoTable(place, table!) && isLeftOpen(place)],
  tableMadeAgain: [
    /^After the step that made table "(.+)", another one may have made it again: that one does not say what it made\.$/,
    (place, table) => mayBeAnother(place, tableKey(table!)),
  ],
  tableNotHere: [/^The definition has no table "(.+)", and no step of this path made one\.$/, (place, table) => isNoTable(place, table!) && !isLeftOpen(place)],
  columnNotHere: [
    /^As far as this definition and the steps before it say, table "(.+)" has no column "(.+)" at this step\.$/,
    (place, table, column) => hasNone(place, table!, column!),
  ],
  columnMayBeMade: [/^The definition does not name column "(.+)" of table "(.+)"\. A step before this one may have made it: one of them does not say which columns it made\.$/, (place, column, table) => !isNamed(place, table!, column!) && madeAt(place, columnKey(table!, column!)) < 0 && isLeftOpen(place, table!)],
  columnMadeAgain: [
    /^After the step that made column "(.+)" of table "(.+)", another one may have made it again: that one does not say which columns it made\.$/,
    (place, column, table) => mayBeAnother(place, columnKey(table!, column!), table!),
  ],
  pickMayReach: [
    /^The pick on "(.+)" is on column "(.+)"\. Neither the definition nor the steps say whether table "(.+)" has a column of that name, so nobody can say here whether the pick narrowed its rows\.$/,
    (place, viewId, column, table) => isPicked(place, viewId!, column!) && !isNamed(place, table!, column!) && !derivedAt(place.at, table!).has(column!),
  ],
  pickOnNothing: [
    /^The pick on "(.+)" is on column "(.+)"\. As far as this definition and the steps before it say, table "(.+)" has no such column at this step, so nobody can say here whether the pick narrowed its rows\.$/,
    async (place, viewId, column, table) => isPicked(place, viewId!, column!) && (await hasNone(place, table!, column!)),
  ],
  chartNotHere: [/^The definition has no chart "(.+)", and this step is about it\.$/, ({ step, one }, viewId) => !isHere(one, viewId!) && chartsOf(step.commit).includes(viewId!)],
  pickNotHere: [/^The definition has no chart "(.+)", so a session does not count this step\.$/, ({ step, one, touched }, viewId) => !isHere(one, viewId!) && step.commit.viewId === viewId && touched.get(step.commit.id)!.size === 0],
  nameKept: [/^A session keeps the name "(.+)" for itself, so it does not count this step\.$/, ({ step, touched }, name) => step.commit.field === name && RESERVED_PROBE_FIELDS.has(name!) && touched.get(step.commit.id)!.size === 0],
  notOnPath: [/^It names commit "(.+)", which is no earlier step of this path\.$/, (place, id) => !hasStep(place, id!)],
  leavesNothing: [/^It names commit "(.+)"\. That step changed nothing that this record holds, so the way back does not lead to it\.$/, (place, id) => hasStep(place, id!) && place.touched.get(id!)!.size === 0],
  overwritten: [/^It names commit "(.+)"\. Later steps have set or cleared all that this record holds of it, so the way back does not lead to it\.$/, (place, id) => hasStep(place, id!) && place.touched.get(id!)!.size > 0 && stillStandingOf(place, id!).length === 0],
  pickThen: [
    /^It states a number of rows at commit "(.+)"\. Later steps have set or cleared the pick on "(.+)" that was in force there, so the way back does not lead to it\.$/,
    (place, id, viewId) => hasStep(place, id!) && pickedAt(place, id!).includes(viewId!) && !isUntouchedSince(place, id!, selectionKey(viewId!)),
  ],
  rowsThen: [
    /^It states a number of rows of table "(.+)" at commit "(.+)"\. A later step made the rows of that table, so the way back does not lead to what was there\.$/,
    (place, table, id) => hasStep(place, id!) && !isUntouchedSince(place, id!, tableKey(table!)),
  ],
  savedSelection: [/^It names the saved selection "(.+)"\. Saved selections are kept beside the log\.$/, ({ step }, id) => (wordsOf(step.commit).refs ?? []).some(({ saved }) => saved === id)],
  bookmarkOpen: [
    /^It names the bookmark "(.+)", and its commit does not say at which step the bookmark stood\.$/,
    ({ step }, id) => (wordsOf(step.commit).refs ?? []).some(({ bookmark }) => bookmark === id) && step.commit.bookmarkTargets?.[id!] === undefined,
  ],
  otherPick: [/^It was written against a pick on "(.+)" that is not the one in force at this step\.$/, ({ step, at }, viewId) => !sameData(basisOf(step.commit).filters![viewId!], { ...at.activeFilters.get(viewId!) })],
  otherAxis: [
    /^It was written against "(.+)" on "(.+)", and that is not the column there at this step\.$/,
    async (place, column, channel) => {
      const { own, brought } = await onAxis(place, channel!);
      return own !== column && brought !== column;
    },
  ],
  axisBrought: [
    /^It was written against "(.+)" on "(.+)", the chart's own column there\. A link brings it "(.+)" from another chart, and no step says whether the chart took that one\.$/,
    async (place, column, channel, other) => {
      const { own, brought } = await onAxis(place, channel!);
      return own === column && brought !== undefined && brought !== column && (other === undefined || other === brought);
    },
  ],
  otherWords: [/^It is a person's edit of other words, and nothing shows that those stand there at this step\.$/, (place) => isEdit(place.step.commit) && !editsWordsThere(place)],
  neverRan: [/^It was written against the calculation "(.+)", which no step of this path had run\.$/, ({ before }, id) => !before.some(({ viewId }) => viewId === `analysis:${id}`)],
} as const satisfies Readonly<Record<string, readonly [sentence: RegExp, isSo: IsSo]>>;
type Claim = keyof typeof CLAIMS;
const CLAIM_LIST = Object.entries(CLAIMS) as unknown as readonly (readonly [claim: Claim, [sentence: RegExp, isSo: IsSo]])[];

/** A sentence that has to be there where it is so, with the names that it begins with. */
type Asked = readonly [claim: Claim, ...names: readonly string[]];
const ofStep = (id: string): readonly Asked[] => [['notOnPath', id], ['leavesNothing', id], ['overwritten', id]];
const ofTable = (table: string): readonly Asked[] => [['tableNotHere', table], ['tableMayBeMade', table], ['tableMadeAgain', table]];
const ofColumn = ([table, column]: readonly [table: string, column: string]): readonly Asked[] => [...ofTable(table), ['columnNotHere', table, column], ['columnMayBeMade', column, table], ['columnMadeAgain', column, table]];

/** What has to be said of a step, wherever it is so. */
function askedOf(place: Place): readonly Asked[] {
  const { one, step: { commit } } = place;
  const { field, value } = commit;
  const [lane, about] = lanesOf(commit);
  if (one.uncounted.has(commit.id)) return [isHere(one, about) ? ['nameKept', field] : ['pickNotHere', about]];
  if (lane === 'analysis') {
    const { table, def, rows } = actOf(commit);
    const ofCode = isOlderCode(commit) ? (['olderCode'] as const) : ([mayBePicked(place) ? 'codeUnderPicks' : 'code', table] as const);
    return [...(rows === 'given' ? [['handedIn'] as const] : []), ...(def === undefined ? [ofCode] : []), ...(isUnreadable(place, commit) ? [['unreadable'] as const] : [])];
  }
  if (lane === 'annotation') return one.session.log.records.some(({ id }) => id === field) ? ofStep(field) : [];
  const missing = ['encoding', 'link', 'prose'].includes(lane) && !(lane === 'link' && value === null) ? chartsOf(commit).filter((chart) => !isHere(one, chart)).map((chart): Asked => ['chartNotHere', chart]) : [];
  // the door of a link asks for no column, so of one that nobody has nothing is said
  const ofColumns = lane === 'link' && value !== null ? columnsCarried(place).flatMap(ofColumn).filter(([claim]) => !claim.endsWith('NotHere') && claim !== 'tableMayBeMade') : columnsNamed(place).flatMap(ofColumn);
  if (lane !== 'prose' || value === null) return [...missing, ...ofColumns];
  const { filters = {}, encodings = {}, analysisId } = basisOf(commit);
  return [
    ...missing,
    ...ofColumns,
    ...citedBy(commit).flatMap(ofStep),
    ...countsOf(commit).flatMap(({ id, table }) => [
      ...(hasStep(place, id) ? pickedAt(place, id) : []).filter((chart) => !place.touched.get(id)!.has(selectionKey(chart))).map((chart) => ['pickThen', id, chart] as const), // of its own pick the step itself says it
      ['rowsThen', table, id] as const,
      ...(hasStep(place, id) && isUntouchedSince(place, id, tableKey(table)) ? ofTable(table) : []),
    ]),
    ...(wordsOf(commit).refs ?? []).flatMap(({ saved, bookmark }) => [...(saved === undefined ? [] : [['savedSelection', saved] as const]), ...(bookmark === undefined ? [] : [['bookmarkOpen', bookmark] as const])]),
    ...Object.keys(filters).map((chart) => ['otherPick', chart] as const),
    ...(isHere(one, about) ? Object.entries(encodings) : []).flatMap(([channel, column]) => [['otherAxis', column, channel] as const, ['axisBrought', column, channel] as const]),
    ...(analysisId === undefined ? [] : [['neverRan', analysisId] as const]),
    ...(isEdit(commit) ? [['otherWords'] as const] : []),
  ];
}

/** Does it name a column of the chart that it is about: on an axis, in what a link carries, or in what words were written against? */
function namesColumns(commit: CommitRecord): boolean {
  if (commit.value === null) return false;
  if (commit.viewId.startsWith('link:')) return ((commit.value as LinkDecl).mapping ?? []).length > 0;
  return !commit.viewId.startsWith('prose:') || Object.keys(basisOf(commit).encodings ?? {}).length > 0 || (basisOf(commit).columns ?? []).length > 0;
}
/** What foottrace is told of a step for a sentence: the rows came with the call, nothing is missing, or a key may be. Of a chart that is not here, the columns that a step names are missing. */
function markFor(claim: Claim | undefined, commit: CommitRecord): readonly string[] {
  if (claim === 'handedIn') return ['args'];
  return claim === 'pickNotHere' || claim === 'nameKept' || (claim === 'chartNotHere' && !namesColumns(commit)) ? [] : ['silent'];
}

/** Every sentence of every step is so, none is missing, and foottrace has the marks that they ask for. */
export async function saysWhatIsSo(one: RandomSession, recordOf: RecordOf = sessionRecord): Promise<Found> {
  const wrong: string[] = [];
  let looked = 0;
  for (const place of placesOf(one, recordOf)) {
    const { commit, made, at, id } = place.step;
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
    const [marks, askedFor] = [[...(made.record.commitLog[at]!.untrackedSources ?? [])].sort(), [...new Set(claimed.flatMap(([claim]) => markFor(claim, commit)))].sort()];
    if (!sameData(marks, askedFor)) wrong.push(`${commit.id}: marked ${marks.join(', ')}, and its sentences ask for ${askedFor.join(', ')}`);
  }
  return { looked, wrong };
}
