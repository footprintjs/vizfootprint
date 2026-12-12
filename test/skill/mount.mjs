import { createElement as h } from 'react';
import { render, fireEvent } from '@testing-library/react';
import { mountAssistant } from '../../skills/vizfootprint/examples/dashboard.mjs';

export function setup() {
  let grant = 'viewer-1', selected = {};
  const assistant = mountAssistant(() => grant);
  const rows = {
    queues: [{ category: 'Blue', count: 18 }, { category: 'Gold', count: 6 }],
    regions: [{ category: 'West', count: 14 }, { category: 'East', count: 10 }],
  };
  const draw = (version = 1) => h(assistant.Board, {
    rows, version, selected, cursor: selected.queues ? 1 : 0,
    onEmit(view, action) {
      selected = { [view]: action.rawValue };
      page.rerender(draw());
    },
  });
  const page = render(draw());
  // jsdom has no layout. Give the port a visible SVG for this protocol test.
  const charts = page.container.querySelectorAll('svg');
  for (const svg of charts) svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 480, height: 240 });
  return {
    ...assistant,
    click: () => fireEvent.click(page.getByRole('button', { name: /Blue/ })),
    changeData: () => page.rerender(draw(2)),
    reauthorize() { grant = 'new-grant'; },
    revoke() { grant = null; },
  };
}
