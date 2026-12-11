// @vitest-environment node
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { chromium, type Browser } from 'playwright-core';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type * as Fixture from './bar.fixture.js';

declare const railFixture: typeof Fixture;
let script: string;
let browser: Browser;
beforeAll(async () => {
  const bundle = await build({ entryPoints: [fileURLToPath(new URL('./bar.fixture.tsx', import.meta.url))],
    bundle: true, write: false, format: 'iife', globalName: 'railFixture', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' } });
  script = bundle.outputFiles[0]!.text;
  browser = await chromium.launch({ executablePath: process.env['VZF_CHROME'] });
});
afterAll(async () => { await browser?.close(); });

it.each(['light', 'dark'] as const)('keeps the mobile rail usable and retries from the displayed step in %s', async mode => {
  const page = await browser.newPage({ viewport: { width: 320, height: 568 } });
  try {
    await page.setContent('<style>body{margin:0}</style><main></main>');
    await page.addStyleTag({path: fileURLToPath(new URL('../../src/styles.css', import.meta.url))});
    await page.addScriptTag({content: script});
    await page.evaluate(m => railFixture.mount(m), mode);
    const slider = page.getByRole('slider');
    await slider.waitFor();
    expect((await slider.boundingBox())!.width).toBeGreaterThanOrEqual(120);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    const menu = page.getByRole('button', {name: 'Dashboard menu'});
    const shots = process.env['VZF_TIME_BAR_SHOTS'];
    if (shots) await page.locator('[data-vzf="cockpit-top"]').screenshot({path: resolve(shots, 'time-bar-phone-' + mode + '.png')});
    await menu.click();
    await page.getByRole('menuitem', {name: 'Present', exact: true}).click();
    expect(await page.evaluate(() => railFixture.actions)).toEqual(['present']);
    expect(await menu.getAttribute('aria-expanded')).toBe('false');
    for (const key of ['ArrowRight','ArrowRight','End','End']) await slider.press(key);
    expect(await page.evaluate(() => railFixture.requests)).toEqual(['3','3','4','4']);
    expect(await page.evaluate(() => railFixture.answers)).toEqual([false, false, false, false]);
    expect(await slider.getAttribute('aria-valuenow')).toBe('2');
    await page.evaluate(() => railFixture.allowSeek());
    await slider.press('ArrowRight');
    await slider.press('ArrowRight');
    expect(await slider.getAttribute('aria-valuenow')).toBe('4');
    expect(await page.evaluate(() => railFixture.answers.slice(4))).toEqual([true, true]);
    await page.setViewportSize({width: 1120, height: 640});
    await page.getByRole('button', {name: 'Present', exact: true}).waitFor();
    if (shots) await page.locator('[data-vzf="cockpit-top"]').screenshot({path: resolve(shots, 'time-bar-desktop-' + mode + '.png')});
  } finally { await page.close(); }
});

it.each([null, 'gone'])('exposes the no-step value to Chromium when the cursor is %s, then announces the confirmed step', async cursor => {
  const page = await browser.newPage();
  try {
    await page.setContent('<main></main>');
    await page.addStyleTag({path: fileURLToPath(new URL('../../src/styles.css', import.meta.url))});
    await page.addScriptTag({content: script});
    await page.evaluate(c => railFixture.mount('light', c), cursor);
    const slider = page.getByRole('slider', {name: 'Step in view'});
    await slider.waitFor();
    for (let i = 0; i < 6 && !await slider.evaluate(el => el === document.activeElement); i++) {
      await page.keyboard.press('Tab');
    }
    expect(await slider.evaluate(el => el === document.activeElement)).toBe(true);
    const cdp = await page.context().newCDPSession(page);
    const {nodes} = await cdp.send('Accessibility.getFullAXTree');
    const accessible = nodes.find(node => node.role?.value === 'slider')!;
    expect(accessible.value?.value).toBe(0);
    const noStep = cursor === null ? 'No step in view' : 'No step in view: the cursor is not among the recorded steps';
    expect(await slider.getAttribute('aria-valuetext')).toBe(noStep);
    expect(accessible.description?.value).toContain(noStep + '.');
    expect(await page.locator('[data-vzf="rail-playhead"]').count()).toBe(0);
    await page.keyboard.press('End');
    expect(await slider.getAttribute('aria-valuenow')).toBe('0');
    await page.evaluate(() => railFixture.allowSeek());
    await page.keyboard.press('Home');
    expect(await slider.getAttribute('aria-valuenow')).toBe('1');
    expect(await slider.getAttribute('aria-valuetext')).toMatch(/^Step 1 of 4/);
    const confirmed = (await cdp.send('Accessibility.getFullAXTree')).nodes.find(node => node.role?.value === 'slider')!;
    expect(confirmed.description?.value).not.toContain('No step in view');
    expect(await page.locator('[data-vzf="rail-playhead"]').count()).toBe(1);
  } finally { await page.close(); }
});
