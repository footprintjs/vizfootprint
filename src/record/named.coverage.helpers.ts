/**
 * DID A STEP USE WHAT IT NAMES, AND NOTHING ELSE? For every step that is no calculation: a pick is on columns, an axis shows one, a
 * link and an assistant's chart name some, words and notes name steps, and words say what they were written against. What of that a
 * step before had made, set or picked is asked of an open session that stands where the step was made.
 */
import { analysisKey, encodingKey, linkKey, proseKey, selectionKey } from '../branches/keys.js';
import { splitLayerAddress } from '../def/layerAddress.js';
import type { LinkDecl } from '../links/index.js';
import type { CommitRecord } from '../log/index.js';
import { sameData } from '../prose/status.js';
import { usedBy, type Found, type RecordOf } from './checks.coverage.helpers.js';
import { columnKey, sessionRecord, tableKey } from './index.js';
import { basisOf, citedBy, countsOf, countsUnderThose, editsWordsThere, hasStep, isEdit, isUntouchedSince, madeBySteps, pickedAt, placesOf, stillStandingOf, type Place } from './place.coverage.helpers.js';
import type { RandomSession } from './sessions.coverage.helpers.js';
import { axesOf, isHere } from './shown.coverage.helpers.js';

/** One thing that a step names, by every key that would lead back to it. A step that words cite may have left several. */
type Named = readonly string[];

const TABLE_OF: Readonly<Record<string, string>> = { edges: 'edges', nodes: 'nodes', made: 'made', cut: 'cutA' };
const tableOf = (viewId: string): string => TABLE_OF[splitLayerAddress(viewId).layerId ?? 'nodes']!;

/** A column by its table. */
type OnTable = readonly [table: string, column: string];

/** The lane of a commit and what it is about: `prose` and `map`. A pick has no lane: its address is its chart. */
export const lanesOf = ({ viewId }: CommitRecord): readonly [lane: string, about: string] => (viewId.includes(':') ? [viewId.slice(0, viewId.indexOf(':')), viewId.slice(viewId.indexOf(':') + 1)] : ['', viewId]);

/** The columns that a pick, an axis, an assistant's chart or words name. A session asks whether each is there, so none is on a chart that is not. */
export function columnsNamed({ one, step: { commit } }: Place): readonly OnTable[] {
  const { id, field, fields = [field], value } = commit;
  const [lane, about] = lanesOf(commit);
  if (value === null || one.uncounted.has(id)) return [];
  if (lane === 'chart') return typeof value === 'string' ? [...value.matchAll(/"field":"(.+?)"/g)].map(([, name]) => ['nodes', name!]) : [];
  if (!isHere(one, about)) return [];
  const names = lane === '' ? fields : lane === 'encoding' ? (field === '*' ? Object.values(value as Readonly<Record<string, string>>) : [value as string]) : lane === 'prose' ? basisOf(commit).columns ?? [] : [];
  return names.map((name) => [tableOf(about), name]);
}

/** …and those that a link carries a pick between. Its door does not ask. */
export function columnsCarried({ one, step: { commit: { value } } }: Place): readonly OnTable[] {
  const { source, target, mapping = [] } = value as LinkDecl;
  return mapping.flatMap(({ from, to }) => ([[source, from], [target, to]] as const).filter(([viewId]) => isHere(one, viewId)).map(([viewId, name]) => [tableOf(viewId), name] as const));
}

/** The table, where a step made its rows, and the column where a step made it. */
function onTable(place: Place, [table, name]: OnTable): readonly Named[] {
  const isTableMade = place.before.some(({ id }) => place.touched.get(id)!.has(tableKey(table)));
  return [...(isTableMade ? [[tableKey(table)]] : []), ...(madeBySteps(place, table).includes(name) ? [[columnKey(table, name)]] : [])];
}
const cited = (place: Place, id: string): readonly Named[] => (hasStep(place, id) && stillStandingOf(place, id).length > 0 ? [stillStandingOf(place, id)] : []);
/** The picks that a number of rows was counted under at a step, and the table where a step had made it, as long as they are the same. */
const counted = (place: Place, id: string, table: string): readonly Named[] =>
  !hasStep(place, id) ? [] : [...pickedAt(place, id).map(selectionKey), ...(place.after.get(id)!.has(tableKey(table)) ? [tableKey(table)] : [])].filter((key) => isUntouchedSince(place, id, key)).map((key) => [key]);

