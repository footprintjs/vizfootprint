// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';

declare const regions: typeof import('./board.test.fixture.js');

it('reopens a regional finding at its original year and refuses stale, missing or withdrawn evidence', async () => {
  const bundle = await build({
    entryPoints: [fileURLToPath(new URL('./board.test.fixture.tsx', import.meta.url))],
    alias: { vizfootprint: fileURLToPath(new URL('../../../../src', import.meta.url)) },
    bundle: true, write: false, format: 'iife', globalName: 'regions', jsx: 'automatic',
    external: ['@duckdb/duckdb-wasm'], logOverride: { 'empty-import-meta': 'silent' },
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  const browser = await chromium.launch({ executablePath: process.env['VZF_CHROME'] });
  try {
    const page = await browser.newPage();
    // Ordered history uses Web Crypto. Provide a secure origin, entirely in memory.
    await page.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<main class="vzf"></main>' }));
    await page.goto('https://synthetic-regions.test/');
    await page.addStyleTag({ content: readFileSync(new URL('../../styles.css', import.meta.url), 'utf8') });
    await page.addScriptTag({ content: bundle.outputFiles[0]!.text });
    const year = page.getByRole('slider', { name: 'Year' });
    const refresh = () => page.evaluate(() => regions.refresh());
    const picture = () => page.evaluate(() => regions.measure());
    const show = () => page.evaluate(() => regions.show());
    const stale = { result: { ok: false, reason: 'refresh_context' }, hit: undefined };
    const shown = { ok: true, display: 'shown' };
    const selected = ['North', 4, 'selected'];
    const west = ['West', 9, 'none'];
    const first = { titles: ['map', 'bars'], marks: [selected, west, selected, west] };

    expect(await page.evaluate(() => regions.start())).toEqual({ steps: 1, year: 2024, trend: 3 });
    await page.getByRole('button', { name: 'North · 4 sites' }).click();
    expect(await refresh()).toEqual({ steps: 2, year: 2024, trend: 3 });
    const picked = await page.evaluate(() => regions.cursor());
    const note = await page.evaluate(() => regions.bookmark('North'));
    expect(await picture()).toEqual(first);
    expect(await show()).toMatchObject({ result: shown, hit: 'North' });
    await year.press('ArrowRight');
    expect(await page.evaluate(() => regions.steps())).toBe(3);
    expect(await year.getAttribute('aria-valuetext')).toBe('2025 (preview)');
    await year.press('Enter');
    expect(await refresh()).toEqual({ steps: 4, year: 2025, trend: 3 });
    expect(await show()).toMatchObject(stale);
    expect((await picture()).marks).toEqual([['North', 8, 'selected'], ['North', 8, 'selected']]);

    // West still has a shape. Its absent row is neither a measured zero nor a citable point.
    await page.getByRole('button', { name: 'West · no sites' }).press('Enter');
    expect((await refresh()).steps).toBe(5);
    const missing = await page.evaluate(() => regions.bookmark('West'));
    expect((await picture()).marks).toEqual([['North', 8, 'none'], ['North', 8, 'none']]);
    const removed = { steps: 7, year: 2025, trend: 3 };
    expect(await page.evaluate(() => regions.remove())).toEqual(removed);
    expect(await show()).toMatchObject(stale);
    expect(await page.evaluate(() => regions.restore())).toEqual(removed);
    const head = await page.evaluate(() => regions.cursor());
    const read = (id: string) => page.evaluate(key => regions.read(key), id);
    expect(await read(note)).toMatchObject({ ok: false, reason: 'not-authorized' });
    await page.evaluate(() => regions.permitMap());
    expect(await read(note)).toMatchObject({ ok: true, commitId: picked, viewId: 'map', rowIds: ['n24'] });
    expect(await read(missing)).toMatchObject({ ok: false, reason: 'missing', rejected: 'The cited point has no row.' });
    expect(await page.evaluate(() => regions.cursor())).toBe(head);
    expect(await picture()).toEqual({ titles: ['bars'], marks: [['North', 8, 'none']] });

    // Only an explicit seek restores the old dashboard. A new turn must issue new targets.
    const history = page.getByRole('slider', { name: 'Step in view' });
    expect(await history.getAttribute('aria-valuenow')).toBe('7');
    await history.locator(`[data-commit="${note}"]`).click();
    expect(await refresh()).toEqual({ steps: 7, year: 2024, trend: 3 });
    expect(await history.getAttribute('aria-valuenow')).toBe('3');
    expect(await show()).toMatchObject(stale);
    expect(await year.getAttribute('aria-valuetext')).toBe('2024');
    expect(await picture()).toEqual(first);
    expect(await show()).toMatchObject({ result: shown, hit: 'North' });
    await year.press('ArrowRight');
    expect(await year.getAttribute('aria-valuetext')).toBe('2025 (preview)');
    await page.evaluate(() => regions.withdraw());
    await year.press('Enter');
    expect(await refresh()).toEqual({ steps: 7, year: 2024, trend: 3 });
    expect(await year.getAttribute('aria-valuetext')).toBe('2024');
    expect(await show()).toMatchObject(stale);
    expect(await read(note)).toMatchObject({ ok: false, reason: 'not-authorized' });
    expect(await picture()).toEqual({ titles: ['bars'], marks: [selected, west] });
    expect(await show()).toMatchObject({ result: shown, hit: 'select North (4)' });
    expect(await page.evaluate(() => [regions.steps(), regions.cursor()])).toEqual([7, note]);
  } finally {
    await browser.close();
  }
});
