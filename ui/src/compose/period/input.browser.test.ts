// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';

declare function draw(revision: number): void;
declare const commits: number[];

it('handles real range input, including a drag beyond the control, touch, shortcuts and interruptions', async () => {
  const bundle = await build({
    stdin: {
      loader: 'tsx', resolveDir: fileURLToPath(new URL('.', import.meta.url)),
      contents: `
        import { useState } from 'react';
        import { createRoot } from 'react-dom/client';
        import { flushSync } from 'react-dom';
        import { DataTime } from './index.ts';
        const root = createRoot(document.querySelector('main'));
        window.commits = [];
        function App({revision}) {
          const [year, setYear] = useState(2017);
          const [preview, setPreview] = useState(null);
          return <>
            <DataTime label="Year" value={year} periods={[2017, 2019, 2021, 2024]} revision={revision}
              onPreview={setPreview} onCommit={value => { commits.push(value); setYear(value); }}/>
            <output>{preview ?? year}</output>
          </>;
        }
        window.draw = revision => flushSync(() => root.render(<App revision={revision}/>));
        draw(0);
      `,
    },
    bundle: true, write: false, format: 'iife', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' },
  });
  const browser = await chromium.launch({ executablePath: process.env['VZF_CHROME'] });
  try {
    const page = await browser.newPage({ hasTouch: true, viewport: { width: 320, height: 480 } });
    await page.setContent('<main class="vzf"></main>');
    await page.addStyleTag({ content: readFileSync(new URL('../../styles.css', import.meta.url), 'utf8') });
    await page.addScriptTag({ content: bundle.outputFiles[0]!.text });
    const slider = page.getByRole('slider', { name: 'Year' });
    const box = (await slider.boundingBox())!;
    const y = box.y + box.height / 2;
    const start = box.x + 5, end = box.x + box.width - 5;
    const state = () => page.evaluate(() => [document.querySelector('output')!.textContent, commits]);
    await page.mouse.move(start, y);
    await page.mouse.down();
    await page.mouse.move(end, y + 60, { steps: 4 });
    expect(await state()).toEqual(['2024', []]);
    await page.mouse.up();
    expect(await state()).toEqual(['2024', [2024]]);
    await page.touchscreen.tap(start, y);
    expect(await state()).toEqual(['2017', [2024, 2017]]);

    await slider.press('Control+ArrowRight');
    expect(await state()).toEqual(['2017', [2024, 2017]]);
    for (const cancel of ['escape', 'revision']) {
      await page.mouse.move(end, y);
      await page.mouse.down();
      expect(await slider.getAttribute('aria-valuetext')).toBe('2024 (preview)');
      if (cancel === 'escape') {
        await page.keyboard.press('Escape');
        expect(await slider.evaluate(el => el === document.activeElement)).toBe(true);
      } else await page.evaluate(() => draw(1));
      await page.mouse.move(start + box.width / 2, y);
      await page.mouse.up();
      expect(await state()).toEqual(['2017', [2024, 2017]]);
    }
  } finally {
    await browser.close();
  }
});
