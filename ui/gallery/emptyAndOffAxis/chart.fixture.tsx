import { createRoot } from 'react-dom/client';
import type { ChartEmission } from 'vizfootprint/selection';
import { VizScatter } from '../../src/charts/VizScatter.js';
import { VizHistogram } from '../../src/charts/VizHistogram.js';
import { selectionForView } from '../../src/contract/selection.js';

export const emissions: ChartEmission[] = [];
const ROWS = [{ id: 'a', x: 10, y: 5 }, { id: 'b', x: 20, y: 8 }, { id: 'c', x: 30, y: 2 }, { id: 'd', x: 40, y: 6 }];
const range = (value: unknown) => selectionForView([{ viewId: 'v', field: 'x', kind: 'interval', value } as never], 'v');

/** A scatter with no rows, in a small plot. */
export function mountEmpty() {
  createRoot(document.querySelector('main')!).render(<VizScatter viewId="v" width={220} height={200} data={[]} xField="price" yField="rating" />);
}

/** A scatter and a histogram whose recorded range lies wholly past the high end of the drawn axis. */
export function mountOffAxis() {
  createRoot(document.querySelector('main')!).render(<>
    <VizScatter viewId="v" width={400} height={300} data={ROWS} selection={range([60, 70])} onEmit={(e) => emissions.push(e)} />
    <VizHistogram viewId="v" width={400} height={300} field="x" data={[{ x0: 10, x1: 20, count: 1 }, { x0: 20, x1: 30, count: 2 }]} selection={range([50, 60])} onEmit={(e) => emissions.push(e)} />
  </>);
}
