// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { locatePort } from '../../contract/locate.js';
import { CASES } from '../../../gallery/pointer/stockViews.coverage.helpers.js';
import { createPointer, domStage, placementOf, type RecordedAct } from '../index.js';

/** The oracle comes from the mounted stock controls and chart row-identity contracts.
 * Each row is [field control channel, two row marks, sortable header]. */
const capabilities: Record<string, readonly [string | null, boolean, boolean]> = {
  scatter: ['x', true, false], line: ['x', true, false], bar: ['category', true, false], histogram: ['x', true, false],
  heatmap: ['x', false, false], 'box plot': ['x', false, false], network: [null, true, false],
  map: [null, false, false], table: [null, true, true],
};
const box = (left: number, top: number, width: number, height: number) => ({ left, top, width, height }) as DOMRect;

afterEach(() => {
  cleanup();
  delete (document as { elementFromPoint?: unknown }).elementFromPoint;
});

describe.each(CASES)('the pointer on a stock $kind', ({ kind, chart }) => {
  const [channel, hasRows, hasSort] = capabilities[kind]!;
  for (const visible of [true, false]) {
    it.each(['change', 'pick', 'sort'])('%s, visible = ' + visible, async verb => {
      const port = locatePort();
      const view = render(<div id="chart">{chart(port)}</div>);
      const root = view.container.firstElementChild!;
      const svg = root.querySelector('svg');
      if (svg) {
        const [, , w, h] = svg.getAttribute('viewBox')!.split(' ').map(Number);
        svg.getBoundingClientRect = () => box(0, 0, w!, h!);
      }
      for (const el of root.querySelectorAll('[data-axis-channel],th,td,tr,.vzf-table-scroll')) {
        el.getBoundingClientRect = () => box(10, el.matches('td,tr') ? 60 : 20, 100, 24);
      }
      const frame = root.querySelector('.vzf-table-scroll');
      if (frame) {
        frame.getBoundingClientRect = () => box(10, 20, 200, 140);
        Object.defineProperties(frame, { clientWidth: { value: 200 }, clientHeight: { value: 140 } });
      }
      const offered = root.querySelectorAll('[data-axis-channel][role=button]');
      const fields = [...offered].map(el => el.getAttribute('data-axis-channel')!);
      const headers = [...root.querySelectorAll('th[tabindex]')].map(el => el.getAttribute('data-field')!);
      const description = { element: '#chart', locate: port, shows: {}, fieldControls: fields, sortableHeaders: headers, rowField: 'id' };
      const action = verb === 'change' ? { verb: 'reencode', channel: channel ?? 'x', field: 'new column' }
        : verb === 'pick' ? { verb: 'select', field: 'id', values: ['a', 'b'] }
          : { verb: 'navigate', sort: [{ field: 'name', dir: 'asc' }] };
      const result = placementOf({ ...action, viewId: 'test' } as RecordedAct, () => description);
      const eligible = verb === 'change' ? channel !== null : verb === 'sort' ? hasSort : true;
      expect(result.placed).toBe(eligible);
      if (!result.placed) { expect(result.reason).toBe('no-place-known'); return; }
      const target = result.placement.target;
      const hit = target.on === 'element' ? root.querySelector(target.selector) : root;
      expect(hit).toBeTruthy();
      document.elementFromPoint = () => visible ? hit : document.body;
      const stage = domStage();
      const answer = await createPointer({ frames: null, stage }).play(result.placement, () => undefined);
      expect(answer.status).toBe(visible && (verb !== 'pick' || hasRows) ? 'shown' : 'not-seen');
      if (verb === 'pick') {
        expect(answer.says).toContain(visible && hasRows ? '2 of 2' : '0 of 2');
        // with no glide the two rows are lit together: as many rings as the words count
        expect(document.querySelectorAll('.vzf-pointer-highlight:not([hidden])')).toHaveLength(visible && hasRows ? 2 : 0);
      }
      stage.remove();
    });
  }
});
