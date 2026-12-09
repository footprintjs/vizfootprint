// @vitest-environment node
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium, type Browser } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type * as Fixture from './form.fixture.js';

declare const form: typeof Fixture;
const chrome = process.env['VZF_CHROME'];

describe.skipIf(chrome !== undefined && !existsSync(chrome))('the column filter in a browser', () => {
  let browser: Browser;
  let script: string;
  beforeAll(async () => {
    const bundle = await build({ entryPoints: [fileURLToPath(new URL('./form.fixture.tsx', import.meta.url))],
      bundle: true, write: false, format: 'iife', globalName: 'form', jsx: 'automatic',
      define: { 'process.env.NODE_ENV': '"production"' } });
    script = bundle.outputFiles[0]!.text;
    browser = await chromium.launch({ executablePath: chrome });
  });
  afterAll(async () => { await browser?.close(); });

  it('more than, a date\'s before, and a between that leaves its high end out, each set by role and name', async () => {
    const page = await browser.newPage();
    try {
      const errors: string[] = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.setContent('<main></main>');
      await page.addScriptTag({ content: script });
      await page.evaluate(() => form.mount());
      const last = () => page.evaluate(() => form.emissions.at(-1)?.rawValue);
      await page.getByRole('combobox', { name: 'comparison for Price' }).selectOption({ label: 'more than' });
      await page.getByRole('textbox', { name: 'value for Price' }).fill('150');
      await page.getByRole('button', { name: 'set condition' }).click();
      expect(await last()).toEqual([{ exclusive: 150 }, null]);
      await page.getByRole('combobox', { name: 'column' }).selectOption('day');
      await page.getByRole('combobox', { name: 'comparison for Day' }).selectOption({ label: 'before' });
      await page.getByRole('textbox', { name: 'value for Day' }).fill('2026-02-01');
      await page.keyboard.press('Enter');
      expect(await last()).toEqual([null, { exclusive: '2026-02-01' }]);
      await page.getByRole('combobox', { name: 'column' }).selectOption('price');
      await page.getByRole('combobox', { name: 'comparison for Price' }).selectOption('between');
      await page.getByRole('textbox', { name: 'low end for Price' }).fill('20');
      await page.getByRole('textbox', { name: 'high end for Price' }).fill('30');
      // the visible words beside the box are where a person ticks it
      await page.getByText('leave out the high end').click();
      expect(await page.getByRole('checkbox', { name: 'leave out the high end for Price' }).isChecked()).toBe(true);
      await page.getByRole('button', { name: 'set condition' }).click();
      expect(await last()).toEqual([20, { exclusive: 30 }]);
      expect(errors).toEqual([]);
    } finally { await page.close(); }
  });
});
