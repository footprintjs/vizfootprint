// @vitest-environment jsdom
/** The guide's own page of a shop with boxes: the `js` blocks of "Going inside a box" in `./README.md`, run as one program. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent } from '@testing-library/react';
import { expect, it } from 'vitest';
import * as analysis from 'vizfootprint/analysis';
import * as def from 'vizfootprint/def';
import type { InteractionSession } from 'vizfootprint/session';
import * as ui from '../../index.js';

const doors: Record<string, object> = { 'vizfootprint/analysis': analysis, 'vizfootprint/def': def, 'vizfootprint/ui': ui };
interface Page { readonly session: InteractionSession; readonly stop: () => void; readonly maps: ui.NetworkMaps; readonly chart: { unmount(): void } }

it('opens the back of the shop and the bakery in it, and the faults follow', async () => {
  const [, guide] = readFileSync(join(import.meta.dirname, 'README.md'), 'utf8').split('\n## Going inside a box\n');
  const blocks = [...guide!.matchAll(/^```js\n([\s\S]*?)^```/gm)].map(([, code]) => code!);
  expect(blocks).toHaveLength(2);
  const program = blocks.join('\n').replace(/^import (\{[^}]+\}) from '([^']+)';$/gm, "const $1 = doors['$2'];");
  expect(program).not.toMatch(/^import /m);
  document.body.innerHTML = /^```html\n([\s\S]*?)^```/m.exec(guide!)![1]!;
  const { session, stop, maps, chart } = await (new Function('doors', `return (async () => { ${program}\nreturn { session, stop, maps, chart }; })();`) as (from: typeof doors) => Promise<Page>)(doors);

  const texts = (selector: string) => [...document.querySelectorAll(selector)].map(({ textContent }) => textContent);
  const page = () => ({ path: texts('nav li'), drawn: [...document.querySelectorAll('[data-node]')].map((mark) => mark.getAttribute('data-node')), faults: texts('#faults li') });
  const until = <T>(read: () => T) => expect.poll(read, { timeout: 15_000 }); // a busy computer may take its time
  /** The keyboard goes to the first mark of the map, and along an edge where one is asked for. */
  const press = (...keys: readonly string[]) => {
    const svg = document.querySelector('svg.vzf-net-picture') as SVGSVGElement;
    svg.focus();
    for (const key of keys) fireEvent.keyDown(svg, { key });
  };
  await until(page).toEqual({ path: ['All'], drawn: ['Front', 'Back', 'van'], faults: ['The door sticks', 'Too hot', 'Loud', 'Light is out'] });
  expect(document.querySelector('[data-node="Back"]')!.textContent).toContain('one stopped');
  press('Home', 'ArrowRight', 'ArrowRight', 'Enter');
  await until(page).toEqual({ path: ['All', 'Back'], drawn: ['Bakery', 'shelf', 'Front', 'van'], faults: ['Too hot', 'Loud', 'Light is out'] });
  press('Enter'); // the keyboard went along, to the first mark inside
  await until(page).toEqual({ path: ['All', 'Back', 'Bakery'], drawn: ['oven', 'mixer', 'Front', 'shelf'], faults: ['Too hot', 'Loud'] });
  expect(session.log.records.map(({ field, value }) => [field, value])).toEqual([['area', 'Back'], ['dept', 'Bakery']]);
  stop(); maps.dispose(); chart.unmount();
}, 60_000);
