import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ executablePath: process.env.VZF_CHROME });
try {
  const builds = new Set();
  for (const width of [1280, 390]) {
    const small = width === 390;
    const page = await browser.newPage({ viewport: { width, height: 850 }, isMobile: small, hasTouch: small });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.context().setOffline(true);
    await page.goto(new URL('dist/index.html', import.meta.url).href);
    const device = small ? 'Desktop Chromium, emulated touch viewport' : 'Desktop Chromium';
    await page.getByRole('textbox').fill(device);
    const run = page.getByRole('button', { name: 'Run benchmark' });
    if (small) await run.tap();
    else await run.click();
    await page.waitForFunction(() => !document.querySelector('a').hidden ||
      document.querySelector('[role=status]').textContent.startsWith('Failed'), null, { timeout: 15000 });
    assert.match(await page.getByRole('status').textContent(), /^325 lookups passed/);
    const result = JSON.parse(await page.locator('pre').textContent());
    const saved = await page.getByRole('link', { name: 'Save JSON' }).evaluate(async a =>
      JSON.parse(await (await fetch(a.href)).text()));
    assert.deepEqual(saved, result);
    assert.equal(result.device, device);
    assert.equal(result.viewport[0], width);
    assert.equal(result.checked, 325);
    assert.equal(result.samples.length, 5);
    assert.match(result.moduleSHA256, /^[a-f0-9]{64}$/);
    assert.match(result.pageTemplateSHA256, /^[a-f0-9]{64}$/);
    builds.add(result.moduleSHA256);
    assert([result.importMs, ...result.samples.flatMap(s => [s.buildAndFirstMs, s.batchMs])]
      .every(n => Number.isFinite(n) && n >= 0));
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    console.log(JSON.stringify(result));
    await page.close();
  }
  assert.equal(builds.size, 1);
} finally {
  await browser.close();
}
