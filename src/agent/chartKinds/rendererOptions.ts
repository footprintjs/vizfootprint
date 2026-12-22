/** Names accepted by each built-in UI renderer factory. The UI contract test checks every key and its requiredness. */
const scatter = { brushAxis: 'optional', idField: 'optional', labelField: 'optional', colorOf: 'optional', legend: 'optional', legendLimit: 'optional', selectGroups: 'optional', nearby: 'optional', warningPlacement: 'optional' } as const;

export const rendererOptions = {
  line: { colorOf: 'optional', dots: 'optional', legend: 'optional', selectSeries: 'optional', endLabels: 'optional', nearby: 'optional', idField: 'optional', warningPlacement: 'optional' },
  scatter,
  point: scatter,
  bar: { recordRef: 'optional', countField: 'optional', measure: 'optional', highlightCountField: 'optional', colorOf: 'optional', rowIdsField: 'optional', warningPlacement: 'optional' },
  histogram: { recordRef: 'optional', x0Field: 'optional', x1Field: 'optional', countField: 'optional', highlightCountField: 'optional', highlightColor: 'optional', countLabel: 'optional', rowIdsField: 'optional', colorOf: 'optional', warningPlacement: 'optional' },
  heatmap: { x0Field: 'optional', x1Field: 'optional', yRowField: 'optional', countField: 'optional', countLabel: 'optional' },
  boxplot: { categoryField: 'optional', countLabel: 'optional', warningPlacement: 'optional' },
  map: { geo: 'required', coordinates: 'optional', recordRef: 'optional', locate: 'optional', screen: 'optional', nameProperty: 'optional', valueKind: 'optional', valueField: 'optional', valueLabel: 'optional' },
  network: { keyField: 'optional', edgeKeyField: 'optional', node: 'optional', edge: 'optional', kinds: 'optional', edgeLabels: 'optional', layout: 'optional' },
  table: { columns: 'required', idField: 'optional', labels: 'optional' },
  image: { picture: 'required', heldVersion: 'optional' },
} as const;
