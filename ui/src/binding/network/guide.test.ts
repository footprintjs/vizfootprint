// @vitest-environment jsdom
/** The guide's own code, run as one program: every `js` block of `./README.md`, in order. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import * as analysis from 'vizfootprint/analysis';
import * as def from 'vizfootprint/def';
import * as interaction from 'vizfootprint/interaction';
import * as session from 'vizfootprint/session';
import type { InteractionSession } from 'vizfootprint/session';
import type { DashboardContext } from '../../chartContext/store.js';
import * as view from '../../adapter/sessionView.js';
import * as binding from '../index.js';

const doors: Record<string, object> = {
  'vizfootprint/analysis': analysis, 'vizfootprint/def': def, 'vizfootprint/interaction': interaction, 'vizfootprint/session': session,
  'vizfootprint/ui/binding': binding, 'vizfootprint/ui/session': view,
};

it('draws, selects, speaks and describes, as the guide says', async () => {
  const guide = readFileSync(join(import.meta.dirname, 'README.md'), 'utf8');
  const blocks = [...guide.matchAll(/^```js\n([\s\S]*?)^```/gm)].map(([, code]) => code!);
  expect(blocks).toHaveLength(4);
  const program = blocks.join('\n').replace(/^import (\{[^}]+\}) from '([^']+)';$/gm, "const $1 = doors['$2'];");
  expect(program).not.toMatch(/^import /m);
  document.body.innerHTML = '<svg></svg><p role="status"></p>';
  const run = new Function('doors', `return (async () => { ${program}\nreturn { session, context }; })();`) as (from: typeof doors) => Promise<{ session: InteractionSession; context: DashboardContext }>;
  const { session: recorded, context } = await run(doors);

  const svg = document.querySelector('svg')!;
  const count = (selector: string) => svg.querySelectorAll(selector).length;
  const key = (name: string) => { svg.dispatchEvent(new KeyboardEvent('keydown', { key: name })); };
  expect([count('rect'), count('path[fill=none]'), count('rect[fill=gold]')]).toEqual([4, 3, 0]);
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
});
