// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { chromium, type Browser } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { VizScatter } from '../src/charts/VizScatter.js';

const chrome = process.env['VZF_CHROME'];
const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');

describe.skipIf(chrome !== undefined && !existsSync(chrome))('scatter captions in the rendered chart', () => {
  let browser: Browser;
  beforeAll(async () => { browser = await chromium.launch({ executablePath: chrome }); });
  afterAll(async () => { await browser?.close(); });

  it.each([320, 560])('keeps distinct names accessible when dots coincide at %i px', async width => {
    const page = await browser.newPage();
    try {
      const names = ['North', 'East', 'South'];
      const data = names.map((name, i) => ({ id: String(i), x: 5, y: 5, row: { name } }));
      const markup = renderToStaticMarkup(<VizScatter data={data} width={width} height={200}
        labelField="name" domain={{ x: [0,10], y: [0,10] }} />);
      await page.setContent('<main class="vzf" style="width:'+width+'px">' + markup + '</main>');
      await page.addStyleTag({content:css});
      const chart = page.getByRole('group', {name:'scatter of y against x'});
      for (const [i, name] of names.entries()) {
        expect(await chart.getByRole('img', {name: name+' · '+i+' · x 5 · y 5', exact:true}).count()).toBe(1);
      }
      const captions = chart.locator('.vzf-point-label');
      expect(await captions.allTextContents()).toEqual(['North', 'East']);
      const [right, left] = await captions.evaluateAll(nodes => nodes.map(node => {
        const range = document.createRange();
        range.selectNodeContents(node);
        const glyphs = range.getBoundingClientRect();
        return { left:glyphs.left, right:glyphs.right, pointer:getComputedStyle(node).pointerEvents };
      }));
      expect(left!.right).toBeLessThan(right!.left);
      expect([left!.pointer, right!.pointer]).toEqual(['none','none']);
    } finally { await page.close(); }
  });
});
