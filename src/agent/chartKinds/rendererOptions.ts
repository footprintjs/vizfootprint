/** Names accepted by each built-in UI renderer factory. The UI contract test checks every key and its requiredness. */
const scatter = { brushAxis: 'optional', idField: 'optional', labelField: 'optional', colorOf: 'optional' } as const;

export const rendererOptions = {
  line: { colorOf: 'optional', dots: 'optional', legend: 'optional', selectSeries: 'optional', endLabels: 'optional' },
  scatter,
  point: scatter,
  bar: { countField: 'optional', highlightCountField: 'optional', colorOf: 'optional' },
  histogram: { x0Field: 'optional', x1Field: 'optional', countField: 'optional', highlightCountField: 'optional', highlightColor: 'optional', countLabel: 'optional' },
  heatmap: { x0Field: 'optional', x1Field: 'optional', yRowField: 'optional', countField: 'optional', countLabel: 'optional' },
  boxplot: { categoryField: 'optional', countLabel: 'optional' },
  map: { geo: 'required', nameProperty: 'optional', valueField: 'optional', valueLabel: 'optional' },
  network: { keyField: 'optional' },
  table: { columns: 'required', idField: 'optional', labels: 'optional' },
} as const;
