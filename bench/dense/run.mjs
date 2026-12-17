/** node bench/dense/run.mjs after building the package. No server or external data. */
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import { strict as assert } from 'node:assert';
import { checkThemes } from './themes.mjs';

const { outputFiles: [bundle] } = await build({
  entryPoints: [fileURLToPath(new URL('picture.tsx', import.meta.url))],
  write: false, platform: 'browser', bundle: true, format: 'iife', globalName: 'bench',
  jsx: 'automatic', minify: true, define: { 'process.env.NODE_ENV': '"production"' },
});

const browser = await chromium.launch();
async function liveDrag() {
  const page = await browser.newPage();
  try {
    await page.addScriptTag({ content: bundle.text });
    await page.evaluate(() => { window.feed = window.bench.mountLive(); });
    const overlay = page.getByRole('slider', { name: /^Live/ });
    const { x, y } = await overlay.boundingBox();
    await page.mouse.move(x + 6, y + 94);
    await page.mouse.down();
    await page.mouse.move(x + 92, y + 40);
    assert.equal((await page.evaluate(() => window.feed.delay())).status, 'buffered');
    assert.equal(await overlay.locator('rect').count(), 1);
    assert.match(await overlay.ariaSnapshot(), /waiting for version 1/);
    const pending = await page.evaluate(() => window.feed.state());
    assert.equal(pending.chart.details.version, 0);
    assert.equal(pending.chart.details.missing, 1);
    assert.equal(pending.old.ok, true);
    assert.equal((await page.evaluate(() => window.feed.deliver())).version, 2);
    await page.mouse.up();
    assert.equal(await overlay.locator('rect').count(), 0);
    const after = await page.evaluate(() => window.feed.state());
    assert.equal(after.chart.details.version, 2);
    assert.equal(after.chart.details.missing, undefined);
    assert.deepEqual(after.old, { ok: false, reason: 'stale' });
    assert.deepEqual(after.picks, []);
    await page.mouse.click(x + 6, y + 6);
    const final = await page.evaluate(() => window.feed.state());
    assert.deepEqual(final.picks, [{ ids: ['a'], version: 2 }]);
    console.log(JSON.stringify({ drag: 'stale', bufferedAt: 0, committed: 2, stalePicks: 0, fresh: final.picks }));
  } finally {
    await page.close();
  }
}
try {
  console.log(JSON.stringify({ chromium: browser.version(), points: 100000, warmup: 2, measured: 9, time: 'pointerup to second frame callback (ms)' }));
  await checkThemes(browser, bundle.text);
  await liveDrag();
  for (const renderer of ['svg', 'canvas', 'webgl']) {
    for (const redraw of [false, true]) {
      const page = await browser.newPage({ viewport: { width: 1000, height: 720 } });
      try {
        await page.addScriptTag({ content: bundle.text });
        const { surface, targets } = await page.evaluate(({ renderer, redraw }) => {
          window.pair = window.bench.mount(renderer, redraw);
          return { surface: window.pair.surface, targets: window.pair.targets };
        }, { renderer, redraw });
        // Confirm the base painted before a ring can obscure it. The first
        // projected point lies at the lower left, adjacent to empty padding.
        const first = targets[0];
        const clip = { x: first.x - 4, y: first.y - 4, width: 8, height: 8 };
        const image = await page.screenshot({ clip });
        const painted = await page.evaluate(async png => {
          const bitmap = await createImageBitmap(new Blob([new Uint8Array(png)], { type: 'image/png' }));
          const ctx = document.createElement('canvas').getContext('2d');
          ctx.drawImage(bitmap, 0, 0);
          bitmap.close();
          const pixels = ctx.getImageData(0, 0, 8, 8).data;
          return [0, 1, 2].some(channel => pixels[channel] !== pixels[4 * (8 * 4 + 4) + channel]);
        }, Array.from(image));
        assert.ok(painted, surface + ' did not paint the first projected mark');
        const samples = [];
        for (let i = 0; i < 11; i++) {
          const { id, x, y } = targets[i % targets.length];
          await page.mouse.click(x, y);
          const ms = await page.evaluate(args => window.pair.result(...args), [id, i + 1]);
          if (i >= 2) samples.push(ms);
        }
        const median = [...samples].sort((a, b) => a - b)[4];
        // Hover over both points and the selection overlay. Only explicit actions may pick.
        for (const { x, y } of targets) await page.mouse.move(x, y);
        assert.equal(await page.evaluate(() => window.pair.picks()), 11);
        const control = page.getByRole('slider', { name: /^Source, version 1/ });
        assert.match(await control.ariaSnapshot(), /100000 of 100000 points/);
        await control.focus();
        await page.keyboard.press('Home');
        await page.keyboard.press('ArrowRight');
        assert.equal(await control.getAttribute('aria-valuetext'), '1, press Enter to pick');
        await page.keyboard.press('End');
        await page.keyboard.press('Enter');
        assert.ok(await page.evaluate(() => window.pair.picks() === 12 && window.pair.check('99999')));
        await page.keyboard.press('Home');
        await page.keyboard.press('Space');
        assert.ok(await page.evaluate(() => window.pair.picks() === 13 && window.pair.check('0')));
        console.log(JSON.stringify({ requested: renderer, surface, redraw, median, samples, painted, picks: 13, keyboard: true }));
      } finally {
        await page.close();
      }
    }
  }
} finally {
  await browser.close();
}
