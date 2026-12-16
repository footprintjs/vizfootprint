import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';
import { educationPage } from '../build.mjs';
import { initial, picture } from '../measurements.mjs';

// Restore a finding saved AFTER approval. No model, API response or live service.
const state = {
  ...initial('graduates'), field: 'ict', metric: 'female', selected: '2022', extra: 'graduates-by-gender',
};
const { rows, subject, label } = picture(state);
const finding = {
  id: 'saved-1', state, question: 'How many women graduated in ICT in 2022?',
  text: '2,327 women graduated in 2022.', scope: subject + ' · ' + label, targets: ['2022'],
  bars: rows.map(({ category: label, count: measure }) => ({ label, measure, selected: label === state.selected })),
};

it('restores the approved gender comparison, links both marks per year and closes without losing the year', async () => {
  const html = await educationPage({ findings: [finding] });
  const browser = await chromium.launch({ executablePath: process.env.VZF_CHROME });
  try {
    for (const [width, height] of [[1280, 812], [375, 667], [320, 568]]) {
      const mobile = width < 1040;
      const page = await browser.newPage({ viewport: { width, height }, offline: true, isMobile: mobile, hasTouch: mobile });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('request', request => errors.push(request.url()));
      page.setDefaultTimeout(5000);
      await page.setContent(html);
      const button = name => page.getByRole('button', { name, exact: true });
      const selected = page.locator('.plot .vzf-barrect[aria-pressed=true]');
      const chart = page.locator('.edu-comparison');
      const bars = chart.locator('.vzf-barrect');
      const opener = button('Open added chart');
      const dialog = page.getByRole('dialog', { name: 'Added comparison' });
      await button('Open live view').click();
      expect(await selected.getAttribute('aria-label')).toBe('select 2022 (2,327)');
      if (mobile) {
        expect(await chart.count()).toBe(0);
        await opener.tap();
        await dialog.waitFor();
      }
      await chart.waitFor();
      expect(await bars.count()).toBe(10);
      if (!mobile) {
        const question = page.getByRole('textbox', { name: 'Question about the chart' });
        await question.fill('Which was highest?');
        await question.press('Enter');
        // Rendering the companion must not retire the main chart's active cue.
        const pair = bars.and(page.locator('[data-hovered=all]'));
        await pair.first().waitFor();
        expect(await pair.count()).toBe(2);
        expect(await page.locator('.vzf-pointer-arrow').isVisible()).toBe(true);
        expect(await page.locator('.vzf-pointer-note').innerText()).toMatch(/2024.*3,019/);
        expect(await selected.getAttribute('aria-label')).toBe('select 2022 (2,327)');
        await pair.first().waitFor({state: 'detached'});
      }
      expect(await bars.evaluateAll(els => els.every(el => {
        const { width, height } = el.getBoundingClientRect();
        return width > 0 && height > 0;
      }))).toBe(true);
      expect(await chart.locator('.vzf-tick:visible').filter({ hasText: /^20\d\d$/ }).allTextContents())
        .toEqual(['2020', '2021', '2022', '2023', '2024']);
      expect(await chart.locator('tr[data-year="2022"] td').allTextContents()).toEqual(['2,327', '2,827']);
      const pressed = () => chart.locator('.vzf-barrect[aria-pressed=true]').evaluateAll(els =>
        els.map(el => el.getAttribute('aria-label').split(' — ')[0]));
      expect(await pressed()).toEqual(['2022, Female: 2,327', '2022, Male: 2,827']);

      const previous = chart.locator('.vzf-barrect[aria-label^="2021, Male:"]');
      if (mobile) await previous.tap();
      else await previous.press('Enter');
      expect(await pressed()).toEqual(['2021, Female: 1,792', '2021, Male: 2,392']);
      expect(await bars.count()).toBe(10);
      if (mobile) {
        await dialog.getByRole('button', { name: 'Close' }).tap();
        await dialog.waitFor({ state: 'hidden' });
        expect(await opener.isVisible()).toBe(true);
      }
      expect(await selected.getAttribute('aria-label')).toBe('select 2021 (1,792)');
      await button('Remove').click();
      await page.locator('.extra-card').waitFor({ state: 'detached' });
      expect(await selected.getAttribute('aria-label')).toBe('select 2021 (1,792)');
      expect(errors).toEqual([]);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}, 30000);
