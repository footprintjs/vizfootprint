// @vitest-environment jsdom
/** The guide's own code, run as one program: every `js` block of `./README.md`, in order. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as react from 'react';
import * as reactDom from 'react-dom/client';
import { expect, it } from 'vitest';
import * as analysis from 'vizfootprint/analysis';
import * as def from 'vizfootprint/def';
import * as interaction from 'vizfootprint/interaction';
import * as session from 'vizfootprint/session';
import type { InteractionSession } from 'vizfootprint/session';
import type { DashboardContext } from '../../chartContext/store.js';
import * as view from '../../adapter/sessionView.js';
import * as binding from '../index.js';
import { NetworkPath } from '../../panels/NetworkPath.js';

const doors: Record<string, object> = {
  'vizfootprint/analysis': analysis, 'vizfootprint/def': def, 'vizfootprint/interaction': interaction, 'vizfootprint/session': session,
  react, 'react-dom/client': reactDom, 'vizfootprint/ui': { NetworkPath }, 'vizfootprint/ui/binding': binding, 'vizfootprint/ui/session': view,
};

const [network, shop] = readFileSync(join(import.meta.dirname, 'README.md'), 'utf8').split('\n### A whole page\n');
/** Put the page of one guide up, and run its blocks. */
function run<Out>(guide: string, count: number, out: string): Promise<Out> {
  const blocks = [...guide.matchAll(/^```js\n([\s\S]*?)^```/gm)].map(([, code]) => code!);
  expect(blocks).toHaveLength(count);
  const program = blocks.join('\n').replace(/^import (\{[^}]+\}) from '([^']+)';$/gm, "const $1 = doors['$2'];");
  expect(program).not.toMatch(/^import /m);
  document.body.innerHTML = /^```html\n([\s\S]*?)^```/m.exec(guide)![1]!;
  return (new Function('doors', `return (async () => { ${program}\nreturn { ${out} }; })();`) as (from: typeof doors) => Promise<Out>)(doors);
}

it('draws, selects, speaks and describes, as the guide says', async () => {
  const { session: recorded, context, remove } = await run<{ session: InteractionSession; context: DashboardContext; remove: () => void }>(network!, 4, 'session, context, remove');

  const svg = document.querySelector('svg')!;
  const count = (selector: string) => svg.querySelectorAll(selector).length;
  const key = (name: string) => { svg.dispatchEvent(new KeyboardEvent('keydown', { key: name })); };
  expect([count('rect'), count('path[fill=none]'), count('rect[fill=gold]')]).toEqual([4, 3, 0]);
  // every box is inside the part of the picture the page shows, its border too
  const [left, top, width, height] = svg.getAttribute('viewBox')!.split(' ').map(Number) as [number, number, number, number];
  for (const node of svg.querySelectorAll('g[transform]')) {
    const [x, y] = node.getAttribute('transform')!.match(/-?[\d.]+/g)!.map(Number) as [number, number];
    expect([x > left, y > top, x + 90 < left + width, y + 34 < top + height]).toEqual([true, true, true, true]);
  }
  svg.focus();
  key('ArrowRight');
  expect(document.querySelector('[role=status]')!.textContent).toBe('Edge from flour to dough.');
  expect(count('g[stroke-width="4"]')).toBe(1);
  key('ArrowRight');
  key('Enter');
  await expect.poll(() => count('rect[fill=gold]')).toBe(1);
  expect(recorded.log.records.map(({ viewId, value }) => [viewId, value])).toEqual([['recipe~items', 'dough']]);
  await expect.poll(() => context.read().charts[0]!.details).toMatchObject({ nodes: 4, edges: 3, nodesSelected: 1 });
  expect(document.querySelector('[role=status]')!.textContent).toBe('dough. 2 edges in, 1 out. Selected.');

  remove();
  await recorded.dispatch({ verb: 'select', viewId: 'recipe~items', field: 'item', value: 'bread', cause: { requestedBy: 'user', computedBy: 'user', intent: 'from elsewhere' } });
  await new Promise((resolve) => { setTimeout(resolve); });
  expect(context.read()).toMatchObject({ charts: [], omittedCharts: 0 });
  expect(count('rect[fill=gold]')).toBe(1); // nothing is drawn after it
});

it('goes inside the shop, with a path on top and a list that follows', async () => {
  const { session: recorded, inside, surface, path } = await run<{ session: InteractionSession; inside: binding.NetworkInside; surface: binding.NetworkSurface; path: reactDom.Root }>(shop!, 2, 'session, inside, surface, path');
  const texts = (selector: string) => [...document.querySelectorAll(selector)].map(({ textContent }) => textContent);
  const until = <T>(read: () => T) => expect.poll(read, { timeout: 15_000 }); // a busy computer may take its time
  const page = () => ({ path: texts('#path li'), drawn: texts('#shop text'), faults: texts('#faults li') });
  await until(page).toEqual({
    path: ['The shop'], drawn: ['Front of house (2)', 'Back of house (2)', 'van'],
    faults: ['The door sticks', 'Too hot', 'Light is out', 'No receipt paper', 'Loud'],
  });
  const svg = document.querySelector('svg')!;
  const key = (name: string) => { svg.dispatchEvent(new KeyboardEvent('keydown', { key: name })); };
  svg.focus();
  for (const name of ['Home', 'ArrowRight', 'ArrowRight', 'Enter']) key(name);
  await until(page).toEqual({ path: ['The shop', 'Back of house'], drawn: ['Bakery (2)', 'Store room (1)', 'Front of house (2)', 'van'], faults: ['Too hot', 'Light is out', 'Loud'] });
  expect(document.querySelector('#said')!.textContent).toMatch(/^Back of house\. 2 boxes here, 2 beside, /);
  document.querySelector<HTMLButtonElement>('#path button')!.click();
  await until(() => page().path).toEqual(['The shop']);
  expect(recorded.log.records.map(({ field, value }) => [field, value])).toEqual([['area', 'Back of house'], ['area', null]]);
  inside.dispose(); surface.dispose(); path.unmount();
}, 60_000);
