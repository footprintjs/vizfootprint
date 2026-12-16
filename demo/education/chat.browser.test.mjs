import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';
import { educationPage } from './build.mjs';

const url = 'https://education.test/education';
const endpoint = url + '/chat';
const replies = [
  ['ICT had 3,215 graduates in 2020.'],
  ['1,477 were women in 2020.', '2020'],
  ['Late reply for 2024.', '2024'],
  ['2,327 women graduated in the selected year.', '2022'],
  ['1,792 women graduated in 2021.'],
];

it('carries delivered chat across measures, retires an old picture and starts a clean chat', async () => {
  const html = await educationPage({ live: true });
  const browser = await chromium.launch({ executablePath: process.env.VZF_CHROME });
  const delayed = Promise.withResolvers();
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
    page.setDefaultTimeout(5000);
    const errors = [], turns = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', async route => {
      const request = route.request();
      if (request.url() === url) return route.fulfill({ contentType: 'text/html', body: html });
      if (request.url() !== endpoint || request.method() !== 'POST' || turns.length >= replies.length) {
        errors.push(request.url());
        return route.abort();
      }
      const index = turns.push(request.postDataJSON()) - 1;
      if (index === 2) await delayed.promise;
      const [text, target] = replies[index];
      return route.fulfill({ json: {
        text, targets: target ? [target] : [], next: 'opaque-' + (index + 1),
        calls: target ? ['chart_context', 'point_at_mark'] : ['chart_context'],
      } });
    });
    // Model an already dispatched response that the transport can no longer cancel.
    await page.addInitScript(() => {
      const send = window.fetch.bind(window);
      window.fetch = (resource, init) => send(resource, { ...init, signal: null });
    });
    await page.goto(url);
    const button = name => page.getByRole('button', { name });
    const selected = button(/^select 2022 /i);
    const box = page.getByRole('textbox', { name: 'Question about the chart' });
    const ask = async question => { await box.fill(question); await box.press('Enter'); };
    const reply = index => page.locator('.bubble.bot p').filter({ hasText: replies[index][0] });
    const cue = page.locator('.vzf-pointer-note');
    await button('Higher education').click();
    await selected.press('Enter');
    await page.locator('.ranking button').filter({ hasText: 'ICT' }).click();
    await ask('How many graduated in 2020?');
    await reply(0).waitFor();
    expect(turns[0].previous).toBeNull();
    expect(turns[0].bars).toContainEqual({ label: '2020', measure: 3215, selected: false });

    await button(/^Female graduates/).click();
    await ask('How many of those were women? Show me that bar.');
    await reply(1).waitFor();
    await cue.filter({ hasText: /2020.*1,477/ }).waitFor();
    expect(turns[1].state).toMatchObject({ tab: 'graduates', field: 'ict', metric: 'female', selected: '2022' });
    expect(turns[1].bars).toContainEqual({ label: '2022', measure: 2327, selected: true });
    expect(await selected.getAttribute('aria-pressed')).toBe('true');

    const sent = page.waitForRequest(endpoint);
    await ask('Show 2024.');
    await sent;
    await button(/^Male graduates/).click();
    await button(/^Female graduates/).click();
    const arrived = page.waitForResponse(endpoint);
    delayed.resolve();
    await (await arrived).finished();
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    expect(await reply(2).count()).toBe(0);
    expect(await cue.isVisible()).toBe(false);
    await ask('What about my selection?');
    await reply(3).waitFor();
    await cue.filter({ hasText: /2022.*2,327/ }).waitFor();
    expect(turns.map(turn => turn.previous)).toEqual([null, 'opaque-1', 'opaque-2', 'opaque-2']);

    await button('New chat').click();
    expect(await reply(3).count()).toBe(0);
    await ask('How many graduated in 2021?');
    await reply(4).waitFor();
    expect(turns[4].previous).toBeNull();
    expect(errors).toEqual([]);
  } finally {
    delayed.resolve();
    await browser.close();
  }
}, 30000);
