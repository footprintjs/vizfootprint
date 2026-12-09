import { createRoot } from 'react-dom/client';
import { ColumnFilter } from '../../src/panels/ColumnFilter.js';
import type { ChartEmission } from 'vizfootprint/selection';

export const emissions: ChartEmission[] = [];

export function mount() {
  createRoot(document.querySelector('main')!).render(
    <ColumnFilter columns={[{ field: 'price', type: 'number', label: 'Price' }, { field: 'day', type: 'date', label: 'Day' }]} onEmit={(body) => { emissions.push(body); }} />,
  );
}
