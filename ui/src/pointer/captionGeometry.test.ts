// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium, type Browser, type Page } from 'playwright-core';
import { expect, it } from 'vitest';
import type { domStage } from './domStage.js';

declare const stageModule: { domStage: typeof domStage };

/** A page in a real browser with the stage and its styles on it. */
async function open(browser: Browser, viewport: { width: number; height: number }, html: string): Promise<Page> {
  const bundle = await build({
    entryPoints:[fileURLToPath(new URL('./domStage.ts', import.meta.url))],
    bundle:true, write:false, format:'iife', globalName:'stageModule',
  });
  const page = await browser.newPage({viewport});
  await page.setContent(html);
  await page.addStyleTag({content:readFileSync(new URL('../styles.css', import.meta.url),'utf8')});
  await page.addScriptTag({content:bundle.outputFiles[0]!.text});
  return page;
}

it('keeps the words beside the arrow and beside a highlight whole on a phone', async () => {
  const browser = await chromium.launch({executablePath: process.env['VZF_CHROME']});
  try {
    const page = await open(browser, {width:390,height:700}, '<main></main>');
    const cut = await page.evaluate(() => {
      const stage = stageModule.domStage();
      const lines = ['Seattle', 'Change the x axis to "airport".', `${'pointing at a place with a long name, '.repeat(5)}and "${'x'.repeat(90)}"`];
      const bad: string[] = [];
      const check = (name: string, where: string): void => {
        const words = document.querySelector<HTMLElement>(`.vzf-pointer-${name}`)!;
        const box = words.getBoundingClientRect();
        if (box.left < 0 || box.right > innerWidth || box.top < 0 || box.bottom > innerHeight || words.scrollWidth > words.clientWidth) bad.push(`${name} at ${where}: ${JSON.stringify(box)}`);
      };
      for (const line of lines) {
        for (const [x, y] of [[0, 0], [195, 350], [389, 10], [389, 699], [0, 699]] as const) {
          stage.arrow({x, y});
          stage.label(line);
          check('label', `${x},${y}`);
          stage.highlight({left:x, top:y, width:20, height:20}, line);
          check('note', `${x},${y}`);
          stage.clear();
        }
      }
      return bad;
    });
    expect(cut).toEqual([]);
  } finally {
    await browser.close();
  }
});

it('keeps the mounted caption inside the viewport and leaves the control clickable', async () => {
  const browser = await chromium.launch({executablePath: process.env['VZF_CHROME']});
  try {
    const page = await open(browser, {width:360,height:180}, '<button style="position:fixed;bottom:0;right:0;width:90px;height:32px">Sort</button>');
    const receipt = await page.evaluate(async () => {
      const stage = stageModule.domStage();
      const button = document.querySelector('button')!;
      const target = button.getBoundingClientRect();
      const at = {x:target.left + target.width / 2,y:target.top + target.height / 2};
      stage.caption!({phase:'showing',words:'Sorting by date',step:{current:2,total:4}});
      stage.captionTarget!(target);
      stage.arrow(at);
      stage.label('Sort');
      const caption = document.querySelector<HTMLElement>('.vzf-step-caption')!;
      const box = caption.getBoundingClientRect();
      const label = document.querySelector('.vzf-pointer-label')!.getBoundingClientRect();
      // the status region's first words come on the next task
      await new Promise((resolve) => setTimeout(resolve, 0));
      return {
        visible: getComputedStyle(caption).visibility,
        fits: box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight,
        separate: box.bottom <= target.top || box.right <= target.left,
        clearOfLabel: box.right <= label.left || label.right <= box.left || box.bottom <= label.top || label.bottom <= box.top,
        hit: document.elementFromPoint(at.x, at.y) === button,
        status: document.querySelector('[role=status]')!.textContent,
      };
    });
    expect(receipt).toEqual({visible:'visible',fits:true,separate:true,clearOfLabel:true,hit:true,status:'Step 2 of 4 · Sorting by date'});
    await page.getByRole('button', {name:'Sort'}).click({timeout:1000});
  } finally {
    await browser.close();
  }
});
