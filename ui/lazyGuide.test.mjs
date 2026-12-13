// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';

it('mounts the exact lazy chart guide in a measured cell, then hides and reopens it', async () => {
  const guide = readFileSync(new URL('./src/entries/README.md', import.meta.url), 'utf8');
  const [, example] = guide.match(/^```tsx\n([\s\S]*?)^```/m);
  const bundle = await build({
    stdin: {
      loader: 'tsx', resolveDir: fileURLToPath(new URL('../', import.meta.url)),
      contents: example + `
        import { createRoot } from 'react-dom/client';
        const root = createRoot(document.querySelector('main'));
        window.openChart = visible => root.render(<Results visible={visible} />);
        window.openChart(true);
      `,
    },
    bundle: true, write: false, outdir: 'out', jsx: 'automatic', minify: true,
    external: ['@duckdb/duckdb-wasm'], format: 'esm',
  });
  const output = suffix => bundle.outputFiles.find(file => file.path.endsWith(suffix)).text;
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 600 } });
    await page.setContent('<main></main>');
    await page.addStyleTag({ content: output('.css') });
    await page.addScriptTag({ type: 'module', content: output('.js') });
    const frame = page.locator('.vzf-chart-frame');
    await frame.waitFor({ state: 'attached' });
    expect((await frame.boundingBox()).height).toBe(240);
    const svg = frame.locator('svg');
    await svg.waitFor({ state: 'visible' });
    expect(await svg.textContent()).toContain('A');
    await page.evaluate(() => window.openChart(false));
    await frame.waitFor({ state: 'detached' });
    await page.evaluate(() => window.openChart(true));
    await svg.waitFor({ state: 'visible' });
    expect(await svg.count()).toBe(1);
  } finally {
    await browser.close();
  }
}, 30_000);
