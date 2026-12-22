// @vitest-environment jsdom
/** The surface ends its mount: a drawing taken away and shown again is read again, with a real dashboard context. */
import { StrictMode, useLayoutEffect, useRef } from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { createDashboardContext } from '../../chartContext/store.js';
import { bindChartContext } from '../bind.js';
import { recipe } from './recipe.fixture.js';
import { networkSurface } from './surface.js';

afterEach(cleanup);
const read = (context: ReturnType<typeof createDashboardContext>) => { const { charts, omittedCharts } = context.read(); return [charts.map(({ viewId, marks }) => [viewId, marks]), omittedCharts]; };
const mount = (context: ReturnType<typeof createDashboardContext>, element: HTMLElement | SVGSVGElement) => {
  const surface = networkSurface(element, { label: 'Recipe', act: () => undefined, say: () => undefined, sink: bindChartContext(context, { viewId: 'recipe' }) });
  surface.show(recipe());
  return surface;
};

it('is read again when it is taken away and shown again', () => {
  const context = createDashboardContext();
  const element = document.createElement('div');
  const first = mount(context, element);
  expect(read(context)).toEqual([[['recipe', 8]], 0]);
  first.dispose();
  expect(read(context)).toEqual([[], 0]);
  const second = mount(context, element);
  expect(read(context)).toEqual([[['recipe', 8]], 0]);
  first.show(recipe()); // what is gone says nothing more
  first.dispose();
  expect(read(context)).toEqual([[['recipe', 8]], 0]);
  second.dispose();
  expect(read(context)).toEqual([[], 0]);
});

it('is read inside React StrictMode, which mounts everything twice', () => {
  const context = createDashboardContext();
  function Drawing() {
    const svg = useRef<SVGSVGElement>(null);
    useLayoutEffect(() => { const surface = mount(context, svg.current!); return () => surface.dispose(); }, []);
    return <svg ref={svg} />;
  }
  const page = render(<StrictMode><Drawing /></StrictMode>);
  expect(read(context)).toEqual([[['recipe', 8]], 0]);
  page.rerender(<StrictMode><p /></StrictMode>);
  expect(read(context)).toEqual([[], 0]);
  page.rerender(<StrictMode><Drawing /></StrictMode>);
  expect(read(context)).toEqual([[['recipe', 8]], 0]);
});
