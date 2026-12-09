// @vitest-environment jsdom
/**
 * The all-marks layer and the two laid on it (`MarkSlices.tsx`).
 *
 * | case                                             | what is built, and what the DOM holds                              |
 * |--------------------------------------------------|--------------------------------------------------------------------|
 * | a plan in one pass                               | every mark once, in order, with no wrapper                         |
 * | a sliced plan, some slices drawn                 | one `<g class="vzf-mark-slice">` a drawn slice, none for the rest  |
 * | a render that changes nothing                    | nothing is built                                                   |
 * | one more slice drawn                             | only that slice's marks are built                                  |
 * | a hover on one mark                              | that mark alone is built again, in its look; no other node changes |
 * | the hover leaves                                 | that mark is its plain element again                               |
 * | a selection on one slice                         | only that slice's marks with a code are built again                |
 * | a hover over a selection                         | the mark carries both                                              |
 * | another builder (other data, encoding or size)   | every drawn mark is built again                                    |
 * | a slice whose marks all draw nothing             | sliced: no node; in one pass: nothing                              |
 * | a line's runs                                    | each run draws its own slices; a run that is all drawn is not rendered again |
 * | a run the plan does not hold                     | draws nothing                                                      |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { markHover, type MarkHover } from '../hover/index.js';
import { MarkSlices, PLAIN, SLICE_CLASS, type MarkBuilder, type SliceSelections } from './MarkSlices.js';
import type { SliceHovers } from './rowIndex.js';
import { evenSlices, type SlicePlan } from './slices.js';

afterEach(cleanup);

const NONE: SliceHovers = new Map();
const hoverOf = (slice: number, mark: number, hover: MarkHover): SliceHovers => new Map([[slice, new Map([[mark, hover]])]]);
const lit = markHover({ hovered: new Set(['r']) }, ['r']);

/** A builder that counts: one circle a mark, wearing its look. */
function builder(draws: (mark: number) => boolean = () => true) {
  const build = vi.fn<MarkBuilder>((mark, look) =>
    draws(mark) ? <circle key={mark} data-mark={mark} className={`dot${look.selection === 0 ? '' : ` code-${String(look.selection)}`}${look.hover === undefined ? '' : ' lit'}`} /> : null,
  );
  return build;
}

function draw(plan: SlicePlan, props: { drawn?: number; build: MarkBuilder; selections?: SliceSelections; hovers?: SliceHovers; run?: number }) {
  const element = (next: typeof props) => (
    <svg><MarkSlices plan={plan} drawn={next.drawn ?? plan.slices.length} build={next.build} selections={next.selections ?? []} hovers={next.hovers ?? NONE} {...(next.run === undefined ? {} : { run: next.run })} /></svg>
  );
  const view = render(element(props));
  return { svg: view.container.querySelector('svg')!, again: (next: typeof props) => view.rerender(element(next)) };
}

const marksOf = (root: Element): string[] => [...root.querySelectorAll('circle')].map((dot) => `${dot.getAttribute('data-mark')!}:${dot.getAttribute('class')!}`);

describe('MarkSlices — all the marks', () => {
  it('draws a plan in one pass as its marks alone, in order, each built once', () => {
    const build = builder();
    const { svg } = draw(evenSlices().plan([3]), { build });
    expect(svg.innerHTML).toBe('<circle data-mark="0" class="dot"></circle><circle data-mark="1" class="dot"></circle><circle data-mark="2" class="dot"></circle>');
    expect(build.mock.calls).toEqual([[0, PLAIN], [1, PLAIN], [2, PLAIN]]);
  });

  it('wraps each drawn slice of a sliced plan in its own group, and draws no slice ahead of the draw', () => {
    const build = builder();
    const { svg } = draw(evenSlices({ whole: 0, size: 2 }).plan([5]), { build, drawn: 2 });
    expect([...svg.children].map((group) => `${group.tagName}.${group.getAttribute('class')!}:${String(group.children.length)}`)).toEqual([`g.${SLICE_CLASS}:2`, `g.${SLICE_CLASS}:2`]);
    expect(marksOf(svg)).toEqual(['0:dot', '1:dot', '2:dot', '3:dot']);
    expect(build).toHaveBeenCalledTimes(4);
  });

  it('builds nothing on a render that changes nothing, and only the new slice when one more is drawn', () => {
    const build = builder();
    const plan = evenSlices({ whole: 0, size: 2 }).plan([5]);
    const selections: SliceSelections = [];
    const view = draw(plan, { build, drawn: 1, selections });
    build.mockClear();
    view.again({ build, drawn: 1, selections });
    expect(build).not.toHaveBeenCalled();
    const first = view.svg.querySelector('circle');
    view.again({ build, drawn: 3, selections });
    expect(build.mock.calls.map(([mark]) => mark)).toEqual([2, 3, 4]);
    expect(view.svg.children).toHaveLength(3);
    // the slice already there is the node it was
    expect(view.svg.querySelector('circle')).toBe(first);
  });

  it('builds every drawn mark again for another builder', () => {
    const plan = evenSlices({ whole: 0, size: 2 }).plan([4]);
    const view = draw(plan, { build: builder() });
    const other = builder();
    view.again({ build: other });
    expect(other.mock.calls.map(([mark]) => mark)).toEqual([0, 1, 2, 3]);
  });

  it('adds no node for a slice whose marks all draw nothing', () => {
    const sliced = draw(evenSlices({ whole: 0, size: 2 }).plan([4]), { build: builder((mark) => mark >= 2) });
    expect(sliced.svg.children).toHaveLength(1);
    expect(marksOf(sliced.svg)).toEqual(['2:dot', '3:dot']);
    cleanup();
    expect(draw(evenSlices().plan([2]), { build: builder(() => false) }).svg.innerHTML).toBe('');
  });
});

