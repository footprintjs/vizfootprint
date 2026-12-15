import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from 'playwright-core';
import { educationPage } from '../../build.mjs';
import { openDirectory } from '../../query/directory.mjs';
import { chatHost } from '../host.mjs';

test('the next model request retains both area keys, and a bar-only change keeps the map', async t => {
  const db = await openDirectory();
  t.after(() => db.close());
  const browser = await chromium.launch({ executablePath: process.env.VZF_CHROME });
  t.after(() => browser.close());
  const html = await educationPage({ live: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 812 } });
  page.setDefaultTimeout(5000);
  const packets = [], turns = [];
  const host = chatHost({ async complete(request) {
    const { chart_context } = JSON.parse(request.messages.at(-1).content);
    turns.push(chart_context);
    return { content: chart_context.selectedCount + ' listings.', toolCalls: [], stopReason: 'end_turn',
      usage: { input: 40, output: 12 } };
  } }, { db });
  const url = 'https://education.test/education';
  await page.route('**/*', async route => {
    const request = route.request();
    if (request.url() === url) return route.fulfill({ contentType: 'text/html', body: html });
    if (request.url() !== url + '/chat') return route.abort();
    const post = request.postDataJSON();
    packets.push(post);
    const [status, result] = await host(post, new AbortController().signal);
    await route.fulfill({ status, json: result ?? {} });
  });
  await page.goto(url);
  await page.getByRole('button', { name: 'Map', exact: true }).click();
  await page.locator('[data-region="Sharjah"]').press('Enter');
  await page.locator('[data-region="Ras Al Khaimah"]').press('Shift+Space');
  const ask = async count => {
    await page.getByRole('button', { name: 'What’s selected?' }).click();
    await page.getByText(count + ' listings.', { exact: true }).waitFor();
  };
  await ask(15);
  await page.getByRole('button', { name: /^select Unlisted/ }).press('Shift+Enter');
  await ask(18);
  assert.deepEqual(turns.map(turn => turn.selection), [['Sharjah', 'RAK'], ['Sharjah', 'RAK', 'Unlisted']]);
  assert.deepEqual(packets.map(packet => packet.state.cursor), [3, 4]);
  const [first, second] = packets;
  assert.deepEqual(first.state.selected.values, ['Sharjah', 'Ras Al Khaimah']);
  assert.deepEqual(first.dashboard.charts.map(chart => chart.outline.values), [turns[0].selection, first.state.selected.values]);
  assert.equal(second.dashboard.kind, 'delta');
  assert.deepEqual(second.dashboard.changed.map(entry => entry.index), [0]);
  assert.deepEqual(second.dashboard.changed[0].chart.outline.values, turns[1].selection);
  const forged = structuredClone(first);
  forged.dashboard.charts[1].outline.values = ['Dubai'];
  assert.deepEqual(await host(forged, new AbortController().signal), [422]);
  assert.equal(turns.length, 2);
});
