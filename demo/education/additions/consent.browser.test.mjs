import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';
import { educationPage } from '../build.mjs';

// Control only the network timing. In particular, the next turn begins
// before the preceding comparison cue has timed out.
it('does not mistake a transient paired highlight for a changed dashboard during removal', async () => {
  const html = await educationPage({ live: true });
  const browser = await chromium.launch({ executablePath: process.env.VZF_CHROME });
  const url = 'https://education.test/education';
  const id = 'graduates-by-gender', title = 'ICT · Female and male graduates';
  const add = { action: 'add', title, id }, remove = { action: 'remove', title, id };
  const replies = [
    { text: 'Approve the comparison?', proposal: add },
    { text: 'The gap in 2024 was 86.', targets: ['2024'] },
    { text: 'Approve removal?', proposal: remove },
    { text: 'Remove this chart?', proposal: remove },
  ];
  const requests = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 800 } });
    page.setDefaultTimeout(5000);
    await page.route('**/*', async route => {
      if (route.request().url() === url) return route.fulfill({ contentType: 'text/html', body: html });
      if (route.request().url() !== url + '/chat') return route.abort();
      const i = requests.push(route.request().postDataJSON()) - 1;
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      return route.fulfill({ json: { next: String(i), calls: ['chart_context'], targets: [], ...replies[i] } });
    });
    await page.goto(url);
    const click = name => page.getByRole('button', { name, exact: true }).click();
    const box = page.getByRole('textbox', { name: 'Question about the chart' });
    const ask = async text => { await box.fill(text); await box.press('Enter'); };
    const selection = () => page.locator('.plot [aria-pressed=true]').getAttribute('aria-label');
    const panel = page.locator('.extra-large .edu-comparison');
    await click('Higher education');
    await page.locator('.ranking button').filter({ hasText: 'ICT' }).click();
    await page.locator('.plot .vzf-barrect[aria-label^="select 2022 ("]').click();
    const start = await selection();
    await ask('Compare by gender');
    await page.getByText('Approve the comparison?').waitFor();
    expect(await panel.count()).toBe(0);
    await click('Add chart');
    await panel.waitFor();
    await ask('What was the gap?');
    await panel.locator('tr[data-active=true]').waitFor();
    await ask('Remove the comparison');
    await page.getByText('Approve removal?').waitFor();
    expect(await panel.count()).toBe(1);
    await click('Decline');
    expect(await panel.count()).toBe(1);
    await ask('Remove it now');
    await click('Remove chart');
    await panel.waitFor({ state: 'detached' });
    expect(await selection()).toBe(start);
    expect(await page.locator('.ranking button[aria-pressed=true]').innerText()).toContain('ICT');
    expect(requests.map(req => req.state.extra)).toEqual([null, id, id, id]);
    expect(requests.map(req => req.previous)).toEqual([null, '0', '1', '2']);
  } finally { await browser.close(); }
}, 20000);
