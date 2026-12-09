import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { VizHistogram } from '../../src/charts/VizHistogram.js';
import { selectionForView } from '../../src/contract/selection.js';
import type { ChartEmission } from 'vizfootprint/selection';

export const emissions: ChartEmission[] = [];
const BINS = [{ x0: 0, x1: 25, count: 2 }, { x0: 25, x1: 50, count: 1 }, { x0: 50, x1: 75, count: 5 }, { x0: 75, x1: 100, count: 3 }];

/** The host's part: each act lands and comes back as the view's own range in force. */
function Host() {
  const [value, setValue] = useState<unknown>(null);
  const selection = value === null ? undefined : selectionForView([{ viewId: 'v', field: 'price', kind: 'interval', value } as never], 'v');
  return <VizHistogram viewId="v" width={420} height={240} data={BINS} field="price" {...(selection ? { selection } : {})}
    onEmit={(body) => { emissions.push(body); setValue(body.rawValue); }} />;
}

export function mount() {
  createRoot(document.querySelector('main')!).render(<Host />);
}
