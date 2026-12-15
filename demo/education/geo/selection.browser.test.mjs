import { inside } from './inside.browser.mjs';
import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';
import { educationPage } from '../build.mjs';
import { verify } from '../live/evidence.mjs';
import { receiveScreen } from '../live/screen.mjs';
import { initial } from '../measurements.mjs';

it('keeps a set across the map, bars, directory, verified question and saved story', async () => {
  const browser = await chromium.launch({ executablePath: process.env.VZF_CHROME });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 812 }, offline: true });
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => errors.push(request.url()));
    await page.setContent(await educationPage());
    const button = name => page.getByRole('button', { name, exact: true });
    const bar = label => page.locator(`.plot .vzf-bar [aria-label^="select ${label} ("]`);
    const region = name => page.locator(`.geo-card [data-region="${name}"]`);
    const pressed = async (scope, marks) => {
      const chosen = scope.locator('[aria-pressed=true]');
      expect(await chosen.count()).toBe(marks.length);
      for (const name of marks) expect(await chosen.and(scope.locator(`[data-region="${name}"], [aria-label^="select ${name} ("]`)).count()).toBe(1);
    };
    await button('Map').click();
    await region('Sharjah').press('Enter');
    const hit = await inside(region('Dubai'));
    await page.keyboard.down('Shift');
    await page.mouse.click(hit.x, hit.y);
    await page.keyboard.up('Shift');
    expect(await page.locator('.geo-card [data-region]').count()).toBe(7);
    await pressed(page.locator('.geo-card'), ['Sharjah', 'Dubai']);
    await pressed(page.locator('.plot'), ['Sharjah', 'Dubai']);
    expect(await page.locator('.caption').innerText()).toContain('62 of 96');
    await button('Open full map').click();
    await page.locator('.geo-directory li').first().waitFor();
    expect(await page.locator('.geo-directory li').count()).toBe(62);
    await button('Close').click();

    await button('Show my selection').click();
    await button('Save to story').waitFor();
    const reply = page.locator('.bubble.bot');
    expect(await reply.locator('p').innerText()).toContain('Dubai · 51, Sharjah · 11. Total · 62');
    const { bars, chart: dashboard } = JSON.parse(await reply.locator('pre').textContent());
    const state = { ...initial('map'), selected: { values: ['Sharjah', 'Dubai'] }, cursor: 3 };
    const context = verify({ state, bars });
    expect(context.selection).toEqual(['Sharjah', 'Dubai']);
    expect(receiveScreen({ state, dashboard, layout: 'map' }, null, context).snapshot.charts).toHaveLength(2);

    await page.locator('.assistant summary').filter({ hasText: 'shown' }).waitFor();
    await button('Save to story').click();
    await button('Clear focus').click();
    await button('Story · 1').click();
    await pressed(page.locator('.story-finding .story-geo'), ['Sharjah', 'Dubai']);
    await pressed(page.locator('.story-finding figure'), ['Sharjah', 'Dubai']);
    await button('▶ Replay').click();
    await page.locator('.story-geo [data-region="Sharjah"][data-education-cue]').waitFor();
    await button('Open live view').click();
    await pressed(page.locator('.geo-card'), ['Sharjah', 'Dubai']);

    await bar('Sharjah').press('Shift+Space');
    await bar('Unlisted').press('Shift+Enter');
    await region('Ras Al Khaimah').press('Control+Enter');
    await pressed(page.locator('.plot'), ['Dubai', 'Unlisted', 'RAK']);
    await pressed(page.locator('.geo-card'), ['Dubai', 'Ras Al Khaimah']);
    await button('Open full map').click();
    await page.locator('.geo-directory li').first().waitFor();
    expect(await page.locator('.geo-directory li').count()).toBe(58);
    await button('Close').click();
    await bar('Dubai').press('Enter');
    await pressed(page.locator('.geo-card'), ['Dubai']);
    await region('Dubai').press('Enter');
    await pressed(page.locator('.plot'), []);

    // An agent can finish while a viewer is exploring a different region.
    await page.getByRole('textbox', { name: 'Question about the chart' }).fill('Show Dubai');
    await region('Sharjah').focus();
    await page.locator('.assistant form').evaluate(form => form.requestSubmit());
    await page.locator('[data-region="Dubai"][data-vzf-preview="guide"]').waitFor();
    await page.locator('[data-region="Sharjah"][data-vzf-preview="viewer"]').waitFor();
    expect(await bar('Sharjah').getAttribute('data-vzf-preview')).toBe('viewer');
    await pressed(page.locator('.plot'), []);
    expect(errors).toEqual([]);
  } finally { await browser.close(); }
});
