/**
 * DID A STEP USE WHAT IT NAMES, AND NOTHING ELSE? For every step that is no calculation: a pick is on columns, an axis shows one, a
 * link and an assistant's chart name some, words and notes name steps, and words say what they were written against. What of that a
 * step before had made, set or picked is asked of an open session that stands where the step was made.
 */
import { analysisKey, encodingKey, proseKey, selectionKey } from '../branches/keys.js';
import { splitLayerAddress } from '../def/layerAddress.js';
import { sameData } from '../prose/status.js';
import { usedBy, type Found, type RecordOf } from './checks.coverage.helpers.js';
import { columnKey, sessionRecord, tableKey } from './index.js';
import { basisOf, citedBy, hasStep, madeBySteps, placesOf, stillStandingOf, type Place } from './place.coverage.helpers.js';
import type { RandomSession } from './sessions.coverage.helpers.js';

/** One thing that a step names, by every key that would lead back to it. A step that words cite may have left several. */
type Named = readonly string[];

const TABLE_OF: Readonly<Record<string, string>> = { edges: 'edges', nodes: 'nodes', made: 'made', cut: 'cutA' };
const tableOf = (viewId: string): string => TABLE_OF[splitLayerAddress(viewId).layerId ?? 'nodes']!;

/** The columns among these that steps made there, and the table where a step made its rows. */
function onTable(place: Place, table: string, names: readonly unknown[]): readonly Named[] {
  const made = madeBySteps(place, table);
  return names.filter((name) => made.includes(name as string)).map((name) => [columnKey(table, name as string)]);
}
const madeTable = ({ before, touched }: Place, table: string): readonly Named[] => (before.some(({ id }) => touched.get(id)!.has(tableKey(table))) ? [[tableKey(table)]] : []);
const cited = (place: Place, id: string): readonly Named[] => (hasStep(place, id) && stillStandingOf(place, id).length > 0 ? [stillStandingOf(place, id)] : []);

function namedBy(place: Place): readonly Named[] {
  const { one, step: { commit }, at, before } = place;
  const { viewId, field, fields = [field], value } = commit;
  const [lane, about = ''] = viewId.split(/:(.*)/s) as [string, string?];
  if (value === null || one.uncounted.has(commit.id) || lane === 'layout' || lane === 'selections') return [];
  if (lane === 'annotation') return cited(place, field);
  if (lane === 'encoding') return onTable(place, tableOf(about), field === '*' ? Object.values(value as object) : [value]);
  if (lane === 'link') return ((value as { readonly mapping?: readonly { readonly from: string; readonly to: string }[] }).mapping ?? []).flatMap(({ from, to }) => onTable(place, 'nodes', [from, to]));
  if (lane === 'chart') return typeof value === 'string' ? onTable(place, 'nodes', [...value.matchAll(/"field":"(.+?)"/g)].map(([, name]) => name)) : [];
  if (lane !== 'prose') return [...onTable(place, tableOf(viewId), fields), ...madeTable(place, tableOf(viewId))];
  const { filters = {}, encodings = {}, columns = [], analysisId, editedFrom } = basisOf(commit);
  return [
    ...citedBy(commit).flatMap((id) => cited(place, id)),
    ...Object.entries(filters).filter(([chart, stated]) => at.activeFilters.has(chart) && sameData(stated, { ...at.activeFilters.get(chart) })).map(([chart]) => [selectionKey(chart)]),
    ...Object.entries(encodings).filter(([channel, column]) => at.viewEncodings(about)[channel] === column).map(([channel]) => [encodingKey(about, channel)]),
    ...onTable(place, 'nodes', columns),
    ...(analysisId !== undefined && before.some((one) => one.viewId === `analysis:${analysisId}`) ? [[analysisKey(analysisId)]] : []),
    ...(editedFrom !== undefined && at.activeProse.get(about)?.has(field as 'title') === true ? [[proseKey(about, field)]] : []),
  ];
}

/** A step used every thing that it names and that is there, and nothing that it does not name. */
export function usesWhatItNames(one: RandomSession, recordOf: RecordOf = sessionRecord): Found {
  const wrong: string[] = [];
  let looked = 0;
  for (const place of placesOf(one, recordOf)) {
    const { commit, made, id } = place.step;
    if (commit.viewId.startsWith('analysis:')) continue;
    // the picks of other charts that a walk was made under are asked of the engines
    const used = usedBy(place.step).filter((key) => commit.kind !== 'neighbourhood' || !/^(selection|column):/.test(key));
    const named = namedBy(place);
    looked += named.length;
    // the columns that older code made are in no commit, and then a sentence says so
    const isOpen = (keys: Named): boolean => (made.unknown.get(id) ?? []).some((sentence) => sentence.startsWith('The definition does not name column') && keys.some((key) => sentence.includes(`"${key.split(':').at(-1)}"`)));
    for (const keys of named) if (!keys.some((key) => used.includes(key)) && !isOpen(keys)) wrong.push(`${commit.id}: it names ${keys.join(' or ')}, and the record does not say so`);
    for (const key of used) if (!named.some((keys) => keys.includes(key))) wrong.push(`${commit.id}: the record says that it used ${key}, and it names nothing of the kind`);
  }
  return { looked, wrong };
}