describe('MarkSlices — the selection and the hover laid on', () => {
  const plan = evenSlices({ whole: 0, size: 2 }).plan([6]);

  it('builds a hovered mark alone, changes no other node, and hands the plain element back when the hover leaves', async () => {
    const build = builder();
    const view = draw(plan, { build });
    const nodes = [...view.svg.querySelectorAll('circle')];
    build.mockClear();
    const changes: MutationRecord[] = [];
    const watch = new MutationObserver((records) => changes.push(...records));
    watch.observe(view.svg, { subtree: true, attributes: true, childList: true, characterData: true });

    view.again({ build, hovers: hoverOf(1, 3, lit) });
    expect(build.mock.calls).toEqual([[3, { selection: 0, hover: lit }]]);
    expect(marksOf(view.svg)).toEqual(['0:dot', '1:dot', '2:dot', '3:dot lit', '4:dot', '5:dot']);
    await Promise.resolve();
    expect(changes.map((change) => [change.type, (change.target as Element).getAttribute('data-mark')])).toEqual([['attributes', '3']]);
    // every mark is the node it was
    expect([...view.svg.querySelectorAll('circle')]).toEqual(nodes);

    build.mockClear();
    view.again({ build, hovers: NONE });
    expect(build).not.toHaveBeenCalled();
    expect(marksOf(view.svg)[3]).toBe('3:dot');
    watch.disconnect();
  });

  it('builds again only the marks a selection lays a code on, in the slices it touches', () => {
    const build = builder();
    const view = draw(plan, { build });
    build.mockClear();
    const selections: SliceSelections = [undefined, Uint8Array.of(0, 2), undefined];
    view.again({ build, selections });
    expect(build.mock.calls).toEqual([[3, { selection: 2, hover: undefined }]]);
    expect(marksOf(view.svg)).toEqual(['0:dot', '1:dot', '2:dot', '3:dot code-2', '4:dot', '5:dot']);
    // the same codes again: nothing is built
    build.mockClear();
    view.again({ build, selections: [undefined, selections[1], undefined] });
    expect(build).not.toHaveBeenCalled();
  });

  it('lays a hover over a selection on the one mark, and builds no other mark of the selection again', () => {
    const build = builder();
    const selections: SliceSelections = [Uint8Array.of(1, 1), undefined, undefined];
    const view = draw(plan, { build, selections });
    build.mockClear();
    view.again({ build, selections, hovers: hoverOf(0, 1, lit) });
    expect(marksOf(view.svg).slice(0, 3)).toEqual(['0:dot code-1', '1:dot code-1 lit', '2:dot']);
    // mark 0 wears the selection too, and is the element it was
    expect(build.mock.calls).toEqual([[1, { selection: 1, hover: lit }]]);
    // a hover on a mark the selection lays nothing on
    build.mockClear();
    view.again({ build, selections, hovers: hoverOf(1, 2, lit) });
    expect(marksOf(view.svg).slice(0, 3)).toEqual(['0:dot code-1', '1:dot code-1', '2:dot lit']);
    expect(build.mock.calls).toEqual([[2, { selection: 0, hover: lit }]]);
  });
});

describe('MarkSlices — a run of the plan', () => {
  // two runs of 4 and 2 marks: slices 0,1 are the first run's, slice 2 the second's
  const plan = evenSlices({ whole: 0, size: 2 }).plan([4, 2]);

  it('draws each run its own slices, with the look of its own marks', () => {
    const build = builder();
    const view = render(
      <svg>
        <g id="first"><MarkSlices plan={plan} run={0} drawn={3} build={build} selections={[undefined, undefined, Uint8Array.of(1, 0)]} hovers={hoverOf(1, 2, lit)} /></g>
        <g id="second"><MarkSlices plan={plan} run={1} drawn={3} build={build} selections={[undefined, undefined, Uint8Array.of(1, 0)]} hovers={hoverOf(1, 2, lit)} /></g>
      </svg>,
    );
    expect(marksOf(view.container.querySelector('#first')!)).toEqual(['0:dot', '1:dot', '2:dot lit', '3:dot']);
    expect(marksOf(view.container.querySelector('#second')!)).toEqual(['4:dot code-1', '5:dot']);
  });

  it('does not render a run again while the draw adds slices to another, and draws none of a run not reached', () => {
    const first = builder();
    const second = builder();
    const selections: SliceSelections = [];
    const element = (drawn: number) => (
      <svg>
        <MarkSlices plan={plan} run={0} drawn={drawn} build={first} selections={selections} hovers={NONE} />
        <MarkSlices plan={plan} run={1} drawn={drawn} build={second} selections={selections} hovers={NONE} />
      </svg>
    );
    const view = render(element(2));
    expect(first).toHaveBeenCalledTimes(4);
    expect(second).not.toHaveBeenCalled();
    first.mockClear();
    view.rerender(element(3));
    expect(first).not.toHaveBeenCalled();
    expect(second.mock.calls.map(([mark]) => mark)).toEqual([4, 5]);
  });

  it('draws nothing for a run the plan does not hold', () => {
    const build = builder();
    expect(draw(plan, { build, run: 7 }).svg.innerHTML).toBe('');
    expect(build).not.toHaveBeenCalled();
  });
});
