import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from 'playwright-core';
import { educationPage } from '../../build.mjs';
import { initial } from '../../measurements.mjs';
import { chatHost } from '../host.mjs';

test('a receipt belongs to one answer and carries only its server-requested labels', async () => {
  const input = { question: 'Show me the larger sector', previous: null, state: initial('schools'),
    bars: [{ label: 'Public', measure: 287725, selected: false }, { label: 'Private', measure: 793295, selected: false }] };
  const signal = new AbortController().signal;
  let prior;
  const host = chatHost(null, { run: turn => {
    prior = turn.prior;
    return { text: 'Private', targets: ['Private'], view: { dimension: 'Sector' } };
  } });
  const [, first] = await host(input, signal);
  const [, sibling] = await host(input, signal);
  first.targets[0] = 'Public';
  const follow = { ...input, previous: first.next, indicatedBars: ['Public'] };
  for (const shown of [undefined, ['Private'], first.next, sibling.pointerReceipt]) {
    await host({ ...follow, shown }, signal);
    assert.deepEqual(prior.view.indicatedBars, []);
  }
  await host({ ...follow, shown: first.pointerReceipt }, signal);
  assert.deepEqual(prior.view.indicatedBars, ['Private']);
  await host(follow, signal);
  assert.deepEqual(prior.view.indicatedBars, []);
});

test('follow-ups remember only pointers that fully landed on the delivered turn', async t => {
  const browser = await chromium.launch({ executablePath: process.env.VZF_CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1340, height: 820 }, reducedMotion: 'reduce' });
  const url = 'https://education.test/education';
  const html = await educationPage({ live: true });
  const posts = [], replies = [], requests = [];
  const signal = new AbortController().signal;
  const host = chatHost({ async complete(request) {
    requests.push(request);
    const usage = { input: 40, output: 12 };
    const message = request.messages.at(-1);
    if (message.role === 'user') {
      const { question } = JSON.parse(message.content);
      if (question.startsWith('Point')) {
        const labels = question.includes('both') ? ['Public', 'Private'] : ['Private'];
        return { usage, content: '', stopReason: 'tool_use',
          toolCalls: [{ id: String(requests.length), name: 'point_at_mark', args: { labels } }] };
      }
    }
    return { usage, content: 'The chart compares school sectors.', toolCalls: [], stopReason: 'end_turn' };
  } });
  page.setDefaultTimeout(5000);
  await page.route('**/*', async route => {
    if (route.request().url() === url) return route.fulfill({ contentType: 'text/html', body: html });
    if (route.request().url() !== url + '/chat') return route.abort();
    const post = route.request().postDataJSON();
    posts.push(post);
    const [status, json] = await host(post, signal);
    replies.push(json);
    return route.fulfill({ status, json });
  });
  await page.goto(url);
  const box = page.getByRole('textbox', { name: 'Question about the chart' });
  const summary = page.locator('.assistant summary');
  async function ask(question) {
    const next = summary.nth(await summary.count());
    await box.fill(question);
    await box.press('Enter');
    await next.waitFor();
    return next;
  }
  async function follow(expected) {
    const receipt = replies.at(-1).pointerReceipt;
    assert.ok(receipt);
    await ask('What about that sector?');
    assert.equal(posts.at(-1).shown, expected.length ? receipt : undefined);
    const request = requests.at(-1);
    assert.equal(request.messages.at(-2).content, 'The chart compares school sectors.');
    const current = JSON.parse(request.messages.at(-1).content);
    assert.deepEqual(current.previousView.indicatedBars, expected);
    const point = request.tools.find(tool => tool.name === 'point_at_mark');
    assert.deepEqual(point.inputSchema.properties.labels.items.enum, expected.length === 1 ? expected : ['Public', 'Private']);
    assert.ok(!JSON.stringify(request).includes(receipt));
  }

  await (await ask('Point to Private')).filter({ hasText: 'shown' }).waitFor();
  await page.getByRole('button', { name: /^Teachers/ }).click();
  await follow(['Private']);

  // Covering the chart blocks the real hit test, without changing its measured rows.
  const cover = () => page.addStyleTag({ content: '.plot .chart {position:relative} .plot .chart::after {content:"";position:absolute;inset:0;background:white}' });
  const mask = await cover();
  await (await ask('Point to Private')).filter({ hasText: 'could not display' }).waitFor();
  await mask.evaluate(node => node.remove());
  await follow([]);

  const pair = await ask('Point to both');
  const firstMark = page.locator('.vzf-pointer-note').filter({ hasText: 'Public' });
  await firstMark.waitFor();
  const secondMask = await cover();
  await pair.filter({ hasText: 'could not display' }).waitFor();
  await secondMask.evaluate(node => node.remove());
  await follow([]);

  await ask('Point to both');
  await firstMark.waitFor();
  await page.getByRole('button', { name: /^Students/ }).click();
  await follow([]);

  await (await ask('Point to both')).filter({ hasText: 'shown' }).waitFor();
  await follow(['Public', 'Private']);

  await (await ask('Point to Private')).filter({ hasText: 'shown' }).waitFor();
  await page.getByRole('button', { name: 'New chat' }).click();
  await ask('What about that sector?');
  assert.equal(posts.at(-1).previous, null);
  assert.equal(posts.at(-1).shown, undefined);
  assert.equal(requests.at(-1).messages.length, 1);
  assert.equal(JSON.parse(requests.at(-1).messages[0].content).previousView, undefined);
});
