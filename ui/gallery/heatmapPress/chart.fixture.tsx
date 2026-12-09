import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { VizHeatmap, type HeatmapCellDatum } from '../../src/charts/VizHeatmap.js';
import { selectionForView } from '../../src/contract/selection.js';
import type { ChartEmission } from 'vizfootprint/selection';

export const emissions: ChartEmission[] = [];
const CELLS: HeatmapCellDatum[] = [
  { x0: 0, x1: 50, y: 'Casual', count: 4 },
  { x0: 50, x1: 100, y: 'Casual', count: 1 },
  { x0: 0, x1: 50, y: 'Formal', count: 2 },
  { x0: 50, x1: 100, y: 'Formal', count: 6 },
];

/** The host's part: each act lands and comes back as the view's own cell in force. */
function Host() {
  const [value, setValue] = useState<unknown>(null);
  const selection = value === null ? undefined : selectionForView([{ viewId: 'v', field: 'price × kind', kind: 'cell', fields: ['price', 'kind'], value } as never], 'v');
  return <VizHeatmap viewId="v" width={420} height={240} data={CELLS} xField="price" yField="kind" {...(selection ? { selection } : {})}
    onEmit={(body) => { emissions.push(body); setValue(body.rawValue); }} />;
}

export function mount() {
  createRoot(document.querySelector('main')!).render(<Host />);
}
