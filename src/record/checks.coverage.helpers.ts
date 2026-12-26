/**
 * THE CHECKS THAT HOLD A RECORD AGAINST A RANDOM SESSION (`./sessionRecord.property.test.ts`). Each one answers what it found
 * wrong, in words, and how much it looked at, so that a check that looked at nothing is noticed too.
 *
 * `recordOf` is the function under test. A test hands in a wrong one to see that the check finds it.
 */
import { keysReadFromMap, sliceForKey, sliceToJSON } from 'foottrace';
import type { Cause } from '../cause/index.js';
import type { BuiltinAnalysisDecl } from '../def/index.js';
import { serializeLog, type CommitRecord } from '../log/index.js';
import type { LiveSession } from '../session/runtime/state.js';
import { columnKey, sessionRecord, type SessionRecord } from './index.js';
import type { Heard, RandomSession, Session } from './sessions.coverage.helpers.js';
import { TABLES, differing, foldedOver, heldIn, lostBy, madeHeard, picksHeard, pickText, showsNoColumns, shownBy, stateAfter, stepsOf, textOf, type StepOfSession } from './shown.coverage.helpers.js';

export interface Found {
  readonly looked: number;
  readonly wrong: readonly string[];
}
export type RecordOf = typeof sessionRecord;
/** What the commit of a calculation carries. */
type Act = { readonly table: string; readonly landsOn?: string; readonly lands?: unknown; readonly def?: BuiltinAnalysisDecl; readonly rows?: unknown };

export const actOf = ({ value }: CommitRecord): Act => value as Act;
const isCalculation = ({ viewId }: CommitRecord): boolean => viewId.startsWith('analysis:');
/** The page's own code, in a commit that does not say which columns it made: a version before 11.8.0 wrote it. */
export const isOlderCode = (commit: CommitRecord): boolean => isCalculation(commit) && actOf(commit).def === undefined && actOf(commit).lands === undefined;
export const picksIn = (keys: readonly string[]): readonly string[] => keys.filter((key) => key.startsWith('selection:'));
export const usedBy = ({ made, id }: StepOfSession): readonly string[] => made.reads.get(id)!;
/** Does a sentence of this step name that? Then the record says itself that nobody can tell. */
const isOpen = ({ made, id }: StepOfSession, name: string): boolean => (made.unknown.get(id) ?? []).some((sentence) => sentence.includes(`"${name}"`));
/** …of a pick: a sentence names its chart, or says of every pick that nobody can tell whether it narrowed the rows. */
const isPickOpen = ({ made, id }: StepOfSession, key: string): boolean => (made.unknown.get(id) ?? []).some((sentence) => sentence.includes(`"${chartOf(key)}"`) || sentence.includes('whether a pick narrowed its rows'));
const chartOf = (key: string): string => key.slice('selection:'.length);

/**
 * After every step of every path it holds what the log folds to over the start values, and what the session shows when it stands
 * there. Where older code ran, its commit does not name the columns it made, so on that table the record may stand behind.
 */
export function holdsWhatIsShown(one: RandomSession, recordOf: RecordOf = sessionRecord): Found {
  const { session } = one;
  const wrong: string[] = [];
  const steps = stepsOf(one, recordOf);
  const commits = new Map(session.log.records.map((commit) => [commit.id, commit]));
  for (const { commit, made, at } of steps) {
    const state = stateAfter(made, at);
    const old = Object.fromEntries(Object.entries(state).filter(([key, entry]) => entry !== undefined && !/^(column|table):/.test(key)));
    if (textOf(old) !== textOf(foldedOver(made, one, commit.id))) wrong.push(`${commit.id}: not what the log folds to`);
    session.seek(commit.id, 'user');
    const [held, shown, lost] = [heldIn(state), shownBy(session), lostBy(session)];
    // what a session lost when it was opened stands in the record, and on a table that is not here nothing else is either
    const isLost = (key: string): boolean => lost.has(key) || (key.startsWith('column:') && lost.has(`table:${key.split(':')[1]}`));
    const path = made.record.commitLog.slice(0, at + 1).map(({ runtimeStageId }) => commits.get(made.commitOf.get(runtimeStageId)!)!);
    const isUntold = (key: string): boolean => path.slice(Math.max(0, path.findIndex(({ id }) => id === held.get(key)))).some((one) => isOlderCode(one) && key.startsWith(`column:${actOf(one).landsOn ?? actOf(one).table}:`));
    for (const key of differing(held, shown)) if ((shown.has(key) || !isLost(key)) && !isUntold(key)) wrong.push(`${commit.id}: ${key} is ${held.get(key)}, and the session shows ${shown.get(key)}`);
  }
  return { looked: steps.length, wrong };
}

