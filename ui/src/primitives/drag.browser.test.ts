// @vitest-environment node
/**
 * A REAL FINGER AND A REAL MOUSE ON WHAT READS A DRAG, in a browser that scrolls and selects text.
 *
 *   a finger   which drags the page keeps and which the chart reads (`data-vzf-drag`, the stylesheet's
 *              `touch-action`); a drag the page takes over selects nothing and clears nothing
 *   a mouse    a drag the chart reads selects no text, so the browser does not take the next one as a drag
 *              of its own (`./takeDrag.ts`); a button other than the first draws nothing
 *
 * The attribute itself is pinned chart by chart in `../charts/fingerDrag.test.tsx`.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium, type BrowserContextOptions } from 'playwright-core';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

declare const landed: { readonly rawValue: unknown }[];
declare const cameras: { readonly x: number; readonly y: number; readonly zoom: number }[];

type Point = { readonly x: number; readonly y: number };
let browser: Awaited<ReturnType<typeof chromium.launch>>;
let page: Awaited<ReturnType<typeof browser.newPage>>;
let bundle: string;

beforeAll(async () => {
  const built = await build({
    stdin: {
      loader: 'tsx', resolveDir: fileURLToPath(new URL('.', import.meta.url)),
      contents: `
        import { createRoot } from 'react-dom/client';
        import { flushSync } from 'react-dom';
        import { useState } from 'react';
        import { buildDashboard } from 'vizfootprint/def';
        import { createSessionView, sessionSource } from '../adapter/sessionView.js';
        import { GeoMap } from '../geo/GeoMap.js';
        import { VizBar } from '../charts/VizBar.js';
        import { VizHistogram } from '../charts/VizHistogram.js';
        import { VizLine } from '../charts/VizLine.js';
        import { VizScatter } from '../charts/VizScatter.js';
        import { RawBar } from '../time/rawBar.test.helper.js';
        window.landed = [];
        const land = (emission) => { landed.push(emission); };
        const size = { width: 300, height: 200 };
        const dots = [1, 2, 3].map((n) => ({ id: String(n), x: n, y: n }));
        // a line that draws the range the host holds, as a session's view does
        function Held() {
          const [range, setRange] = useState([2, 4]);
          const clauses = new Map(range === null ? [] : [['line', { clauseId: 'line', kind: 'interval', field: 'at', value: range }]]);
          return <VizLine viewId="line" dateField="at" data={[1, 2, 3, 4, 5].map((at) => ({ at, value: at }))} {...size}
            selection={{ resolve: 'crossfilter', selfClauseId: 'line', clauses }}
            onEmit={(emission) => { land(emission); setRange(emission.rawValue); }} />;
        }
        // nine recorded steps, the last in view
        const commits = Array.from({ length: 9 }, (_, i) => ({ id: String(i + 1), parent: i ? String(i) : null, viewId: 'v', kind: 'point', field: 'x', value: i, actor: 'user', label: 'step' }));
        function Steps() {
          const [cursor, setCursor] = useState('9');
          return <RawBar commits={commits} head="9" cursor={cursor} viewingPast={cursor !== '9'} onSeek={setCursor} onReturnToNow={() => setCursor('9')} />;
        }
        const names = ['West', 'Middle', 'East'];
        const geo = { type: 'FeatureCollection', features: names.map((name, x) => ({
          type: 'Feature', properties: { name },
          geometry: { type: 'Polygon', coordinates: [[[x, 0], [x, 2], [x + 1, 2], [x + 1, 0], [x, 0]]] },
        })) };
        const rows = names.map((region, i) => ({ region, value: i + 1 }));
        const session = buildDashboard({
          meta: { title: 'Map' }, data: { t: { rows, key: 'region' } }, defaultTable: 't',
          actors: { map: { actor: 'user' } },
          encodings: [{ viewId: 'map', chartKind: 'map', channels: ['region'], initial: { region: 'region' } }],
        }).createSession();
        const view = createSessionView(sessionSource(session), { as: 'user' });
        // where each recorded move left the map
        window.cameras = [];
        view.subscribe(() => {
          const wire = view.getState().layouts?.['map:map']?.camera;
          if (wire === undefined) return;
          const [, x, y, zoom] = JSON.parse(wire), last = cameras.at(-1);
          if (last?.x !== x || last.y !== y || last.zoom !== zoom) cameras.push({ x, y, zoom });
        });
        (async () => {
          await view.refresh();
          flushSync(() => createRoot(document.querySelector('main')).render(<>
            <p id="words">A sentence beside the charts</p>
            <section id="line"><Held /></section>
            <section id="bar"><VizBar data={['a', 'b', 'c'].map((category, i) => ({ category, count: i + 1 }))} {...size} onEmit={land} /></section>
            <section id="box"><VizScatter brushAxis="xy" data={dots} {...size} onEmit={land} /></section>
            <section id="zoom"><VizScatter data={dots} {...size} window={{ x: [1.5, 2.5] }} onWindow={(rawValue) => land({ rawValue })} /></section>
            <section id="both"><VizScatter data={dots} {...size} onEmit={land} onWindow={(window) => land({ rawValue: { window } })} /></section>
            <section id="shown"><VizHistogram data={[{ x0: 0, x1: 1, count: 2 }, { x0: 1, x1: 2, count: 3 }]} {...size} /></section>
            <section id="map"><GeoMap view={view} viewId="map" geo={geo} data={rows} regionField="region" {...size} /></section>
            <section id="steps"><Steps /></section>
            <div style={{ height: 2000 }} />
          </>));
          window.drawn = true;
        })();
      `,
    },
    bundle: true, write: false, format: 'iife', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' },
  });
  bundle = built.outputFiles[0]!.text;
  browser = await chromium.launch({ executablePath: process.env['VZF_CHROME'] });
});
afterAll(() => browser?.close());

async function open(options: BrowserContextOptions): Promise<void> {
  await page?.close();
  page = await browser.newPage(options);
  await page.setContent('<meta name="viewport" content="width=device-width"><main class="vzf"></main>');
  await page.addStyleTag({ content: readFileSync(new URL('../styles.css', import.meta.url), 'utf8') });
  await page.addScriptTag({ content: bundle });
  await page.waitForFunction('window.drawn');
}

/** What the charts landed so far. */
const ranges = (): Promise<unknown[]> => page.evaluate(() => landed.map((emission) => emission.rawValue));

