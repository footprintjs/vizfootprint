import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';
import { educationPage } from '../build.mjs';

const url = 'https://education.test/education';
const endpoint = url + '/chat';
const replies = [
  ['Dubai has the most listings, with 51.', 'Dubai'],
  ['Three listings have no emirate specified.', 'Unlisted'],
  ['Late reply for Dubai.', 'Dubai'],
];

it('links map and bar cues without moving the selection or reviving a stale answer', async () => {
  const html = await educationPage({ live: true });
  const browser = await chromium.launch({ executablePath: process.env.VZF_CHROME });
  const delayed = Promise.withResolvers();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 812 } });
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
      return route.fulfill({ json: { text, targets: [target], next: 'opaque-' + (index + 1),
        calls: ['chart_context', 'point_at_mark'] } });
    });
    // Even an answer that races past cancellation must not move the pointer.
    await page.addInitScript(() => {
      const send = window.fetch.bind(window);
      window.fetch = (resource, init) => send(resource, { ...init, signal: null });
    });
    await page.goto(url);
    await page.getByRole('button', { name: 'Map', exact: true }).click();
    const bar = label => page.locator(`.plot .vzf-bar [aria-label^="select ${label} ("]`);
    const region = name => page.locator(`.geo-plot [data-region="${name}"]`);
    const cues = page.locator('.geo-plot [data-region][data-education-cue], .plot .vzf-bar [data-education-cue]');
    const linked = async (label, name = label) => {
      await bar(label).and(cues).waitFor();
      if (name) await region(name).and(cues).waitFor();
      expect(await cues.count()).toBe(name ? 2 : 1);
    };
    const retired = () => cues.first().waitFor({ state: 'detached' });
    const selection = async name => {
      expect(await bar(name).getAttribute('aria-pressed')).toBe('true');
      expect(await region(name).getAttribute('aria-pressed')).toBe('true');
    };
    const box = page.getByRole('textbox', { name: 'Question about the chart' });
    const ask = async question => { await box.fill(question); await box.press('Enter'); };
    await bar('Sharjah').press('Enter');
    await box.focus();
    await bar('Dubai').hover();
    await linked('Dubai');
    await page.mouse.move(1, 1);
    await retired();
    // A multipart region's bounding-box centre can be outside its polygons.
    const hit = await region('Dubai').evaluate(shape => {
      const bounds = shape.getBoundingClientRect();
      for (let y = Math.ceil(bounds.top); y < bounds.bottom; y += 2) {
        for (let x = Math.ceil(bounds.left); x < bounds.right; x += 2) {
          if (document.elementFromPoint(x, y) === shape) return { x, y };
        }
      }
    });
    await page.mouse.move(hit.x, hit.y);
    await linked('Dubai');
    await page.mouse.move(1, 1);
    await retired();
    await region('Ras Al Khaimah').focus();
    await linked('RAK', 'Ras Al Khaimah');
    await bar('Unlisted').focus();
    await linked('Unlisted', null);
    await box.focus();
    await retired();
    await selection('Sharjah');

    await ask('Which emirate has the most institutions?');
    const note = page.locator('.vzf-pointer-note');
    const arrow = page.locator('.vzf-pointer-arrow:not([hidden])');
    await note.filter({ hasText: /Dubai.*51/ }).waitFor();
    await linked('Dubai');
    expect(await arrow.isVisible()).toBe(true);
    await selection('Sharjah');
    await retired();
    await arrow.waitFor({ state: 'hidden' });
    await ask('How many have no location?');
    await note.filter({ hasText: /Unlisted.*3/ }).waitFor();
    await linked('Unlisted', null);
    await selection('Sharjah');

    const sent = page.waitForRequest(endpoint);
    await ask('What about Dubai again?');
    await sent;
    await retired();
    await bar('Abu Dhabi').press('Enter');
    await box.focus();
    const arrived = page.waitForResponse(endpoint);
    delayed.resolve();
    await (await arrived).finished();
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    expect(await page.getByText(replies[2][0]).count()).toBe(0);
    expect(await cues.count()).toBe(0);
    expect(await note.isVisible()).toBe(false);
    await selection('Abu Dhabi');
    expect(turns.map(turn => turn.state.selected)).toEqual(['Sharjah', 'Sharjah', 'Sharjah']);
    expect(errors).toEqual([]);
  } finally {
    delayed.resolve();
    await browser.close();
  }
}, 30000);
