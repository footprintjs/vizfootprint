// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium, type Browser, type Page } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type * as Fixture from './page.fixture.js';

declare const shop: typeof Fixture;
type Bakery = { readonly bakery: Awaited<ReturnType<typeof Fixture.bakery>> };
const chrome = process.env['VZF_CHROME'];
const css = readFileSync(new URL('../../src/styles.css', import.meta.url), 'utf8');
const SIZES = [{ width: 900, height: 900 }, { width: 420, height: 320 }] as const;
const CASES = (['light', 'dark'] as const).flatMap((theme) => SIZES.map((size) => ({ theme, size, name: `${theme}, ${size.width} by ${size.height}` })));

describe.skipIf(chrome !== undefined && !existsSync(chrome))('boxes on a map the chart lays out, in a browser', () => {
  let browser: Browser;
  let script: string;
  beforeAll(async () => {
    const bundle = await build({ entryPoints: [fileURLToPath(new URL('./page.fixture.tsx', import.meta.url))],
      bundle: true, write: false, logLevel: 'error', format: 'iife', globalName: 'shop', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"development"' } });
    script = bundle.outputFiles[0]!.text;
    browser = await chromium.launch({ executablePath: chrome });
  }, 120_000);
  afterAll(async () => { await browser?.close(); });

  /** One page with the bakery on it, which must stay free of errors and of React's warnings. */
  async function on([theme, size, layout]: Parameters<typeof Fixture.bakery>, work: (page: Page) => Promise<void>, style = '') {
    const page = await browser.newPage({ viewport: { width: 940, height: 980 } });
    const said: string[] = [];
    page.on('pageerror', (error) => said.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') said.push(message.text()); });
    try {
      await page.setContent(`<style>body{margin:16px;letter-spacing:4px;word-spacing:9px}${css}</style><main style="${style}"></main>`);
      await page.addScriptTag({ content: script });
      await page.evaluate(async ([t, s, l]) => { Object.assign(window, { bakery: await shop.bakery(t, s, l) }); }, [theme, size, layout] as const);
      await work(page);
      expect(said).toEqual([]);
    } finally { await page.close(); }
  }
  /** In pixels of the map: how far the ring of the keyboard, or else the first box, is inside the frame on each side. */
  const inside = (page: Page) => page.evaluate(() => {
    const frame = document.querySelector<HTMLElement>('.vzf-net-scroll')!, mark = document.querySelector('.vzf-net-nodes .vzf-net-ring') ?? document.querySelector('[data-node="flour"] .vzf-net-box-ground')!;
    const [f, m] = [frame.getBoundingClientRect(), mark.getBoundingClientRect()], scale = f.width / frame.offsetWidth;
    const room = [m.left - f.left, f.right - m.right, m.top - f.top, f.bottom - m.bottom].map((side) => side / scale);
    return { scale, room, left: frame.scrollLeft, top: frame.scrollTop, least: Math.min(...room) };
  });
  const last = (page: Page) => page.evaluate(() => (window as unknown as Bakery).bakery.sent.at(-1));

  it.each(CASES)('draws the map one to one, presses a box, and brings the box of the keyboard into view: $name', async ({ theme, size }) => on([theme, size], async (page) => {
    const map = await page.evaluate(() => {
      const [frame, svg] = [document.querySelector('.vzf-net-scroll')!, document.querySelector('svg.vzf-net-picture')!];
      const [f, s] = [frame.getBoundingClientRect(), svg.getBoundingClientRect()], [, , w, h] = svg.getAttribute('viewBox')!.split(' ').map(Number);
      const across = frame.scrollWidth > frame.clientWidth, down = frame.scrollHeight > frame.clientHeight;
      // the middle of what is in the frame, and of the frame
      return { scale: [s.width / w!, s.height / h!], across, down, off: [s.left + s.width / 2 - f.left - f.width / 2, s.top + s.height / 2 - f.top - f.height / 2] };
    });
    expect(map.scale).toEqual([1, 1]);
    expect([map.across, map.down]).toEqual(size.width === 420 ? [true, true] : [false, false]);
    if (!map.across) for (const off of map.off) expect(Math.abs(off)).toBeLessThanOrEqual(1);

    await page.locator('[data-node="starter"]').click();
    expect(await last(page)).toEqual({ address: 'recipe~items', emission: { rawValue: 'starter', encoding: { kind: 'point', field: 'item' } } });
    await page.locator('[data-node="starter"] .vzf-net-box.vzf-selected').waitFor();
    expect(await page.locator('.vzf-net-ring').count()).toBe(0);

    await page.locator('select').focus();
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement!.getAttribute('role'))).toBe('application');
    for (const key of ['End', 'Home', 'End', 'ArrowUp', 'ArrowUp', 'ArrowUp']) {
      await page.keyboard.press(key);
      const cut = await page.evaluate(() => {
        const ring = document.querySelector('.vzf-net-ring')!.getBoundingClientRect(), frame = document.querySelector('.vzf-net-scroll')!.getBoundingClientRect();
        return Math.min(ring.left - frame.left, frame.right - ring.right, ring.top - frame.top, frame.bottom - ring.bottom);
      });
      if (await page.locator('.vzf-net-nodes .vzf-net-ring').count()) expect(cut, key).toBeGreaterThan(0);
    }
    // the frame wears the focus of the chart, and the chart is one tab stop
    expect(await page.locator('.vzf-net-scroll').evaluate((frame) => getComputedStyle(frame).outlineStyle)).toBe('solid');
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  }));

  it.each(CASES)('keeps every letter in its box, whatever spacing the page has, and fades what is not reached: $name', async ({ theme, size }) => on([theme, size], async (page) => {
    const outside = () => page.evaluate(() => [...document.querySelectorAll('.vzf-net-box')].flatMap((box) => {
      const ground = box.querySelector('.vzf-net-box-ground')!.getBoundingClientRect();
      const texts = [...box.querySelectorAll('text')].filter((text) => { const at = text.getBoundingClientRect(); return at.left < ground.left || at.right > ground.right || at.top < ground.top || at.bottom > ground.bottom; });
      const pill = box.querySelector('.vzf-net-box-pill')?.getBoundingClientRect(), name = box.querySelector('.vzf-net-box-name')!.getBoundingClientRect();
      return [...texts.map((text) => text.textContent), ...(pill && name.right > pill.left ? ['the name reaches the badge'] : [])];
    }));
    expect(await outside()).toEqual([]);
    expect(await page.locator('.vzf-net-box text').first().evaluate((text) => [getComputedStyle(text).letterSpacing, getComputedStyle(text).wordSpacing])).toEqual(['normal', '0px']);

    await page.locator('[data-node="starter"]').click({ modifiers: ['Alt'] });
    await page.locator('[data-node="salt"] .vzf-dim').waitFor();
    await page.waitForTimeout(250); // the fade takes 150 ms
    const seen = (name: string) => page.locator(`[data-node="${name}"] .vzf-net-body`).evaluate((body) => Number(getComputedStyle(body).opacity));
    expect(await seen('salt')).toBeLessThan(0.5);
    expect(await seen('dough')).toBe(1);
  }));

  it.each(['transform: scale(.5); transform-origin: 0 0', 'transform: scale(2); transform-origin: 0 0', 'zoom: .5', 'zoom: 2'])('opens, follows the keyboard and says what is scrolled out in a part of the page with %s', async (style) => {
    const seen: Record<string, Awaited<ReturnType<typeof inside>>>[] = [], asked: (readonly (true | string)[])[] = [];
    for (const css of ['', style]) {
      await on(['light', SIZES[1], 'far'], async (page) => {
        const opened = await inside(page);
        await page.locator('svg.vzf-net-picture').focus();
        await page.keyboard.press('Home');
        await page.keyboard.press('End');
        const end = await inside(page);
        expect(end.least, css).toBeGreaterThan(5);
        await page.keyboard.press('Home');
        seen.push({ opened, end, home: await inside(page) });
        asked.push(await page.evaluate(() => shop.asked()));
      }, css);
    }
    expect(new Set(asked[0])).toEqual(new Set([true, 'scrolled-out']));
    expect(asked[1]).toEqual(asked[0]);
    const [plain, scaled] = seen;
    expect(plain!['opened']!.left).toBeGreaterThan(900);
    expect(scaled!['opened']!.scale).toBeCloseTo(/2/.test(style) ? 2 : .5, 2);
    // the same map at the same place, but for the rounding of a scroll offset
    for (const step of ['opened', 'end', 'home']) for (const side of ['left', 'top'] as const) expect(Math.abs(scaled![step]![side] - plain![step]![side]), `${step} ${side}`).toBeLessThanOrEqual(2);
  });

  it('opens where the keyboard begins when its tab opens, and keeps the box of the keyboard in a page that gets narrower', async () => on(['light', SIZES[1], 'far'], async (page) => {
    const style = (text: string) => page.evaluate(async (css) => { document.querySelector('main')!.style.cssText = css; await new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }); }, text);
    await style('width: 420px');
    const open = await inside(page);
    expect(open.least).toBeGreaterThan(0);
    expect(open.left).toBeGreaterThan(900);
    await page.locator('svg.vzf-net-picture').focus();
    await page.keyboard.press('Home');
    const before = await inside(page);
    // to the box, its ring and the room around it on the left, and less than that on the right
    await style(`width: ${Math.floor(420 - before.room[1]! - 40)}px`);
    const narrow = await inside(page);
    expect(narrow.room[1]!).toBeGreaterThan(5);
    expect(narrow.room[1]!).toBeLessThan(12);
    await page.evaluate(() => { document.querySelector('.vzf-net-scroll')!.scrollLeft = 0; document.querySelector('.vzf-net-scroll')!.scrollTop = 900; });
    await style('width: 200px');
    expect(await inside(page)).toMatchObject({ left: 0 });
  }, 'display: none'));

  it('writes every sentence of a chart in the ink of the system where colours are forced', async () => on(['dark', SIZES[0]], async (page) => {
    await page.emulateMedia({ forcedColors: 'active' });
    const inks = await page.evaluate(() => {
      const probe = document.body.appendChild(document.createElement('i'));
      probe.style.color = 'CanvasText';
      const ink = getComputedStyle(probe).color, svg = document.querySelector('svg.vzf-net-picture')!;
      return ['group-note', 'zero-note', 'outside-note', 'excluded-note', 'undated-note', 'crowded-note', 'drawing-note', 'draw-note', 'tick vzf-legend-note', 'date-order-notes'].filter((name) => {
        const text = svg.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'text'));
        text.setAttribute('class', `vzf-${name}`);
        return getComputedStyle(text).fill !== ink;
      });
    });
    expect(inks).toEqual([]);
  }));

  it('takes the system colours where they are forced, with dashes around a box that is left out', async () => on(['dark', SIZES[0]], async (page) => {
    await page.evaluate(async () => {
      const { session, settle } = (window as unknown as Bakery).bakery;
      await settle(() => session.dispatch({ verb: 'select', viewId: 'recipe~items', field: 'item', values: ['dough'], exclude: true, cause: { requestedBy: 'user', computedBy: 'user', intent: 'leave the dough out' } } as never));
    });
    await page.locator('[data-node="dough"] .vzf-excluded').waitFor();
    await page.emulateMedia({ forcedColors: 'active' });
    const look = (at: string) => page.locator(at).first().evaluate((mark) => {
      const system = (name: string) => { const probe = document.body.appendChild(document.createElement('i')); probe.style.color = name; return getComputedStyle(probe).color; };
      const named = (color: string) => ['CanvasText', 'Highlight', 'Canvas'].find((name) => system(name) === color) ?? color;
      const { stroke, fill, strokeDasharray } = getComputedStyle(mark);
      return { stroke: named(stroke), fill: named(fill), dashes: strokeDasharray };
    });
    expect(await look('[data-node="dough"] .vzf-net-box-ground')).toEqual({ stroke: 'Highlight', fill: 'Canvas', dashes: '2px, 2px' });
    expect(await look('[data-node="flour"] .vzf-net-box-ground')).toEqual({ stroke: 'CanvasText', fill: 'Canvas', dashes: 'none' });
    expect(await look('[data-node="flour"] text')).toMatchObject({ fill: 'CanvasText' });
    expect(await look('[data-node="flour"] .vzf-net-box-sign')).toMatchObject({ fill: 'CanvasText' });
    await page.locator('[data-node="bread"]').click();
    await page.locator('[data-node="bread"] .vzf-net-box.vzf-selected').waitFor();
    expect(await look('[data-node="bread"] .vzf-net-box-ground')).toEqual({ stroke: 'Highlight', fill: 'Canvas', dashes: 'none' });
    await page.locator('select').focus();
    await page.keyboard.press('Tab');
    expect(await look('.vzf-net-ring')).toMatchObject({ stroke: 'Highlight' });
  }));
});
