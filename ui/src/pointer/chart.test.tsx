// @vitest-environment jsdom
/**
 * A RECORDED ACT SHOWN ON A REAL CHART, end to end: `placementOf` turns a
 * recorded range into a placement, the pointer asks the chart's port with the
 * act's field, and the act lands at the press. Once the chart's x shows
 * another field, the same act has no place there: the pointer presses
 * nothing and lands it with the chart's own sentence. And a pick the bar chart
 * itself recorded on a number field is shown on the bar it was made on, and a
 * cell the heatmap recorded on the cell it was made on.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import type { DispatchAction } from 'vizfootprint/session';
import { locatePort } from '../contract/locate.js';
import { VizScatter } from '../charts/VizScatter.js';
import { VizBar } from '../charts/VizBar.js';
import { VizHeatmap } from '../charts/VizHeatmap.js';
import { VizTable } from '../charts/VizTable.js';
import { barData } from '../contract/barMark.js';
import { createPointer, placementOf, type Shown } from './index.js';
import { handFrames, recordingStage, runFrames } from './fakes.coverage.helpers.js';

afterEach(() => {
  cleanup();
  delete (document as { elementFromPoint?: unknown }).elementFromPoint;
});

const data = [1, 3, 7, 20].map((v, i) => ({ id: `p${i}`, x: v, y: 10 - i }));
const range = { verb: 'filter', viewId: 'scatter', field: 'price', range: [3, 7], cause: {} } as unknown as DispatchAction;

describe('a recorded range on a real scatter', () => {
  it('lands at the press while x shows its field, and has no place once x shows another', async () => {
    const port = locatePort();
    const view = render(<div data-chart="scatter"><VizScatter data={data} xField="price" yField="weight" locate={port} /></div>);
    const svg = view.container.querySelector('svg')!;
    const [, , w, h] = svg.getAttribute('viewBox')!.split(' ').map(Number) as [number, number, number, number];
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: w, height: h }) as DOMRect;
    document.elementFromPoint = () => svg;

    let shows = 'price';
    const answer = placementOf(range, () => ({ locate: port, element: '[data-chart="scatter"]', shows: { x: shows, y: 'weight' } }));
    expect(answer.placed).toBe(true);
    if (!answer.placed) return;

    const frames = handFrames();
    const stage = recordingStage();
    const landed: Shown[] = [];
    const pointer = createPointer({ stage, frames, reducedMotion: () => false, speed: () => 'fast' });
    const playing = pointer.play(answer.placement, (shown) => void landed.push(shown));
    await runFrames(frames);
    expect(await playing).toMatchObject({ status: 'pressed', landed: true });
    expect(stage.log.filter((line) => line.startsWith('press'))).toHaveLength(1);

    // x now shows another field: the chart refuses the recorded field's place, so nothing is pressed
    view.rerender(<div data-chart="scatter"><VizScatter data={data} xField="weight" yField="price" locate={port} /></div>);
    shows = 'weight';
    const again = await pointer.play(answer.placement, (shown) => void landed.push(shown));
    expect(again).toEqual({ status: 'no-place', says: 'the x range 3 to 7 of "price" has no place on screen: the chart does not show that field there.', landed: true });
    expect(stage.log.filter((line) => line.startsWith('press'))).toHaveLength(1);
    // and the helper, asked now, finds the field on y instead: the place it shows there is true
    expect(placementOf(range, () => ({ locate: port, element: '[data-chart="scatter"]', shows: { x: 'weight', y: 'price' } }))).toMatchObject({ placement: { target: { question: { channel: 'y', field: 'price' } } } });
    expect(landed.map((s) => s.status)).toEqual(['pressed', 'no-place']);
  });
});

describe('a pick the bar chart recorded on a number field', () => {
  it('is pressed on the bar it was made on: the band names 31 as "31", by its own rule', async () => {
    const port = locatePort();
    const rows = [{ resnum: 13, n: 2 }, { resnum: 31, n: 5 }];
    const emitted: { readonly rawValue: unknown }[] = [];
    const view = render(<div data-chart="bars"><VizBar viewId="bars" data={barData(rows, { category: 'resnum' }, { countField: 'n' })} field="resnum" locate={port} onEmit={(e) => void emitted.push(e as { readonly rawValue: unknown })} /></div>);
    const svg = view.container.querySelector('svg')!;
    const [, , w, h] = svg.getAttribute('viewBox')!.split(' ').map(Number) as [number, number, number, number];
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: w, height: h }) as DOMRect;
    document.elementFromPoint = () => svg;

    // the reader presses the second bar: the chart records the NUMBER the column holds
    fireEvent.click(view.container.querySelectorAll('rect.vzf-mark-hit')[1]!);
    expect(emitted).toMatchObject([{ rawValue: 31 }]);
    const pick = { verb: 'select', viewId: 'bars', field: 'resnum', value: emitted[0]!.rawValue, cause: {} } as unknown as DispatchAction;

    const answer = placementOf(pick, () => ({ locate: port, element: '[data-chart="bars"]', shows: { x: 'resnum' }, bands: ['x'] }));
    expect(answer).toMatchObject({ placed: true, placement: { target: { question: { kind: 'mark', mark: { by: 'category', category: '31', field: 'resnum' } } } } });
    if (!answer.placed) return;
    const frames = handFrames();
    const stage = recordingStage();
    const pointer = createPointer({ stage, frames, reducedMotion: () => false, speed: () => 'fast' });
    const playing = pointer.play(answer.placement, () => undefined);
    await runFrames(frames);
    expect(await playing).toMatchObject({ status: 'pressed', landed: true });
    // pressed at the middle of the bar that was clicked
    const bar = view.container.querySelectorAll('rect.vzf-barrect')[1]!;
    const middle = Number(bar.getAttribute('x')) + Number(bar.getAttribute('width')) / 2;
    expect(stage.drawn.pressed?.x).toBeCloseTo(middle);
    // a host that does not say the channel is a band asks a value question, and a band places no value: no place, nothing pressed
    const asValue = placementOf(pick, () => ({ locate: port, element: '[data-chart="bars"]', shows: { x: 'resnum' } }));
    if (!asValue.placed) throw new Error('expected a placement');
    expect(await pointer.play(asValue.placement, () => undefined)).toMatchObject({ status: 'no-place' });
  });
});

describe('a pick the bar chart recorded on a boolean field', () => {
  it.each([[0, true], [1, false]] as const)('bar %i: the chart records %s, draws it under its slot name, and the pointer presses that bar', async (index, cell) => {
    const port = locatePort();
    const rows = [{ inStock: true, n: 3 }, { inStock: false, n: 2 }];
    const emitted: { readonly rawValue: unknown }[] = [];
    const view = render(<div data-chart="stock"><VizBar viewId="stock" data={barData(rows, { category: 'inStock' }, { countField: 'n' })} field="inStock" locate={port} onEmit={(e) => void emitted.push(e as { readonly rawValue: unknown })} /></div>);
    const svg = view.container.querySelector('svg')!;
    const [, , w, h] = svg.getAttribute('viewBox')!.split(' ').map(Number) as [number, number, number, number];
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: w, height: h }) as DOMRect;
    document.elementFromPoint = () => svg;

    fireEvent.click(view.container.querySelectorAll('rect.vzf-mark-hit')[index]!);
    // the chart records the boolean the column holds, not its spelling
    expect(emitted).toEqual([expect.objectContaining({ rawValue: cell })]);
    const pick = { verb: 'select', viewId: 'stock', field: 'inStock', value: emitted[0]!.rawValue, cause: {} } as unknown as DispatchAction;
    const answer = placementOf(pick, () => ({ locate: port, element: '[data-chart="stock"]', shows: { x: 'inStock' }, bands: ['x'] }));
    expect(answer).toMatchObject({ placed: true, placement: { target: { question: { kind: 'mark', mark: { by: 'category', category: String(cell), field: 'inStock' } } } } });
    if (!answer.placed) return;
    const frames = handFrames();
    const stage = recordingStage();
    const playing = createPointer({ stage, frames, reducedMotion: () => false, speed: () => 'fast' }).play(answer.placement, () => undefined);
    await runFrames(frames);
    expect(await playing).toMatchObject({ status: 'pressed', landed: true });
    const bar = view.container.querySelectorAll('rect.vzf-barrect')[index]!;
    expect(stage.drawn.pressed?.x).toBeCloseTo(Number(bar.getAttribute('x')) + Number(bar.getAttribute('width')) / 2);
  });
});

describe('a cell the heatmap recorded', () => {
  it.each([[0, 'the first bucket, its top edge left out'], [3, 'the last bucket, its top edge kept']] as const)('cell %i (%s): the pointer presses the cell that was clicked', async (index, _words) => {
    const port = locatePort();
    const data = [{ x0: 0, x1: 50, y: 'Formal', count: 4 }, { x0: 50, x1: 100, y: 'Formal', count: 1 }, { x0: 0, x1: 50, y: 'Casual', count: 2 }];
    const emitted: { readonly rawValue: unknown; readonly encoding: { readonly fields?: readonly [string, string] } }[] = [];
    const view = render(<div data-chart="heat"><VizHeatmap viewId="heat" data={data} xField="price" yField="category" locate={port} onEmit={(e) => void emitted.push(e as (typeof emitted)[number])} /></div>);
    const svg = view.container.querySelector('svg')!;
    const [, , w, h] = svg.getAttribute('viewBox')!.split(' ').map(Number) as [number, number, number, number];
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: w, height: h }) as DOMRect;
    document.elementFromPoint = () => svg;

    const clicked = view.container.querySelectorAll('rect.vzf-heatcell')[index]!;
    fireEvent.click(clicked);
    expect(emitted).toHaveLength(1);
    const pick = { verb: 'select', viewId: 'heat', fields: emitted[0]!.encoding.fields, values: emitted[0]!.rawValue, cause: {} } as unknown as DispatchAction;
    const answer = placementOf(pick, () => ({ locate: port, element: '[data-chart="heat"]', shows: { x: 'price', y: 'category' }, bands: ['y'] }));
    expect(answer).toMatchObject({ placed: true, placement: { gesture: 'press', target: { question: { kind: 'mark', mark: { by: 'cell', xField: 'price', yField: 'category' } } } } });
    if (!answer.placed) return;
    const frames = handFrames();
    const stage = recordingStage();
    const playing = createPointer({ stage, frames, reducedMotion: () => false, speed: () => 'fast' }).play(answer.placement, () => undefined);
    await runFrames(frames);
    expect(await playing).toMatchObject({ status: 'pressed', landed: true });
    const n = (name: string): number => Number(clicked.getAttribute(name));
    expect(stage.drawn.pressed?.x).toBeCloseTo(n('x') + n('width') / 2);
    expect(stage.drawn.pressed?.y).toBeCloseTo(n('y') + n('height') / 2);
  });
});

describe('a table row, brought into the frame by the pointer\'s first ask only', () => {
  /** The table laid out as a browser lays it: a frame at (10, 20) of 200 × 100, header cells of 24 px stuck to its top, rows of 30 px. */
  function layTable(container: HTMLElement): HTMLElement {
    const frame = container.querySelector<HTMLElement>('.vzf-table-scroll')!;
    frame.getBoundingClientRect = () => ({ left: 10, top: 20, width: 200, height: 100 }) as DOMRect;
    for (const [name, value] of [['clientLeft', 0], ['clientTop', 0], ['clientWidth', 200], ['clientHeight', 100]] as const) Object.defineProperty(frame, name, { value, configurable: true });
    [...container.querySelectorAll('thead th')].forEach((th) => (th.getBoundingClientRect = () => ({ left: 10, top: 20, width: 80, height: 24 }) as DOMRect));
    [...container.querySelectorAll('tbody tr')].forEach((tr, i) => {
      const box = (): DOMRect => ({ left: 10, top: 20 + 24 + i * 30 - frame.scrollTop, width: 80, height: 30 }) as DOMRect;
      tr.getBoundingClientRect = box;
      for (const td of tr.querySelectorAll('td')) td.getBoundingClientRect = box;
    });
    document.elementFromPoint = () => frame;
    return frame;
  }
  const rows = Array.from({ length: 20 }, (_, i) => ({ id: `r${i}`, n: i }));
  const placement = (port: ReturnType<typeof locatePort>, id: string) => ({ target: { on: 'chart' as const, locate: port, question: { kind: 'mark' as const, mark: { by: 'row' as const, id } }, element: '[data-chart="table"]' }, gesture: 'press' as const });

  it('the first ask reveals the row; the press is made where it was revealed, and the press-time ask moves nothing', async () => {
    const port = locatePort();
    const view = render(<div data-chart="table"><VizTable data={rows} columns={['id']} sort={null} locate={port} /></div>);
    const frame = layTable(view.container);
    frame.scrollTop = 300;
    const frames = handFrames();
    const stage = recordingStage();
    const playing = createPointer({ stage, frames, reducedMotion: () => false, speed: () => 'fast' }).play(placement(port, 'r2'), () => undefined);
    // r2 stood at 44 + 60 − 300 = −196: the first ask scrolled the frame the least that shows it below the header
    expect(frame.scrollTop).toBe(60);
    await runFrames(frames);
    expect(await playing).toMatchObject({ status: 'pressed', landed: true });
    expect(stage.drawn.pressed).toEqual({ x: 50, y: 59 });
    expect(frame.scrollTop).toBe(60);
  });

  it('reveals both rows of a key pick through the table and lands once', async () => {
    const port = locatePort();
    const view = render(<div data-chart="table"><VizTable data={rows} columns={['id']} sort={null} locate={port} /></div>);
    const frame = layTable(view.container);
    const landed = vi.fn();
    const frames = handFrames();
    const stage = recordingStage();
    const play = createPointer({ stage, frames, reducedMotion: () => false }).play({ ...placement(port, 'r0'), rowIds: ['r0','r12'] }, landed);
    await runFrames(frames);
    expect(await play).toMatchObject({status:'pressed',says:'Showing 0 of 2 selected rows. 2 not shown: "r0", "r12". Pressed 2 of 2 rows individually.'});
    expect(stage.log.filter(s => s.startsWith('press '))).toHaveLength(2);
    expect(frame.scrollTop).toBeGreaterThan(0);
    expect(landed).toHaveBeenCalledTimes(1);
  });

  it('a person who scrolls during the glide is told the place moved; the press-time ask never scrolls back over them', async () => {
    const port = locatePort();
    const view = render(<div data-chart="table"><VizTable data={rows} columns={['id']} sort={null} locate={port} /></div>);
    const frame = layTable(view.container);
    frame.scrollTop = 300;
    const frames = handFrames();
    const stage = recordingStage();
    const playing = createPointer({ stage, frames, reducedMotion: () => false, speed: () => 'fast' }).play(placement(port, 'r2'), () => undefined);
    expect(frame.scrollTop).toBe(60);
    // the person scrolls on while the pointer glides
    frame.scrollTop = 400;
    await runFrames(frames);
    expect(await playing).toMatchObject({ status: 'moved', landed: true });
    expect(stage.log.filter((line) => line.startsWith('press'))).toHaveLength(0);
    expect(frame.scrollTop).toBe(400);
  });

  it('a row the table does not hold is refused and nothing scrolls', async () => {
    const port = locatePort();
    const view = render(<div data-chart="table"><VizTable data={rows} columns={['id']} sort={null} locate={port} /></div>);
    const frame = layTable(view.container);
    frame.scrollTop = 300;
    const result = await createPointer({ stage: recordingStage(), frames: handFrames(), reducedMotion: () => false, speed: () => 'fast' }).play(placement(port, 'zz'), () => undefined);
    expect(result).toMatchObject({ status: 'no-place', says: 'the row "zz" has no place on screen: this chart holds no such mark.' });
    expect(frame.scrollTop).toBe(300);
  });
});
