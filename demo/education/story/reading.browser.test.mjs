import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';
import { educationPage } from '../build.mjs';
import { initial, picture } from '../measurements.mjs';

function finding(tab, options, question, text, targets) {
  const state = { ...initial(tab), ...options };
  const { subject, label, rows } = picture(state);
  return {
    id: tab, state, question, text, targets, scope: subject + ' · ' + label,
    bars: rows.map(({ category: label, count: measure }) => ({ label, measure, selected: label === state.selected })),
  };
}

const findings = [
  finding('map', { selected: 'Sharjah' }, 'Where are the institutions?',
    'Dubai has 51 listings and Ras Al Khaimah has 4.', ['Dubai', 'RAK']),
  finding('graduates', { selected: '2022', metric: 'female', field: 'ict', extra: 'graduates-by-gender' },
    'How many ICT graduates were there in 2022?', 'In 2022, 2,327 women and 2,827 men graduated.', ['2022']),
  finding('schools', { selected: 'Public' }, 'How many students attend public schools?',
    'Public schools have 287,725 students.', ['Public']),
];

it('opens with slide keys ready and keeps the current finding across reading and slide layouts', async () => {
  const html = await educationPage({ findings });
  const browser = await chromium.launch({ executablePath: process.env.VZF_CHROME });
  try {
    for (const [width, height] of [[1040, 531], [375, 667], [320, 568]]) {
      const page = await browser.newPage({ viewport: { width, height }, offline: true });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('request', request => errors.push(request.url()));
      page.setDefaultTimeout(4000);
      await page.setContent(html);
      const dialog = page.getByRole('dialog', { name: 'Education story' });
      const button = name => dialog.getByRole('button', { name, exact: true });
      const step = text => dialog.locator('.story-tools span').filter({ hasText: text }).waitFor();
      const content = dialog.locator('.story-page');
      await step('Step 1 of 3');
      // A click or locator.press would focus the slide and mask the opening bug.
      await page.keyboard.press('ArrowRight');
      await step('Step 2 of 3');
      expect(await content.locator('.edu-comparison .vzf-barrect').count()).toBe(10);
      await content.locator('blockquote button').focus();
      expect(await content.locator('tr[data-active=true] td').allTextContents()).toEqual(['2,327', '2,827']);
      await button('Read').click();
      await step('Finding 2 of 3');
      expect(await content.locator('article').count()).toBe(3);
      expect(await content.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight > el.clientHeight)).toBe(true);
      await page.keyboard.press('End');
      await step('Finding 3 of 3');
      await button('Slides').click();
      await step('Step 3 of 3');
      await page.keyboard.press('Home');
      await step('Step 1 of 3');
      await content.locator('blockquote button').filter({ hasText: 'Ras Al Khaimah' }).focus();
      expect(await content.locator('[data-region][data-education-cue]').getAttribute('data-region')).toBe('Ras Al Khaimah');
      expect(await content.locator('[data-region][aria-pressed=true]').getAttribute('data-region')).toBe('Sharjah');
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
      expect(errors).toEqual([]);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}, 30000);
