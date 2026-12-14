import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';
import { educationPage } from '../build.mjs';

// Colour alone is not a successful point. The browser must hit the expected
// path (or the bar's own button when there is no inline region).
function atRing(page) {
  return page.locator('.vzf-pointer-highlight:not([hidden])').evaluate(ring => {
    const box = ring.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return hit?.dataset.region ?? hit?.closest('[role="button"]')?.getAttribute('aria-label');
  });
}

const url = 'https://education.test/education';
const endpoint = url + '/chat';
const replies = [
  ['Dubai has the most listings, with 51.', 'Dubai'],
  ['Three listings have no emirate specified.', 'Unlisted'],
  ['Late reply for Dubai.', 'Dubai'],
  ['Late reply after reopening.', 'RAK'],
  ['Restored Sharjah.', 'Sharjah'],
];

it('links map and bar cues without moving the selection or reviving a stale answer', async () => {
  const html = await educationPage({ live: true });
  const browser = await chromium.launch({ executablePath: process.env.VZF_CHROME });
  const delayed = Promise.withResolvers(), replaced = Promise.withResolvers();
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
      if (index === 3) await replaced.promise;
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
    const cues = page.locator('.geo-plot [data-region][data-vzf-preview], .plot .vzf-bar [data-vzf-preview]');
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
    expect(await atRing(page)).toBe('Dubai');
    expect(turns[0].bars).toHaveLength(8);
    expect(Object.keys(turns[0].bars[0]).sort()).toEqual(['label', 'measure', 'selected']);
    expect(await arrow.isVisible()).toBe(true);
    await selection('Sharjah');
    await retired();
    await arrow.waitFor({ state: 'hidden' });
    await ask('How many have no location?');
    await note.filter({ hasText: /Unlisted.*3/ }).waitFor();
    await linked('Unlisted', null);
    expect(await atRing(page)).toBe('select Unlisted (3)');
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

    expect(turns.map(turn => turn.state.cursor)).toEqual([2, 2, 2]);
    expect(turns[0].dashboard.charts.map(chart => chart.viewId)).toEqual(['comparison', 'emirate-map']);
    expect(turns[0].dashboard.omittedCharts).toBe(0);

    // The inline reader was retired and replaced, even though the data and
    // selection are unchanged when the delayed reply finally arrives.
    const pending = page.waitForRequest(endpoint);
    await ask('Where is RAK?');
    await pending;
    await page.getByRole('button', { name: 'Open full map' }).click();
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    const resumed = page.waitForResponse(endpoint);
    replaced.resolve();
    await (await resumed).finished();
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    expect(await page.getByText(replies[3][0]).count()).toBe(0);
    expect(await cues.count()).toBe(0);
    await selection('Abu Dhabi');
    expect(turns[3].state.cursor).toBe(3);

    // Reopen an earlier selection after changing the chart. Preview gestures
    // and a refused point did not move the saved cursor.
    await page.getByRole('button', { name: 'Save to story' }).first().click();
    await page.getByRole('button', { name: 'Story · 1' }).click();
    await page.getByRole('button', { name: 'Open live view' }).click();
    await selection('Sharjah');
    await ask('What was restored?');
    await note.filter({ hasText: /Sharjah.*11/ }).waitFor();
    await linked('Sharjah');
    expect(turns[4].state).toMatchObject({ selected: 'Sharjah', cursor: 4 });
    expect(turns[4].dashboard.cursor).toBe(4);
    expect(errors).toEqual([]);
  } finally {
    delayed.resolve();
    replaced.resolve();
    await browser.close();
  }
}, 30000);

it('points directly to each inline region, withdraws access in the dialog and uses the compact chart alone', async () => {
  const html = await educationPage();
  const browser = await chromium.launch({ executablePath: process.env.VZF_CHROME });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 812 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => route.abort());
    await page.setContent(html);
    const button = name => page.getByRole('button', { name, exact: true });
    await button('Map').click();
    await button('select Sharjah (11)').press('Enter');
    const box = page.getByRole('textbox', { name: 'Question about the chart' });
    const ask = async label => {
      await box.fill('Show ' + label);
      await box.press('Enter');
      await page.locator('.bubble.bot p').filter({ hasText: label }).waitFor();
      await page.locator('.assistant summary').filter({ hasText: 'shown' }).waitFor();
    };
    for (const [label, area] of [
      ['Dubai', 'Dubai'], ['Abu Dhabi', 'Abu Dhabi'], ['Sharjah', 'Sharjah'], ['RAK', 'Ras Al Khaimah'],
      ['Ajman', 'Ajman'], ['UAQ', 'Umm Al Quwain'], ['Fujairah', 'Fujairah'],
    ]) {
      await ask(label);
      expect(await atRing(page)).toBe(area);
    }
    await button('Open full map').click();
    await page.locator('.assistant .prompts button').first().evaluate(el => el.click());
    await page.getByText(/I could not read the current chart/).waitFor();
    expect(await page.locator('.vzf-pointer-note').isVisible()).toBe(false);
    await button('Close').click();
    await ask('RAK');
    expect(await atRing(page)).toBe('Ras Al Khaimah');
    // A covered region cannot silently fall back to the bar.
    await page.addStyleTag({ content: '.geo-plot [data-region="Ajman"] { pointer-events: none }' });
    await box.fill('Show Ajman');
    await box.press('Enter');
    await page.locator('.assistant summary').filter({ hasText: 'could not display' }).waitFor();
    expect(await page.locator('[data-vzf-preview]').count()).toBe(0);
    await page.setViewportSize({ width: 375, height: 812 });
    await page.locator('.geo-plot').waitFor({ state: 'detached' });
    await ask('Dubai');
    expect(await atRing(page)).toBe('select Dubai (51)');
    expect(await button('select Sharjah (11)').getAttribute('aria-pressed')).toBe('true');
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
}, 30000);
