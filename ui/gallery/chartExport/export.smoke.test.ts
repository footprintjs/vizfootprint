// @vitest-environment node
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';
import type * as Fixture from './chart.fixture.js';

declare const chart: typeof Fixture;
const chrome = process.env['VZF_CHROME'];

it.skipIf(chrome !== undefined && !existsSync(chrome))('opens a styled scatter in a fresh page with its actual outside-domain warning and no network request', async () => {
  const bundle = await build({ entryPoints: [fileURLToPath(new URL('./chart.fixture.tsx', import.meta.url))],
    bundle: true, write: false, globalName: 'chart', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' } });
  const browser = await chromium.launch({ executablePath: chrome });
  try {
    const host = await browser.newPage();
    await host.setContent('<style>.vzf-scatter{width:420px;height:240px}.vzf-scatter circle{fill:var(--dot);r:7px}main{--dot:rgb(7, 82, 109)}</style><main></main>');
    await host.addScriptTag({ content: bundle.outputFiles[0]!.text });
    const { svg, version, warning } = await host.evaluate(() => chart.draw());
    expect(warning).toBeTruthy();
    const saved = await browser.newPage();
    const requests: string[] = [];
    saved.on('request', (request) => { if (/^https?:/.test(request.url())) requests.push(request.url()); });
    await saved.goto('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
    expect(await saved.locator('circle').first().evaluate((dot) => getComputedStyle(dot).fill)).toBe('rgb(7, 82, 109)');
    expect(await saved.locator('circle').first().evaluate((dot) => getComputedStyle(dot).getPropertyValue('r'))).toBe('7px');
    const footer = await saved.locator(':root > text').allTextContents();
    expect(footer[0]).toContain('Host provenance');
    expect(footer.slice(1).join('')).toBe(warning);
    const record = await host.evaluate((file) => chart.readViewExport(file), svg);
    expect(record).toMatchObject({ provenanceSource: 'host', commit: null, warnings: [warning], sources: { points: version } });
    expect(requests).toEqual([]);
  } finally { await browser.close(); }
});