/** A chart's box on the screen. */
async function boxOf(chart: string): Promise<{ x: number; y: number; width: number; height: number }> {
  const svg = page.locator(`#${chart} svg.vzf-chart`);
  await svg.scrollIntoViewIfNeeded();
  return (await svg.boundingBox())!;
}

describe('a finger', () => {
  beforeEach(() => open({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 480 } }));

  /** Fingers down, each moved along its own way, and lifted: through the browser's own input, so it may scroll. */
  async function touch(ways: readonly (readonly [Point, Point])[]): Promise<number> {
    const before = await page.evaluate(() => scrollY);
    const input = await page.context().newCDPSession(page);
    const at = (share: number): (Point & { id: number })[] => ways.map(([from, to], id) => ({ id, x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share }));
    await input.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
    for (let step = 1; step <= 10; step += 1) {
      await input.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(step / 10) });
      await page.waitForTimeout(16);
    }
    // the finger rests before it lifts, so the page is not thrown and stands still for the next one
    await page.waitForTimeout(150);
    await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(100);
    return Math.round(Math.abs(await page.evaluate(() => scrollY) - before));
  }

  /** One finger in the middle of a chart, moved by `by`. */
  async function drag(chart: string, by: Point): Promise<{ readonly scrolled: number; readonly landed: unknown[]; readonly band: string | null }> {
    const box = await boxOf(chart);
    const from = { x: box.x + box.width / 2 - by.x / 2, y: box.y + box.height / 2 - by.y / 2 };
    const scrolled = await touch([[from, { x: from.x + by.x, y: from.y + by.y }]]);
    const band = await page.evaluate((id) => document.querySelector(`#${id} rect.vzf-brush`)?.getAttribute('width') ?? null, chart);
    return { scrolled, landed: await ranges(), band };
  }

  const UP = { x: 0, y: -80 };
  const SIDEWAYS = { x: 120, y: 0 };

  it('that goes up over a line scrolls the page, and the range in force stays as it was', async () => {
    const band = await page.locator('#line rect.vzf-brush').getAttribute('width');
    const after = await drag('line', UP);
    expect(after.scrolled).toBeGreaterThan(40);
    expect(after).toMatchObject({ landed: [], band });
  });

  it('that goes sideways over a line selects a range, and the page stays', async () => {
    const after = await drag('line', SIDEWAYS);
    expect(after.scrolled).toBe(0);
    expect(after.landed).toHaveLength(1);
    expect(after.landed[0]).toEqual([expect.any(Number), expect.any(Number)]);
  });

  it('that goes up over a bar chart scrolls the page; sideways it selects the bars it crossed', async () => {
    const scrolled = await drag('bar', UP);
    expect(scrolled.scrolled).toBeGreaterThan(40);
    expect(scrolled.landed).toEqual([]);
    const crossed = await drag('bar', SIDEWAYS);
    expect(crossed.scrolled).toBe(0);
    expect(crossed.landed).toHaveLength(1);
  });

  it('draws a box both ways, so over it the page stays', async () => {
    const after = await drag('box', { x: 80, y: -80 });
    expect(after.scrolled).toBe(0);
    expect(after.landed).toHaveLength(1);
  });

  it('over a chart that only shows is the page’s', async () => {
    const after = await drag('shown', UP);
    expect(after.scrolled).toBeGreaterThan(40);
    expect(after.landed).toEqual([]);
  });

  it('over a map at its full view scrolls the page, as there is nothing to move; zoomed in, it moves the map', async () => {
    expect((await drag('map', UP)).scrolled).toBeGreaterThan(40);
    expect(await page.evaluate(() => cameras)).toEqual([]);
    await page.getByRole('button', { name: 'Zoom in' }).tap();
    await page.waitForFunction(() => cameras.length === 1);
    expect((await drag('map', UP)).scrolled).toBe(0);
    const [zoomed, moved] = await page.evaluate(() => cameras);
    expect(moved).toMatchObject({ zoom: zoomed!.zoom, x: zoomed!.x });
    expect(moved!.y).toBeGreaterThan(zoomed!.y);
  });

  /** Two fingers in the middle of a chart, moved apart across it. */
  async function apart(chart: string): Promise<number> {
    const box = await boxOf(chart);
    const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const way = (side: number): readonly [Point, Point] => [{ ...middle, x: middle.x + side * 25 }, { ...middle, x: middle.x + side * 75 }];
    return touch([way(-1), way(1)]);
  }

  it('over a chart that only zooms scrolls the page; two of them zoom it, and the page stays', async () => {
    const one = await drag('zoom', UP);
    expect(one.scrolled).toBeGreaterThan(40);
    expect(one.landed).toEqual([]);
    expect(await apart('zoom')).toBe(0);
    const [window, ...more] = await ranges() as { readonly x: readonly [number, number] }[];
    expect(more).toEqual([]);
    expect(window!.x[1] - window!.x[0]).toBeLessThan(0.5);
  });

  it('and a second one zoom a chart that also draws a range: no range is selected, and the page stays', async () => {
    expect(await apart('both')).toBe(0);
    expect(await ranges()).toEqual([{ window: { x: [expect.any(Number), expect.any(Number)], y: [expect.any(Number), expect.any(Number)] } }]);
  });

  it('and a second one zoom a map at its full view, and the page stays', async () => {
    expect(await apart('map')).toBe(0);
    const taken = await page.evaluate(() => cameras);
    expect(taken).toHaveLength(1);
    expect(taken[0]!.zoom).toBeGreaterThan(1.5);
  });
});

