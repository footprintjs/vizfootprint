import { expectTypeOf, it } from 'vitest';
import type { rendererOptions } from '../../../src/agent/chartKinds/rendererOptions.js';
import type {
  barRenderer, boxPlotRenderer, heatmapRenderer, histogramRenderer, lineRenderer,
  imageRenderer, mapRenderer, networkRenderer, scatterRenderer, tableRenderer,
} from './index.js';

type Factories = {
  line: typeof lineRenderer; scatter: typeof scatterRenderer; point: typeof scatterRenderer;
  bar: typeof barRenderer; histogram: typeof histogramRenderer; heatmap: typeof heatmapRenderer;
  boxplot: typeof boxPlotRenderer; map: typeof mapRenderer; network: typeof networkRenderer; table: typeof tableRenderer;
  image: typeof imageRenderer;
};
type Fields<T> = { readonly [P in keyof T]-?: {} extends Pick<T, P> ? 'optional' : 'required' };
type FactoryFields = { readonly [K in keyof Factories]: Fields<NonNullable<Parameters<Factories[K]>[0]>> };

it('lists exactly the fields accepted by each public renderer factory', () => {
  expectTypeOf<typeof rendererOptions>().toEqualTypeOf<FactoryFields>();
});
