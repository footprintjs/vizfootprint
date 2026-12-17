import { record } from '../source.mjs';
import { strict as assert } from 'node:assert';
import { fileURLToPath } from 'node:url';

/** One browser page, three surfaces. No extra instrumentation in the timing runs. */
export async function checkThemes(browser, bundle) {
  const page = await browser.newPage({ viewport: { width: 100, height: 120 }, colorScheme: 'light' });
  try {
    await page.addStyleTag({ path: fileURLToPath(import.meta.resolve('vizfootprint/ui/styles.css')) });
    await page.addStyleTag({ content: '.custom main { --vzf-group-blue: var(--line); }' });
    await page.addScriptTag({ content: bundle });
    const renderers = await page.evaluate(() => {
      const calls = { arc: 0, bufferData: 0, linkProgram: 0 };
      function count(type, method) {
        const original = type.prototype[method];
        type.prototype[method] = function (...args) {
          calls[method]++;
          return original.apply(this, args);
        };
      }
      count(Path2D, 'arc');
      count(WebGLRenderingContext, 'bufferData');
      count(WebGLRenderingContext, 'linkProgram');
      window.bench.mountThemes();
      const marks = [...document.querySelectorAll('canvas, svg[aria-hidden] circle, [data-highlight]')];
      window.resources = () => ({ ...calls, retained: marks.filter(el => el.isConnected).length });
      return [...document.querySelectorAll('[data-renderer]')].map(el => el.dataset.renderer);
    });
    assert.deepEqual(renderers, ['svg', 'canvas', 'webgl']);
    const results = {};
    async function expectInk(name, expected) {
      // One frame for a media-query notification and another for the repaint.
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const screenshot = await page.screenshot();
      const colors = await page.evaluate(async bytes => {
        const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
        const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
        ctx.drawImage(bitmap, 0, 0);
        bitmap.close();
        return [...document.querySelectorAll('[data-renderer]')].map(el => {
          const { x, y, width, height } = el.getBoundingClientRect();
          const pixel = ctx.getImageData(x + width / 2, y + height / 2, 1, 1).data;
          return '#' + Array.from(pixel.slice(0, 3), b => b.toString(16).padStart(2, '0')).join('');
        });
      }, Array.from(screenshot));
      assert.deepEqual(colors, renderers.map(() => expected), name + ' pixels');
      results[name] = colors;
    }
    await expectInk('bare', '#257de0');
    await page.evaluate(() => { document.querySelector('main').className = 'vzf'; });
    await page.emulateMedia({ colorScheme: 'dark' });
    await expectInk('autoDark', '#338ced');
    await page.evaluate(() => { document.querySelector('main').dataset.theme = 'light'; });
    await expectInk('forcedLight', '#257de0');
    await page.evaluate(() => {
      document.body.style.setProperty('--line', '#ac3d0c');
      document.body.className = 'custom';
    });
    await expectInk('custom', '#ac3d0c');
    await page.evaluate(() => { document.body.style.setProperty('--line', '#f69b60'); });
    await expectInk('inherited', '#f69b60');
    await page.evaluate(() => { document.body.className = ''; });
    await expectInk('restored', '#257de0');
    const resources = await page.evaluate(() => window.resources());
    assert.deepEqual(resources, { arc: 1, bufferData: 1, linkProgram: 1, retained: 6 });
    record({ renderers, themes: results, resources });
  } finally {
    await page.close();
  }
}