describe('a mouse', () => {
  beforeEach(() => open({ viewport: { width: 640, height: 900 } }));

  type Button = 'left' | 'right' | 'middle';
  /** A drag over a chart between two shares of its width, held still for a moment first: a Mac's browser waits 150 ms before it takes a press on selected text as its own drag. */
  async function drag(chart: string, from: number, to: number, button: Button = 'left'): Promise<void> {
    const box = await boxOf(chart);
    const at = (share: number): [number, number] => [box.x + box.width * share, box.y + box.height * (0.35 + share / 4)];
    await page.mouse.move(...at(from));
    await page.mouse.down({ button });
    await page.waitForTimeout(250);
    await page.mouse.move(...at(to), { steps: 8 });
    await page.mouse.up({ button });
    await page.waitForTimeout(50);
  }
  const selectedText = (): Promise<string> => page.evaluate(() => String(getSelection()));

  it.each(['line', 'bar', 'box'])('draws one range after another on a %s, and selects no text', async (chart) => {
    await drag(chart, 0.55, 0.9);
    expect(await selectedText()).toBe('');
    await drag(chart, 0.55, 0.9);
    const [first, second] = await ranges();
    expect(first).toBeTruthy();
    expect(second).toEqual(first);
    expect(await ranges()).toHaveLength(2);
  });

  it('moves a zoomed chart twice with Shift, and selects no text', async () => {
    await page.keyboard.down('Shift');
    await drag('zoom', 0.4, 0.6);
    await drag('zoom', 0.4, 0.6);
    await page.keyboard.up('Shift');
    expect(await ranges()).toHaveLength(2);
    expect(await selectedText()).toBe('');
  });

  it('moves a zoomed map twice, and selects no text', async () => {
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await page.waitForFunction(() => cameras.length === 1);
    await drag('map', 0.5, 0.45);
    await drag('map', 0.5, 0.45);
    await page.waitForFunction(() => cameras.length === 3);
    expect(await selectedText()).toBe('');
  });

  const selectPage = (): Promise<void> => page.evaluate(() => getSelection()!.selectAllChildren(document.body));

  it.each(['line', 'bar', 'box'])('draws its range on a %s when the whole page is selected', async (chart) => {
    await selectPage();
    await drag(chart, 0.55, 0.9);
    expect(await ranges()).toHaveLength(1);
  });

  it('moves a zoomed chart and a zoomed map when the whole page is selected', async () => {
    await selectPage();
    await page.keyboard.down('Shift');
    await drag('zoom', 0.4, 0.6);
    await page.keyboard.up('Shift');
    expect(await ranges()).toHaveLength(1);
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await page.waitForFunction(() => cameras.length === 1);
    await selectPage();
    await drag('map', 0.5, 0.45);
    await page.waitForFunction(() => cameras.length === 2);
  });

  it('follows the steps along the time bar when the whole page is selected', async () => {
    const rail = page.getByRole('slider', { name: 'Step in view' });
    await rail.scrollIntoViewIfNeeded();
    await selectPage();
    const box = (await rail.boundingBox())!;
    const at = (share: number): [number, number] => [box.x + box.width * share, box.y + box.height / 2];
    await page.mouse.move(...at(0.02));
    await page.mouse.down();
    await page.waitForTimeout(250);
    expect(await rail.getAttribute('aria-valuenow')).toBe('1');
    await page.mouse.move(...at(0.5), { steps: 8 });
    expect(await rail.getAttribute('aria-valuenow')).toBe('5');
    await page.mouse.up();
    await page.mouse.move(...at(0.9), { steps: 4 });
    expect(await rail.getAttribute('aria-valuenow')).toBe('5');
  });

  it('selects the page’s text as always once the drag has ended', async () => {
    await drag('line', 0.55, 0.9);
    const words = (await page.locator('#words').boundingBox())!;
    await page.mouse.move(words.x + 2, words.y + words.height / 2);
    await page.mouse.down();
    await page.mouse.move(words.x + 120, words.y + words.height / 2, { steps: 5 });
    await page.mouse.up();
    expect(await selectedText()).not.toBe('');
  });

  it.each(['line', 'bar', 'box'])('draws nothing and clears nothing on a %s with another button', async (chart) => {
    await drag(chart, 0.55, 0.9, 'right');
    await drag(chart, 0.55, 0.55, 'right');
    await drag(chart, 0.55, 0.9, 'middle');
    expect(await ranges()).toEqual([]);
  });
});