/** An axis of a chart, where that column is on it: its own, or the link that brings it and the axis there. */
async function onAxis({ at }: Place, viewId: string, channel: string, column: string): Promise<readonly Named[]> {
  const { own, brought } = await axesOf(at, viewId);
  const its = brought.get(channel);
  if (its?.column === column) return [[linkKey(its.edge)], [encodingKey(its.from, its.fromChannel)]];
  return own[channel] === column ? [[encodingKey(viewId, channel)]] : [];
}

async function namedBy(place: Place): Promise<readonly Named[]> {
  const { one, step: { commit }, at, before } = place;
  const [lane, about] = lanesOf(commit);
  if (commit.value === null) return [];
  if (lane === 'annotation') return cited(place, commit.field);
  const columns = (lane === 'link' ? columnsCarried(place) : columnsNamed(place)).flatMap((column) => onTable(place, column));
  if (lane !== 'prose') return columns;
  const { filters = {}, encodings = {}, analysisId } = basisOf(commit);
  const axes = await Promise.all(Object.entries(encodings).map(([channel, column]) => onAxis(place, about, channel, column)));
  return [
    ...citedBy(commit).flatMap((id) => cited(place, id)),
    ...countsOf(commit).flatMap(({ id, table }) => counted(place, id, table)),
    ...Object.entries(filters).filter(([chart, stated]) => at.activeFilters.has(chart) && sameData(stated, { ...at.activeFilters.get(chart) })).map(([chart]) => [selectionKey(chart)]),
    // the axes of a chart that the definition lacks cannot be looked up
    ...(isHere(one, about) ? axes.flat() : []),
    ...columns,
    ...(analysisId !== undefined && before.some((one) => one.viewId === `analysis:${analysisId}`) ? [[analysisKey(analysisId)]] : []),
    ...(isEdit(commit) && editsWordsThere(place) ? [[proseKey(about, commit.field.replace(':proposal', ''))]] : []),
  ];
}

/** A step used every thing that it names and that is there, and nothing that it does not name. */
export async function usesWhatItNames(one: RandomSession, recordOf: RecordOf = sessionRecord): Promise<Found> {
  const wrong: string[] = [];
  let looked = 0;
  for (const place of placesOf(one, recordOf)) {
    const { commit, made, id } = place.step;
    if (commit.viewId.startsWith('analysis:')) continue;
    // the picks of other charts that a walk was made under are asked of the engines
    const used = usedBy(place.step).filter((key) => commit.kind !== 'neighbourhood' || !/^(selection|column):/.test(key));
    const named = await namedBy(place);
    looked += named.length;
    // this check goes by the picks that the session shows at a step. The library's own reader of such numbers has to agree with it, but for the picks that no session counts: it reads the log without asking about those
    if (one.uncounted.size === 0 && commit.viewId.startsWith('prose:') && commit.value !== null) for (const { id: cited, table } of countsOf(commit)) if (!countsUnderThose(place, cited, table)) wrong.push(`${commit.id}: the library counts the rows at ${cited} under a pick that this check does not know`);
    // the columns that older code made are in no commit, and then a sentence says so
    const isOpen = (keys: Named): boolean => (made.unknown.get(id) ?? []).some((sentence) => sentence.startsWith('The definition does not name column') && keys.some((key) => sentence.includes(`"${key.split(':').at(-1)}"`)));
    for (const keys of named) if (!keys.some((key) => used.includes(key)) && !isOpen(keys)) wrong.push(`${commit.id}: it names ${keys.join(' or ')}, and the record does not say so`);
    for (const key of used) if (!named.some((keys) => keys.includes(key))) wrong.push(`${commit.id}: the record says that it used ${key}, and it names nothing of the kind`);
  }
  return { looked, wrong };
}
