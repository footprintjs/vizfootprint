import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';
import { educationPage } from './build.mjs';

it('keeps the selected year when the guide points after a field change on desktop and phone', async () => {
  const html = await educationPage();
  const browser = await chromium.launch({ executablePath: process.env.VZF_CHROME });
  try {
    for (const width of [320, 375, 500, 850, 851, 1280]) {
      const page = await browser.newPage({
        viewport: { width, height: 812 }, isMobile: width <= 500, hasTouch: width <= 500,
      });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.setDefaultTimeout(5000);
      const url = 'https://education.test/';
      await page.route('**/*', route => {
        if (route.request().url() === url) return route.fulfill({ contentType: 'text/html', body: html });
        errors.push(route.request().url());
        return route.abort();
      });
      await page.goto(url);
      const button = name => page.getByRole('button', { name });
      await button('Higher education').click();
      const year = button(/^select 2020 /i);
      await year.press('Enter');
      await page.locator('.ranking button').filter({ hasText: 'ICT' }).click();
      await button('Show my selection').click();
      await page.locator('.assistant summary').filter({ hasText: 'shown' }).waitFor();
      const cue = await page.locator('.vzf-pointer-note').boundingBox();
      const labels = await page.locator('.chart .vzf-tick, .chart .vzf-axis-label').evaluateAll(nodes =>
        nodes.map(node => node.getBoundingClientRect().bottom));
      expect(labels.length).toBeGreaterThanOrEqual(6);
      expect(cue.y).toBeGreaterThan(Math.max(...labels));
      expect(cue.y + cue.height).toBeLessThan((await page.locator('.plot .caption').boundingBox()).y);
      expect(await page.locator('.assistant p').innerText()).toContain('3,215');
      expect(await year.getAttribute('aria-pressed')).toBe('true');
      const question = page.getByRole('textbox');
      await question.fill('How much did graduates increase since 2020?');
      await question.press('Enter');
      await page.locator('.assistant p').filter({ hasText: '+2,909' }).waitFor();
      expect(await year.getAttribute('aria-pressed')).toBe('true');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      expect(errors).toEqual([]);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}, 30000);
