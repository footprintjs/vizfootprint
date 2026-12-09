// @vitest-environment jsdom
/**
 * A RECORDED ACT SHOWN ON A REAL CHART, end to end: `placementOf` turns a
 * recorded range into a placement, the pointer asks the chart's port with the
 * act's field, and the act lands at the press. Once the chart's x shows
 * another field, the same act has no place there: the pointer presses
 * nothing and lands it with the chart's own sentence.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import type { DispatchAction } from 'vizfootprint/session';
import { locatePort } from '../contract/locate.js';
import { VizScatter } from '../charts/VizScatter.js';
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
