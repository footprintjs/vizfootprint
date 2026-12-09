// @vitest-environment jsdom
/**
 * The paths that join a run's marks (`PathSlices.tsx`).
 *
 * | case                                       | what is built, and what the DOM holds                          |
 * |--------------------------------------------|----------------------------------------------------------------|
 * | a plan in one pass                         | the run's paths alone, no wrapper                              |
 * | a sliced plan, some slices drawn           | one group a drawn slice that has a path; none for one without  |
 * | a render that changes nothing              | nothing is built                                               |
 * | one more slice drawn                       | only that slice's paths are built                              |
 * | the run's hover changes                    | each drawn slice's paths are built again, under the new hover  |
 * | another run's draw moves on                | this run is not rendered again                                 |
 * | a run the plan does not hold               | draws nothing                                                  |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { hoverClass, markHover, type MarkHover } from '../hover/index.js';
import { SLICE_CLASS } from './MarkSlices.js';
import { PathSlices, type PathBuilder } from './PathSlices.js';
import { evenSlices, type SlicePlan } from './slices.js';

afterEach(cleanup);

const plain = markHover(undefined);
const lit = markHover({ hovered: new Set(['r']) }, ['r']);

/** One path a slice of two marks or more, named by its slice. */
function builder() {
  return vi.fn<PathBuilder>((slice, hover) => (slice.to - slice.from < 2 ? [] : [<path key="p" data-from={slice.from} className={`line${hoverClass(hover)}`} />]));
}

function draw(plan: SlicePlan, props: { run?: number; drawn?: number; build: PathBuilder; hover?: MarkHover }) {
  const element = (next: typeof props) => <svg><PathSlices plan={plan} run={next.run ?? 0} drawn={next.drawn ?? plan.slices.length} build={next.build} hover={next.hover ?? plain} /></svg>;
  const view = render(element(props));
  return { svg: view.container.querySelector('svg')!, again: (next: typeof props) => view.rerender(element(next)) };
}

const pathsOf = (root: Element): string[] => [...root.querySelectorAll('path')].map((path) => `${path.getAttribute('data-from')!}:${path.getAttribute('class')!}`);

describe('PathSlices', () => {
  it('draws a plan in one pass as its paths alone', () => {
    const build = builder();
    const { svg } = draw(evenSlices().plan([4]), { build });
    expect(svg.innerHTML).toBe('<path data-from="0" class="line"></path>');
    expect(build).toHaveBeenCalledTimes(1);
  });

  it('groups each drawn slice that has a path, and adds no node for one that has none', () => {
    const build = builder();
    // slices of [0,2) [2,4) [4,5): the last holds one mark and joins nothing
    const { svg } = draw(evenSlices({ whole: 0, size: 2 }).plan([5]), { build });
    expect([...svg.children].map((group) => `${group.tagName}.${group.getAttribute('class')!}`)).toEqual([`g.${SLICE_CLASS}`, `g.${SLICE_CLASS}`]);
    expect(pathsOf(svg)).toEqual(['0:line', '2:line']);
  });

  it('builds nothing on a render that changes nothing, and only the new slice when one more is drawn', () => {
    const build = builder();
    const plan = evenSlices({ whole: 0, size: 2 }).plan([6]);
    const view = draw(plan, { build, drawn: 1 });
    build.mockClear();
    view.again({ build, drawn: 1 });
    expect(build).not.toHaveBeenCalled();
    view.again({ build, drawn: 2 });
    expect(build.mock.calls.map(([slice]) => slice.from)).toEqual([2]);
  });

  it("builds every drawn slice's paths again under a new hover of the run", () => {
    const build = builder();
    const view = draw(evenSlices({ whole: 0, size: 2 }).plan([6]), { build, drawn: 2 });
    build.mockClear();
    view.again({ build, drawn: 2, hover: lit });
    expect(build.mock.calls.map(([slice, hover]) => [slice.from, hover])).toEqual([[0, lit], [2, lit]]);
    expect(pathsOf(view.svg)).toEqual(['0:line vzf-hovered', '2:line vzf-hovered']);
  });

  it('does not render a run again while the draw adds slices to another, and draws nothing for a run the plan does not hold', () => {
    const plan = evenSlices({ whole: 0, size: 2 }).plan([4, 2]);
    const first = builder();
    const second = builder();
    const element = (drawn: number) => (
      <svg>
        <PathSlices plan={plan} run={0} drawn={drawn} build={first} hover={plain} />
        <PathSlices plan={plan} run={1} drawn={drawn} build={second} hover={plain} />
        <PathSlices plan={plan} run={5} drawn={drawn} build={second} hover={plain} />
      </svg>
    );
    const view = render(element(2));
    expect(first).toHaveBeenCalledTimes(2);
    expect(second).not.toHaveBeenCalled();
    first.mockClear();
    view.rerender(element(3));
    expect(first).not.toHaveBeenCalled();
    expect(second.mock.calls.map(([slice]) => slice.from)).toEqual([4]);
  });
});
