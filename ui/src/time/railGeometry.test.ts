// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';

declare function draw(count: number, cursor?: number, fork?: boolean): void;

it('keeps the same working track as history grows, forks, seeks and returns to now', async () => {
  const bundle = await build({
    stdin: {
      loader: 'tsx', resolveDir: fileURLToPath(new URL('.', import.meta.url)),
      contents: `
        import { flushSync } from 'react-dom';
        import { createRoot } from 'react-dom/client';
        import { VizCockpit } from '../layout/VizCockpit.tsx';
        import { BranchPill } from '../branches/BranchPill.tsx';
        import { RawBar } from './rawBar.test.helper.tsx';
        const root = createRoot(document.getElementById('host'));
        const commits = Array.from({length:1000}, (_, i) => ({
          id:String(i+1), parent:i ? String(i) : null, viewId:'v', kind:'point',
          field:'x', value:i, actor:'user', label:'step'
        }));
        window.draw = (count, cursor = count, fork = false) => {
          const pathName = 'A long path name that cannot fit in one small control';
          const paths = { current:pathName, detachedAt:null, list:[] };
          flushSync(() => root.render(<VizCockpit
            menu={[{id:'settings', label:'Settings', onSelect:() => {}}]}
            top={<RawBar commits={commits.slice(0, count)} head={count ? String(count) : null}
              cursor={cursor ? String(cursor) : null} viewingPast={cursor < count}
              onSeek={id => window.draw(count, Number(id), fork)}
              onReturnToNow={() => window.draw(count, count, fork)} onPresent={() => {}}
              pathName={pathName} branches={fork ? [{}, {}] : []}
              pathPill={fork ? <BranchPill paths={paths}/> : undefined} />}
          />));
        };
      `,
    },
    alias:{ vizfootprint:fileURLToPath(new URL('../../../src', import.meta.url)) },
    bundle:true, write:false, format:'esm', jsx:'automatic', define:{ 'process.env.NODE_ENV':'"production"' },
  });
  const browser = await chromium.launch({ executablePath:process.env['VZF_CHROME'] });
  try {
    const page = await browser.newPage();
    await page.setContent('<body style="margin:0"><div id="host"></div></body>');
    await page.addStyleTag({ content:readFileSync(new URL('../styles.css', import.meta.url), 'utf8') });
    await page.addScriptTag({ type:'module', content:bundle.outputFiles[0]!.text });
    // A narrow desktop pane, two phones and a full-width desktop.
    for (const [width, pane] of [[761, 310], [320, 320], [390, 354], [1180, 1180]] as const) {
      await page.setViewportSize({ width, height:480 });
      await page.evaluate(async (px) => {
        document.getElementById('host')!.style.width = px + 'px';
        draw(0);
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      }, pane);
      const geometry = () => page.evaluate(() => {
        const rail = document.querySelector('.vzf-rail')!.getBoundingClientRect();
        const top = document.querySelector('.vzf-cockpit-top')!.getBoundingClientRect();
        return { x:rail.x, centre:rail.y + rail.height / 2, width:rail.width, height:top.height };
      });
      const empty = await geometry();
      expect(empty.height).toBeLessThan(70);
      for (const n of [1, 9, 10, 1000]) {
        await page.evaluate(count => draw(count), n);
        expect(await geometry()).toEqual(empty);
      }
      if (width < 1180) {
        const fraction = page.locator('[data-vzf="step-count"]');
        for (const n of [1000, 999]) {
          await page.evaluate(cursor => draw(1000, cursor), n);
          expect(await fraction.textContent()).toBe(n + '/1000');
          expect(await fraction.evaluate(el => {
            const box = el.getBoundingClientRect();
            const slot = el.closest('.vzf-timebar-position')!.getBoundingClientRect();
            return box.width > 0 && box.height > 0 && box.top >= slot.top && box.bottom <= slot.bottom
              && box.left >= slot.left && box.right <= slot.right && el.scrollWidth <= el.clientWidth;
          })).toBe(true);
          expect(await geometry()).toEqual(empty);
        }
      }
      await page.evaluate(() => draw(10, 10, true));
      expect(await geometry()).toEqual(empty);
      const track = (await page.locator('.vzf-rail-track').boundingBox())!;
      expect(track.width).toBeGreaterThanOrEqual(60);
      await page.mouse.click(track.x + 1, track.y + track.height / 2);
      const slider = page.getByRole('slider');
      expect(await slider.getAttribute('aria-valuenow')).toBe('1');
      if (width < 1180) expect(await page.locator('[data-vzf="step-count"]').textContent()).toBe('1/10');
      expect(await geometry()).toEqual(empty);
      await page.getByRole('button', {name:'Return to now'}).click({timeout:2000});
      expect(await slider.getAttribute('aria-valuenow')).toBe('10');
      expect(await geometry()).toEqual(empty);
    }
  } finally {
    await browser.close();
  }
});