/** A calculation or a walk used the picks that the engines were asked with, no more and no fewer, and each table and column of those questions as the step made it that the engine names. */
export function usesWhatWasAsked({ def, session, heard }: RandomSession, recordOf: RecordOf = sessionRecord): Found {
  const wrong: string[] = [];
  let looked = 0;
  for (const step of stepsOf({ def, session }, recordOf)) {
    const { commit, made, at } = step;
    const asked = heard.get(commit.id);
    if (asked === undefined) continue;
    const before = stateAfter(made, at - 1);
    const inForce = picksIn(usedBy(step)).filter((key) => before[key] !== undefined);
    if (inForce.length < picksIn(usedBy(step)).length) wrong.push(`${commit.id}: the record names a pick that is not in force`);
    const named = new Map(inForce.map((key) => [key, pickText((before[key] as { clause: Parameters<typeof pickText>[0] }).clause)]));
    // the page's own code may read a table beside its own, and its commit does not say so: a sentence does
    const own = isCalculation(commit) && actOf(commit).def === undefined ? actOf(commit).table : undefined;
    const picks = picksHeard(asked, own);
    looked += picks.size;
    for (const pick of picks) if (![...named.values()].includes(pick)) wrong.push(`${commit.id}: an engine was asked with ${pick}, and the record does not name it`);
    const isOnLost = wasLost(session, commit, asked.map(({ table }) => table.split('@')[0]!));
    for (const [key, pick] of named) if (!picks.has(pick) && !readNoRows(asked) && !isPickOpen(step, key) && !isOnLost(before[key])) wrong.push(`${commit.id}: the record names ${key}, and no engine was asked with it`);
    for (const [key, maker] of madeHeard(asked)) {
      if (own !== undefined && key.startsWith('column:') && !key.startsWith(`column:${own}:`)) continue;
      const isSaid = usedBy(step).includes(key) && (before[key] as { readonly commitId?: string } | undefined)?.commitId === maker;
      if (!isSaid && !isOpen(step, key.split(':').at(-1)!)) wrong.push(`${commit.id}: an engine was asked for ${key} as ${maker} made it, and the record does not say so`);
    }
  }
  return { looked, wrong };
}

/** A table without rows shows a session no columns, and then it leaves every pick on that table out. No commit says so. */
const readNoRows = (asked: Heard | undefined): boolean => asked?.some(({ noRows }) => noRows) ?? false;

const fieldsOf = (entry: unknown): readonly string[] => {
  const { field, fields = [field!] } = (entry as { readonly clause: { readonly field?: string; readonly fields?: readonly string[] } }).clause;
  return fields;
};

/** Is a pick on a column that a session had lost where a step was made? It was opened from a log, and could not make that column again. Then it leaves the pick out on that table, and no commit says so. */
function wasLost(session: Session, { parent }: CommitRecord, tables: readonly string[]): (pick: unknown) => boolean {
  if (parent === null) return () => false;
  session.seek(parent, 'user');
  const lost = lostBy(session);
  return (pick) => fieldsOf(pick).some((name) => tables.some((table) => lost.has(columnKey(table, name))));
}

/** `why` names the same picks for a calculation, as commits. */
export async function agreesWithWhy({ def, session }: RandomSession, recordOf: RecordOf = sessionRecord): Promise<Found> {
  const wrong: string[] = [];
  let looked = 0;
  const { whyByColumn, whyByAnalysisId } = session as unknown as LiveSession;
  for (const step of stepsOf({ def, session }, recordOf)) {
    const { commit, made, at } = step;
    if (!isCalculation(commit)) continue;
    const why = [...whyByColumn.values(), ...(whyByAnalysisId.get(commit.viewId.slice('analysis:'.length)) ?? [])].find(({ declaringCommitId }) => declaringCommitId === commit.id);
    if (why === undefined) continue;
    looked += 1;
    const before = stateAfter(made, at - 1);
    const named = new Map(picksIn(usedBy(step)).map((key) => [(before[key] as { readonly commitId: string }).commitId, key]));
    const { def: its, table } = actOf(commit);
    for (const pick of why.inputSelectionCommitIds) if (!named.has(pick) && its !== undefined) wrong.push(`${commit.id}: why names pick ${pick}, and the record does not`);
    const read = [table, ...Object.values(its ?? {}).filter((name) => TABLES.includes(name))];
    const isOnLost = wasLost(session, commit, read);
    const readsNoRows = named.size > 0 && (await Promise.all(read.map((name) => showsNoColumns(session, name)))).includes(true);
    for (const [pick, key] of named) if (!why.inputSelectionCommitIds.includes(pick) && !isPickOpen(step, key) && !readsNoRows && !isOnLost(before[key])) wrong.push(`${commit.id}: the record names pick ${pick}, and why does not`);
  }
  return { looked, wrong };
}

const bytesOf = ({ record, reads, unknown, commitOf }: SessionRecord): string => JSON.stringify([record, [...reads], [...unknown], [...commitOf]], (_, held: unknown) => (held instanceof Set ? [...held] : held));

