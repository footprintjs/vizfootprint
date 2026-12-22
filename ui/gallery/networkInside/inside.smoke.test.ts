// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium, type Browser, type Page } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type * as Fixture from './page.fixture.js';

declare const shop: typeof Fixture;
type Opened = { readonly opened: Awaited<ReturnType<typeof Fixture.open>> };
const chrome = process.env['VZF_CHROME'];
const css = readFileSync(new URL('../../src/styles.css', import.meta.url), 'utf8');
/** A folder for one picture of each step, to be looked at by a person. Nothing is written without it. */
const pictures = process.env['VZF_SHOTS'];
const [DESK, PHONE] = [{ width: 900, height: 620 }, { width: 340, height: 420 }];
const CASES = [
  ['light', DESK, 1], ['light', PHONE, 1], ['dark', DESK, 1], ['dark', PHONE, 1], ['forced', DESK, 1], ['forced', PHONE, 1], ['light', DESK, 2], ['dark', PHONE, 2],
] as const;

/** What a person could not read, reach or tell apart now. */
function faults(): string[] {
  const found: string[] = [], box = (el: Element) => el.getBoundingClientRect();
  const canvas = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })!;
  const light = (color: string) => {
    canvas.fillStyle = color;
    canvas.fillRect(0, 0, 1, 1);
    const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((n) => (n / 255 <= 0.04045 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ground = light(getComputedStyle(document.body).backgroundColor);
  if (document.documentElement.scrollWidth > innerWidth) found.push('the page scrolls sideways');
  const frame = document.querySelector('.vzf-net-scroll')!, path = document.querySelector('.vzf-net-maps nav')!;
  if (box(path).bottom > box(frame).top + 1) found.push('the path stands over the map');
  if (box(frame).bottom > box(document.querySelector('.vzf-net-maps')!).bottom + 1) found.push('the map leaves its chart');
  if (box(document.querySelector('.vzf-net-below')!).top < box(frame).bottom - 1) found.push('the legend stands over the map');
  if (box(document.querySelector('.vzf-net-below')!).bottom > box(document.querySelector('.vzf-net-maps')!).bottom + 1) found.push('the legend leaves the chart');
  if (box(document.querySelector('.vzf-net-maps')!).bottom > box(document.querySelector('ul')!).top + 1) found.push('the chart stands over the list');
  for (const step of path.querySelectorAll('button')) {
    const { left, right, width, height } = box(step), ink = light(getComputedStyle(step).color);
    if (left < 0 || right > innerWidth) found.push(`"${step.textContent}" leaves the page`);
    if (width < 24 || height < 24) found.push(`"${step.textContent}" is too small to press`);
    if ((Math.max(ink, ground) + 0.05) / (Math.min(ink, ground) + 0.05) < 4.5) found.push(`"${step.textContent}" is hard to read`);
  }
  const grounds = [...document.querySelectorAll('.vzf-net-box-ground')].map((mark) => [mark.closest('[data-node]')!, box(mark)] as const);
  for (const [mark, at] of grounds) {
    for (const text of mark.querySelectorAll('text')) { const own = box(text); if (own.left < at.left || own.right > at.right || own.top < at.top - 1 || own.bottom > at.bottom + 1) found.push(`"${text.textContent}" leaves its box`); }
    for (const [other, there] of grounds) if (mark !== other && at.left < there.right && there.left < at.right && at.top < there.bottom && there.top < at.bottom) found.push(`${mark.getAttribute('data-node')} stands over ${other.getAttribute('data-node')}`);
  }
  // a line for several kinds is seen as two, on the map as in the legend: what is drawn between them can be told from them
  for (const gap of document.querySelectorAll('.vzf-net-gap')) {
    const [between, line] = [gap, gap.previousElementSibling!].map((mark) => light(getComputedStyle(mark).stroke)) as [number, number];
    if ((Math.max(between, line) + 0.05) / (Math.min(between, line) + 0.05) < 4.5) found.push('a double line is seen as one');
  }
  if (grounds.length && !grounds.some(([, at]) => at.right > box(frame).left && at.left < box(frame).right && at.bottom > box(frame).top && at.top < box(frame).bottom)) found.push('no box can be seen');
  return found;
}

describe.skipIf(chrome !== undefined && !existsSync(chrome))('going inside a box, in a browser', () => {
  let browser: Browser, script: string;
  beforeAll(async () => {
    const bundle = await build({ entryPoints: [fileURLToPath(new URL('./page.fixture.tsx', import.meta.url))],
      bundle: true, write: false, logLevel: 'error', format: 'iife', globalName: 'shop', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"development"' } });
    script = bundle.outputFiles[0]!.text;
    browser = await chromium.launch({ executablePath: chrome });
  }, 120_000);
  afterAll(async () => { await browser?.close(); }, 120_000);

  it.each(CASES)('is walked with the pointer and with keys alone: %s, %o, text times %i', async (look, size, text) => {
    const page: Page = await browser.newPage({ viewport: { width: size.width + 20, height: 900 }, colorScheme: look === 'light' ? 'light' : 'dark', forcedColors: look === 'forced' ? 'active' : 'none' });
    const said: string[] = [];
    page.on('pageerror', (error) => said.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') said.push(message.text()); });
    try {
      await page.setContent(`<style>body{margin:10px}ul{margin:0}${css}</style><main></main>`);
      await page.addScriptTag({ content: script });
      await page.evaluate(async ([t, s, x]) => { Object.assign(window, { opened: await shop.open(t, s, x) }); }, [look === 'light' ? 'light' : 'dark', size, text] as const);
      const steps = () => page.locator('.vzf-net-maps nav button').allTextContents();
      const marks = () => page.locator('[data-node]').evaluateAll((all) => all.map((mark) => mark.getAttribute('data-node')));
      const list = () => page.locator('ul li').allTextContents();
      const until = <T>(read: () => T) => expect.poll(read, { timeout: 15_000 });
      let shots = 0;
      const ok = async (names: readonly string[], all: readonly string[], rows: readonly string[]) => {
        await until(steps).toEqual(names);
        await until(marks).toEqual(all);
        await until(list).toEqual(rows);
        expect(await page.evaluate(faults), names.join(' / ')).toEqual([]);
        if (pictures) await page.screenshot({ path: `${pictures}/${look}-${size.width}-x${text}-${++shots}.png` });
      };
      /** A press by the pointer where a person would aim: the frame is scrolled to the mark first, as a person does. */
      const press = async (id: string) => {
        const mark = page.locator(`[data-node="${id}"] .vzf-net-box-ground`);
        await mark.evaluate((ground) => {
          const frame = ground.closest('.vzf-net-scroll')!, [f, g] = [frame.getBoundingClientRect(), ground.getBoundingClientRect()];
          frame.scrollLeft += g.left + g.width / 2 - f.left - f.width / 2;
          frame.scrollTop += g.top + g.height / 2 - f.top - f.height / 2;
        });
        const { x, y, width, height } = (await mark.boundingBox())!;
        await page.mouse.click(x + width / 2, y + height / 2);
      };
      const everything = ['f1 oven', 'f2 oven', 'f3 till', 'f4 shelf', 'f5 mixer'], back = ['f1 oven', 'f2 oven', 'f4 shelf', 'f5 mixer'], bakery = ['f1 oven', 'f2 oven', 'f5 mixer'];
      const first = ['front', 'back', 'cellar', 'van'];

      await ok(['All'], first, everything);
      expect(await page.evaluate(() => document.querySelector('.vzf-net-maps')!.getBoundingClientRect().height)).toBe(size.height);
      expect([await page.locator('.vzf-net-links .vzf-net-gap').count(), await page.locator('.vzf-net-below .vzf-net-gap').count()]).toEqual([1, 1]);
      await press('back');
      await ok(['All', 'Back of house'], ['bakery', 'store', 'front', 'van'], back);
      await page.waitForTimeout(600); // a second press within half a second would be a double click
      await press('bakery');
      await ok(['All', 'Back of house', 'Bakery'], ['oven', 'mixer', 'table', 'front', 'store'], bakery);
      await page.getByRole('button', { name: 'All' }).click();
      await ok(['All'], first, everything);

      // the same with keys alone, from the step the focus is on: Tab goes into the drawing
      await page.locator('svg.vzf-net-picture').focus();
      const ringed = () => page.evaluate(() => document.querySelector('.vzf-net-ring')?.closest('[data-node]')?.getAttribute('data-node'));
      const seen = async (id: string) => {
        await until(ringed).toBe(id);
        const cut = await page.evaluate(() => {
          const [ring, frame] = [document.querySelector('.vzf-net-ring')!, document.querySelector('.vzf-net-scroll')!].map((el) => el.getBoundingClientRect()) as [DOMRect, DOMRect];
          return { left: ring.left - frame.left, top: ring.top - frame.top, right: frame.right - ring.right, bottom: frame.bottom - ring.bottom, wide: ring.width > frame.width };
        });
        for (const side of cut.wide ? ['left', 'top'] as const : ['left', 'top', 'right', 'bottom'] as const) expect(cut[side], `${id}, ${side}`).toBeGreaterThanOrEqual(0);
      };
      for (let tries = 0; await ringed() !== 'back' && tries < 8; tries += 1) await page.keyboard.press('ArrowRight');
      await seen('back');
      await page.keyboard.press('Enter');
      await ok(['All', 'Back of house'], ['bakery', 'store', 'front', 'van'], back);
      await seen('bakery');
      await page.keyboard.press('Enter');
      await ok(['All', 'Back of house', 'Bakery'], ['oven', 'mixer', 'table', 'front', 'store'], bakery);
      await seen('oven');
      await page.keyboard.press('Enter');
      await until(list).toEqual(['f1 oven', 'f2 oven']);
      await page.keyboard.press('Alt+ArrowUp');
      await ok(['All', 'Back of house'], ['bakery', 'store', 'front', 'van'], back);
      await seen('bakery');
      await page.keyboard.press('Alt+ArrowUp');
      await ok(['All'], first, everything);
      await seen('back');

      if (look === 'forced') {
        const inks = await page.evaluate(() => {
          const system = (name: string) => { const probe = document.body.appendChild(document.createElement('i')); probe.style.color = name; const { color } = getComputedStyle(probe); probe.remove(); return color; };
          const of = (at: string) => getComputedStyle(document.querySelector(at)!);
          return [of('.vzf-net-box-ground').stroke === system('CanvasText'), of('.vzf-net-box-sides').stroke === system('CanvasText'), of('.vzf-net-ring').stroke === system('Highlight'), of('.vzf-net-gap').stroke === system('Canvas')];
        });
        expect(inks).toEqual([true, true, true, true]);
      }
      // a double click opens a box, and marks no text on the map that then lies under the pointer
      if (text === 1) {
        await page.waitForTimeout(600);
        const { x, y, width, height } = (await page.locator('[data-node="back"] .vzf-net-box-ground').boundingBox())!;
        await page.mouse.dblclick(x + width / 2, y + height / 2);
        await ok(['All', 'Back of house'], ['bakery', 'store', 'front', 'van'], back);
        expect(await page.evaluate(() => getSelection()!.toString())).toBe('');
        await page.getByRole('button', { name: 'All' }).click();
        await ok(['All'], first, everything);
      }
      // a flat network keeps its text to be selected
      expect(await page.evaluate(() => {
        const map = document.querySelector('.vzf-net-maps')!, flat = map.parentElement!.appendChild(map.querySelector('.vzf-net-scroll')!.cloneNode(true)) as Element;
        const of = (at: Element) => getComputedStyle(at.querySelector('.vzf-net-picture')!).userSelect;
        const both = [of(map), of(flat)];
        flat.remove();
        return both;
      })).toEqual(['none', 'auto']);
      // a kind picked in the legend marks the line that stands for one of its edges: heavier, in another ink, and still seen as two
      const lines = () => page.evaluate(() => ['.vzf-net-double', '.vzf-net-kind:not(.vzf-net-double)'].map((which) => {
        const line = document.querySelector(`.vzf-net-links ${which}`)!, { color, strokeWidth } = getComputedStyle(line);
        return { selected: line.classList.contains('vzf-selected'), color, wide: parseFloat(strokeWidth) };
      }));
      const phone = page.locator('.vzf-net-kinds [role="button"]', { hasText: 'By phone' }), [before] = await lines();
      await phone.click();
      await until(async () => (await lines()).map(({ selected }) => selected)).toEqual([true, false]);
      const [marked, other] = await lines();
      expect([marked!.wide > before!.wide, marked!.color !== other!.color, before!.color === other!.color]).toEqual([true, true, true]);
      expect(await page.evaluate(faults)).toEqual([]);
      if (pictures) await page.screenshot({ path: `${pictures}/${look}-${size.width}-x${text}-kind.png` });
      await phone.click();
      await until(async () => (await lines())[0]).toEqual(before);
      // one act of the record for each step, by the pointer and by keys
      expect(await page.evaluate(() => (window as unknown as Opened).opened.acts())).toEqual([
        ['area', 'back'], ['dept', 'bakery'], ['dept', null], ['area', 'back'], ['dept', 'bakery'], ['place', 'oven'], ['area', 'back'], ['area', null],
        ...(text === 1 ? [['area', 'back'], ['area', null]] : []), ['how', 'phone'], ['how', null],
      ]);
      expect(said).toEqual([]);
    } finally { await page.close(); }
  }, 90_000);

  it('keeps a quarter of a small chart for the map when the legend is long, and the chart grows', async () => {
    const page = await browser.newPage({ viewport: { width: 340, height: 900 } });
    try {
      await page.setContent(`<style>body{margin:10px}ul{margin:0}${css}</style><main></main>`);
      await page.addScriptTag({ content: script });
      for (const [text, kinds] of [[1, 34], [2, 20], [2, 34]] as const) {
        await page.evaluate(async ([t, n]) => { document.querySelector('main')!.replaceChildren(); await shop.open('light', { width: 320, height: 420 }, t, n); }, [text, kinds] as const);
        await expect.poll(() => page.evaluate(faults), { timeout: 15_000 }).toEqual([]);
        const [map, chart] = await page.evaluate(() => ['.vzf-net-scroll', '.vzf-net-maps'].map((at) => document.querySelector(at)!.getBoundingClientRect().height)) as [number, number];
        expect([text, kinds, map >= 105, chart >= 420, map > 105 || chart > 420]).toEqual([text, kinds, true, true, true]);
        if (pictures) await page.screenshot({ path: `${pictures}/legend-x${text}-${kinds}.png` });
      }
    } finally { await page.close(); }
  }, 60_000);
});
