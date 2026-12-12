import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';
import { educationPage } from '../build.mjs';
import { initial, picture } from '../measurements.mjs';
import { extraChartId } from '../additions/catalog.mjs';

function saved(tab, selection, options, text, targets) {
  const state = { ...initial(tab), selected: selection, extra: extraChartId(tab), ...options };
  const { subject, label, rows } = picture(state);
  return {
    id: tab, state, question: 'How do they compare?', text, targets, scope: subject + ' · ' + label,
    bars: rows.map(({ category: label, count: measure }) => ({ label, measure, selected: label === selection })),
  };
}

const findings = [
  saved('graduates', '2022', { field: 'ict' }, 'In 2024, 3,019 women and 3,105 men graduated in ICT.', ['2024']),
  saved('map', 'Sharjah', {}, 'Dubai accounts for 53.13% of listings.', ['Dubai']),
  saved('schools', 'Public', {}, 'Private schools have 16.93 students per teacher.', ['Private']),
];

const expected = [
  ['2024', '3,019 female · 3,105 male graduates', ['3,019', '3,105'], 10, '2022'],
  ['Dubai', '53.13% of listings', ['53.13%'], 8, 'Sharjah'],
  ['Private', '16.93 students per teacher', ['16.93'], 2, 'Public'],
];

it('links saved comparisons to all and only the cited rows, preserving units and selection', async () => {
  const html = await educationPage({ findings });
  const browser = await chromium.launch({ executablePath: process.env.VZF_CHROME });
  try {
    for (const [width, height] of [[1440, 860], [1040, 531], [375, 667], [320, 568]]) {
      const page = await browser.newPage({ viewport: { width, height }, offline: true });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('request', request => errors.push(request.url()));
      page.setDefaultTimeout(4000);
      await page.setContent(html);
      const dialog = page.getByRole('dialog', { name: 'Education story' });
      await dialog.getByRole('button', { name: 'Read', exact: true }).click();
      for (const [i, [key, words, values, count, selected]] of expected.entries()) {
        const item = dialog.locator('article').nth(i);
        const table = item.getByRole('table', { name: /graduates|institutions|students per teacher/i });
        await table.waitFor();
        const chip = item.locator('.story-marks button').first();
        expect(await chip.innerText()).toBe(key + ' · ' + words);
        expect(await item.locator('figure').innerText()).not.toMatch(/6,124|793,295|Dubai · 51/);
        expect(await table.getByRole('cell').count()).toBe(count);
        expect(await table.locator('td:visible').count()).toBe(count);
        const plot = item.locator('.edu-comparison');
        const bars = plot.locator('.vzf-barrect');
        expect(await bars.count()).toBe(count);
        const pressed = bars.and(plot.locator('[aria-pressed=true]'));
        const chosen = await pressed.evaluateAll(els => els.map(el => el.getAttribute('aria-label')));
        expect(chosen.length).toBe(values.length);
        expect(chosen.every(name => name.includes(selected))).toBe(true);
        const lit = bars.and(plot.locator('[data-hovered=all]'));
        for (const target of [item.locator('blockquote button'), chip]) {
          await target.focus();
          await lit.first().waitFor();
          expect(await lit.count()).toBe(values.length);
          const names = await lit.evaluateAll(els => els.map(el => el.getAttribute('aria-label')));
          for (const [j, value] of values.entries()) {
            expect(names[j]).toContain(key);
            expect(names[j]).toContain(value.replace(/[,%]/g, ''));
          }
          expect(await table.locator('tr[data-active=true] td').allTextContents()).toEqual(values);
          await target.blur();
          await lit.first().waitFor({ state: 'detached' });
        }
        await chip.hover();
        await lit.first().waitFor();
        expect(await lit.count()).toBe(values.length);
        await page.mouse.move(0, 0);
        await lit.first().waitFor({ state: 'detached' });
        expect(await pressed.evaluateAll(els => els.map(el => el.getAttribute('aria-label')))).toEqual(chosen);
        const labels = await plot.locator('.vzf-barval:visible').evaluateAll(els => els.map(el => el.getBoundingClientRect().toJSON()));
        expect(labels).toHaveLength(count);
        for (const [index, a] of labels.entries()) {
          expect(labels.slice(index + 1).every(b => a.right <= b.left || a.left >= b.right ||
            a.top >= b.bottom || a.bottom <= b.top)).toBe(true);
        }
      }
      expect(await dialog.locator('.story-page').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      expect(errors).toEqual([]);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}, 30000);