/** The same bytes from the records, from the text a page saves, and from the session that opened that text. */
export async function isTheSameSaved({ def, session, again }: RandomSession): Promise<Found> {
  const log = session.log.records;
  if (log.length === 0) return { looked: 0, wrong: [] };
  const saved = serializeLog(log);
  const opened = again();
  const answer = await opened.replay(saved);
  if (!answer.ok) return { looked: 0, wrong: [`the saved session does not open: ${textOf(answer)}`] };
  const mine = bytesOf(sessionRecord({ def, log }));
  const wrong = [
    ...(bytesOf(sessionRecord({ def, log: saved })) === mine ? [] : ['another record from the saved text']),
    ...(bytesOf(sessionRecord({ def, log: opened.log.records })) === mine ? [] : ['another record after opening']),
  ];
  return { looked: log.length, wrong };
}

/**
 * The way back is enough: every step that it does not name is left out of the log, the calculation is made again there, and it
 * gives the same answer. Only for the library's own calculations over the rows of their tables, and only where nothing on the
 * way back is marked, because a mark says that a key may be missing.
 */
export async function isEnough({ def, session, again, uncounted }: RandomSession, recordOf: RecordOf = sessionRecord): Promise<Found> {
  const wrong: string[] = [];
  let looked = 0;
  const log = session.log.records;
  const commits = new Map(log.map((commit) => [commit.id, commit]));
  for (const { commit, made, at, id } of stepsOf({ def, session }, recordOf)) {
    if (!isCalculation(commit) || actOf(commit).def === undefined || actOf(commit).rows !== undefined || commit.parent === null) continue;
    const bundles = made.record.commitLog.slice(0, at + 1);
    const { nodes = {} } = sliceToJSON(sliceForKey(bundles, commit.viewId, keysReadFromMap(made.reads)));
    if (nodes[id] === undefined) wrong.push(`${commit.id}: its own way back does not begin with it`);
    if (Object.values(nodes).some(({ incompleteSources = [] }) => incompleteSources.length > 0)) continue;
    const before = bundles.slice(0, -1).map(({ runtimeStageId, trace = [] }) => ({ step: runtimeStageId, commitId: made.commitOf.get(runtimeStageId)!, picks: picksIn(trace.map(({ path }) => path)) }));
    // the steps that no session counts stay in: they change nothing, and a clear of several picks may name theirs
    const kept = withTheEndOfEachPick(before, new Set([...Object.keys(nodes), ...before.filter(({ commitId }) => uncounted.has(commitId)).map(({ step }) => step)]));
    if (kept.length === before.length) continue; // it names every step, so there is nothing to leave out
    looked += 1;
    const short = kept.map((commitId, place): CommitRecord => ({ ...commits.get(commitId)!, parent: kept[place - 1] ?? null }));
    const [whole, less] = [again(), again()];
    await whole.replay(log);
    whole.seek(commit.parent, 'user');
    const opened = short.length === 0 ? { ok: true } : await less.replay(short);
    if (!opened.ok) wrong.push(`${commit.id}: a log of ${kept.join(', ')} does not open: ${textOf(opened)}`);
    const [answer, answerOfLess] = [await answerTo(whole, commit), await answerTo(less, commit)];
    if (answer !== answerOfLess) wrong.push(`${commit.id}: ${answerOfLess} from ${kept.join(', ')} alone, and ${answer} in the session`);
  }
  return { looked, wrong };
}

/** The named steps, with the later steps on the same picks: a pick that is named was in force until then, and leaving its clear out would keep it in force. */
function withTheEndOfEachPick(steps: readonly { readonly step: string; readonly commitId: string; readonly picks: readonly string[] }[], named: ReadonlySet<string>): readonly string[] {
  let kept = steps.filter(({ step }) => named.has(step));
  for (let size = -1; size !== kept.length; ) {
    size = kept.length;
    const picks = new Set(kept.flatMap((one) => one.picks));
    kept = steps.filter(({ step, picks: its }) => named.has(step) || its.some((pick) => picks.has(pick)));
  }
  return kept.map(({ commitId }) => commitId);
}

const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'the same again' };

/** What this calculation answers where the session stands, a number to twelve digits: rows in another order can give a sum another last digit. */
async function answerTo(session: Session, commit: CommitRecord): Promise<string> {
  const { def, table } = actOf(commit);
  const digits = (value: unknown): string => JSON.stringify(value, (key, held: unknown) => (key === 'elapsedMs' || key === 'execution' ? undefined : typeof held === 'number' ? held.toPrecision(12) : held));
  const { result } = await session.declareAnalysis(def!.id ?? 'again', { def: def!, table, cause }).catch((error: unknown) => ({ result: { ok: false as const, problem: String(error) } }));
  if (!result.ok) return 'no answer';
  const { output } = result;
  // a table is read under the picks in force, and those are not the question here
  await session.dispatch({ verb: 'select', viewId: 'selections:clear', clear: 'all', cause });
  if (output.as !== 'columns' && !(output.as === 'table' && def!.builtin === 'aggregate')) return digits(output);
  const read = await session.viewQuery(output.as === 'columns' ? { table: output.table, limit: 100, columns: Object.keys(output.columns) } : { table: output.name, limit: 100 });
  return read.ok ? digits(output.as === 'columns' ? read.rows : read.rows.map(digits).sort()) : read.rejected;
}
