import { holdsLayerMarker, layerAddress } from '../../def/layerAddress.js';
import type { DashboardDef } from '../../def/types.js';
import { canonicalText } from '../../name/canonical.js';
import { digest } from '../orderedHistory/journal.js';
import type { CheckpointProfile } from './checkpoint.js';
import { copyData, fixedInlineProfile, MAX_ROWS, requireProof, verifyInlineRows } from './profile.js';

function record(input: unknown): input is Record<string, unknown> {
  return input !== null && typeof input === 'object' && !Array.isArray(input);
}

function only(input: unknown, keys: readonly string[]): boolean {
  return record(input) && Object.keys(input).every(key => keys.includes(key));
}

export function joinProfile(input: DashboardDef) {
  const def = copyData(input) as unknown as DashboardDef;
  requireProof(only(def, ['data', 'actors', 'encodings', 'defaultTable', 'linkDefault', 'relations', 'analyses']) &&
    def.linkDefault === 'none' && record(def.data) && record(def.actors) && Array.isArray(def.encodings));
  const tables = Object.keys(def.data), views = Object.keys(def.actors);
  const [baseTable, addedTable] = tables;
  const [baseView, addedView] = views;
  const [baseEncoding, addedEncoding] = def.encodings;
  requireProof(baseTable && baseView && baseEncoding && baseEncoding.viewId === baseView);
  if (tables.length === 1) {
    const original = fixedInlineProfile(def);
    return { def, original, prefix: prefixOf(original), proof: checkpointProfile(def, [original]), addition: undefined };
  }
  requireProof(tables.length === 2 && views.length === 2 && def.encodings.length === 2 &&
    addedTable && addedView && addedEncoding?.viewId === addedView &&
    Array.isArray(def.relations) && def.relations.length === 1 &&
    record(def.analyses) && Object.keys(def.analyses).length === 1);
  const original = fixedInlineProfile({
    data: { [baseTable]: def.data[baseTable]! }, actors: { [baseView]: def.actors[baseView]! },
    encodings: [baseEncoding], ...(def.defaultTable === undefined ? {} : { defaultTable: def.defaultTable }), linkDefault: 'none',
  } as DashboardDef);
  const layers = addedEncoding.layers;
  requireProof(only(addedEncoding, ['viewId', 'chartKind', 'channels', 'layers']) &&
    Array.isArray(layers) && layers.length === 1);
  const layer = layers[0]!;
  requireProof(only(layer, ['layerId', 'table', 'chartKind', 'channels', 'initial']) &&
    layer.table === addedTable && typeof layer.layerId === 'string' && layer.layerId.length > 0 &&
    ![baseView, addedView].some(holdsLayerMarker) && !holdsLayerMarker(layer.layerId));
  const added = fixedInlineProfile({
    data: { [addedTable]: def.data[addedTable]! }, actors: { [addedView]: def.actors[addedView]! },
    encodings: [{ viewId: addedView, chartKind: layer.chartKind, channels: layer.channels, initial: layer.initial }],
    defaultTable: addedTable, linkDefault: 'none',
  } as DashboardDef);
  requireProof(original.rows.length + added.rows.length <= MAX_ROWS);
  const relation = def.relations[0]!;
  requireProof(only(relation, ['from', 'to', 'kind', 'label']) &&
    only(relation.from, ['table', 'column']) && only(relation.to, ['table', 'column']) &&
    relation.from.table === addedTable && added.columns.includes(relation.from.column) &&
    relation.to.table === baseTable && relation.to.column === original.key);
  const [analysisId, analysis] = Object.entries(def.analyses!)[0]!;
  requireProof(only(analysis, ['builtin', 'by', 'measure', 'name', 'id']) && 'builtin' in analysis &&
    analysis.builtin === 'groupBy' && (analysis.id === undefined || analysis.id === analysisId) &&
    added.columns.includes(analysis.by) &&
    added.columns.includes(analysis.measure));
  const layerView = layerAddress(addedView, layer.layerId);
  const names = [baseTable, addedTable, baseView, addedView, layerView, analysisId, analysis.name ?? 'by_' + analysis.by];
  requireProof(new Set(names).size === names.length);
  return { def, original, prefix: prefixOf(original), proof: checkpointProfile(def, [original, added]),
    addition: { table: added, layerView, analysisId } };
}

function prefixOf(original: ReturnType<typeof fixedInlineProfile>) {
  return canonicalText({ shape: original.shape, columns: original.columns, rowIds: original.rowIds });
}

function checkpointProfile(def: DashboardDef, tables: readonly ReturnType<typeof fixedInlineProfile>[]): CheckpointProfile {
  return {
    identity: () => digest(canonicalText({ profile: 'additive-join', def, columns: tables.map(table => table.columns) })),
    async rowDigest(session) {
      return digest(canonicalText(await Promise.all(tables.map(table => verifyInlineRows(table, session)))));
    },
  };
}
