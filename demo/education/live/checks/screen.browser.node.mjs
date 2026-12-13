import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from 'playwright-core';
import { applyDashboardUpdate } from 'vizfootprint-ui';
import { educationPage } from '../../build.mjs';
import { openDirectory } from '../../query/directory.mjs';
import { chatHost } from '../host.mjs';

const url = 'https://education.test/education';
const endpoint = url + '/chat';
const payloads = request => request.messages.filter(m => m.role === 'user').map(m => JSON.parse(m.content));

test('a browser selection changes one chart on the next request and after a tool result', async t => {
  const db = await openDirectory();
  t.after(() => db.close());
  const browser = await chromium.launch({ executablePath: process.env.VZF_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1340, height: 820 } });
  const html = await educationPage({ live: true });
  const requests = [], posts = [], replies = [], errors = [];
  const first = 'Dubai has 51 listings.';
  const second = 'Unlisted has 3 listings.';
  const offer = 'Approve the proposed comparison?';
  const added = 'The comparison covers both groups.';
  const compact = 'The main chart shows annual totals.';
  let reads = 0;
  const host = chatHost({ async complete(request) {
    const n = requests.push(request);
    const usage = { input: 40, output: 12 };
    if (n === 2) return { content: '', usage, stopReason: 'tool_use',
      toolCalls: [{ name: 'point_at_mark', args: { labels: ['Unlisted'] }, id: 'selected' }] };
    if (n === 4) return { content: '', usage, stopReason: 'tool_use',
      toolCalls: [{ name: 'add_chart', args: { goal: 'compare' }, id: 'panel' }] };
    const content = { 1: first, 3: second, 5: offer, 6: added, 7: compact }[n];
    return { usage, content, toolCalls: [], stopReason: 'end_turn' };
  } }, { db: { ...db, details() { reads++; return db.details(); } } });
  page.setDefaultTimeout(5000);
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', async route => {
    const req = route.request();
    if (req.url() === url) return route.fulfill({ contentType: 'text/html', body: html });
    if (req.url() !== endpoint) return route.abort();
    const post = req.postDataJSON();
    posts.push(post);
    const [status, result] = await host(post, new AbortController().signal);
    replies.push(status);
    return route.fulfill({ status, json: result ?? {} });
  });
  await page.goto(url);
  const button = name => page.getByRole('button', { name });
  const box = page.getByRole('textbox', { name: 'Question about the chart' });
  async function ask(question, answer) {
    await box.fill(question);
    await box.press('Enter');
    await page.locator('.bubble.bot p').last().filter({ hasText: answer }).waitFor();
  }
  await button('Map').click();
  await ask('Which emirate has the most listings?', first);
  const bar = button(/^select Unlisted/i);
  await bar.press('Enter');
  await ask('How many are selected now?', second);
  await page.locator('.vzf-pointer-note').filter({ hasText: /Unlisted.*3/ }).waitFor();
  assert.equal(await bar.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(errors, []);
  assert.deepEqual(replies, [200, 200]);
  assert.equal(reads, 2);
  assert.equal(requests.length, 3);
  assert.deepEqual(posts.map(post => post.dashboard.kind), ['full', 'delta']);
  const [origin] = payloads(requests[0]);
  const [history, current] = payloads(requests[1]);
  assert.equal(origin.dashboard.kind, 'full');
  assert.deepEqual(history.dashboard, origin.dashboard);
  assert.equal(history.question, origin.question);
  assert.equal(current.chart_context.barsFromRevision, origin.dashboard.revision);
  assert.equal(current.chart_context.bars, undefined);
  assert.equal(current.chart_context.descending, undefined);
  assert.deepEqual(history.measurements.columns, ['bar', 'count', 'area']);
  assert.deepEqual(history.measurements.rows, origin.chart_context.bars.map(b => [b.bar, b.count, b.area]));
  assert.deepEqual(history.measurements.descending, origin.chart_context.descending.map(r => r.labels));
  assert.equal(JSON.stringify([history, current]).includes('pointerReceipt'), false);
  assert.equal(current.dashboard.kind, 'delta');
  assert.equal(current.dashboard.base, origin.dashboard.revision);
  assert.deepEqual(current.dashboard.changed.map(({ index }) => index), [0]);
  const original = applyDashboardUpdate(undefined, origin.dashboard);
  const changed = applyDashboardUpdate(original, current.dashboard);
  assert.deepEqual(changed.charts[0].outline.values, ['Unlisted']);
  assert.equal(changed.charts[1], original.charts[1]);
  assert.equal(changed.charts[1].viewId, 'emirate-map');
  assert.equal(current.previousView.focus, null);
  assert.equal(current.chart_context.selection, 'Unlisted');
  assert.equal(current.chart_context.directoryEvidence.withoutEmirate, 3);
  assert.deepEqual(payloads(requests[2]), [history, current]);
  assert.equal(requests[2].messages.at(-1).toolCallId, 'selected');
  t.diagnostic('Map selection → one changed bar chart, one retained map, two DuckDB reads and three provider requests.');

  await button('Higher education').click();
  await ask('Compare by gender', offer);
  await button('Add chart').click();
  await page.locator('.extra-large .edu-comparison').waitFor();
  await ask('Which groups can I see?', added);
  assert.equal(posts[3].layout, 'extra');
  const extra = JSON.parse(requests.at(-1).messages.at(-1).content);
  assert.equal(extra.dashboard.kind, 'full');
  assert.equal(extra.chart_context.barsFromRevision, undefined);
  assert.equal(extra.chart_context.bars.length, 5);
  assert.deepEqual(extra.dashboard.charts.map(c => c.viewId), ['comparison', 'extra']);
  assert.equal(extra.chart_context.comparison.bars.length, 10);
  for (const post of [posts[0], posts[3]]) {
    const dashboard = { ...post.dashboard, charts: post.dashboard.charts.slice(0, 1) };
    assert.deepEqual(await host({ ...post, dashboard }, new AbortController().signal), [422]);
  }
  assert.equal(requests.length, 6);
  await page.setViewportSize({ width: 375, height: 820 });
  await page.locator('.extra-large .edu-comparison').waitFor({ state: 'detached' });
  await ask('What is the main chart showing?', compact);
  assert.equal(posts[4].layout, 'compact');
  assert.equal(posts[4].dashboard.kind, 'full');
  assert.deepEqual(posts[4].dashboard.charts.map(c => c.viewId), ['comparison']);
  assert.deepEqual(errors, []);
  t.diagnostic('Missing map or added comparison refused. A collapsed comparison on a phone accepts a fresh full of the primary bars.');
});
