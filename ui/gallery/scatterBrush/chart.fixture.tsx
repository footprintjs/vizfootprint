import { createRoot } from 'react-dom/client';
import { VizScatter } from '../../src/charts/VizScatter.js';
import type { ChartEmission } from 'vizfootprint/selection';

export const emissions: ChartEmission[] = [];
export function mount() {
  createRoot(document.querySelector('main')!).render(<VizScatter width={400} height={302}
    brushAxis="y" yField="price" data={[{ id: 'sample', x: 5, y: 5 }]}
    domain={{ x: [0, 10], y: [0, 10] }} onEmit={body => emissions.push(body)} />);
}
