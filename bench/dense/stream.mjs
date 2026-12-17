import { record } from '../source.mjs';
/** node bench/dense/stream.mjs after a build. VZF_METAL=1 requires Chrome and Apple hardware. */
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { strict as assert } from 'node:assert';
import { fileURLToPath } from 'node:url';
import { checkThemes } from './themes.mjs';

const metal = process.env.VZF_METAL === '1';
const bundle = async name => (await build({
  entryPoints: [fileURLToPath(new URL(name + '.tsx', import.meta.url))],
  write: false, platform: 'browser', bundle: true, format: 'iife', globalName: 'bench',
  jsx: 'automatic', minify: true, define: { 'process.env.NODE_ENV': '"production"' },
})).outputFiles[0].text;

const browser = await chromium.launch(metal ? {
  channel: 'chrome', args: ['--enable-gpu', '--use-gl=angle', '--use-angle=metal', '--disable-software-rasterizer'],
} : {});
try {
  await checkThemes(browser, await bundle('picture'));
  const code = await bundle('stream');
  for (const mobile of [false, true]) for (const renderer of ['canvas', 'webgl']) {
    const width = mobile ? 390 : 1024;
    const n = mobile ? 12000 : 100000;
    const page = await browser.newPage({
      viewport: {width, height: 860}, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1,
    });
    try {
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1"><main class="vzf"></main>');
      await page.addStyleTag({ path: fileURLToPath(import.meta.resolve('vizfootprint/ui/styles.css')) });
      await page.addScriptTag({ content: code });
      const { x, y } = await page.evaluate(({n, renderer}) => {
        window.run = window.bench.mount(n, renderer);
        return window.run.point;
      }, {n, renderer});
      assert.equal(await page.locator('[data-renderer]').getAttribute('data-renderer'), renderer);
      const device = await page.evaluate(() => {
        const gl = document.querySelector('canvas').getContext('webgl');
        const ext = gl?.getExtension('WEBGL_debug_renderer_info');
        return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null;
      });
      if (metal && renderer === 'webgl') assert.match(device, /Metal Renderer: Apple/);
      if (mobile) await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
      const samples = await page.evaluate(() => window.run.measure());
      assert.equal(samples.length, 20);
      assert.deepEqual(errors, []);
      record({browser: browser.version(), renderer, device, width, emulatedTouch: mobile, n, samples});
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
