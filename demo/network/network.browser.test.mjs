/**
 * ONE NETWORK, THREE DRAWINGS, THE SAME ACTS AND THE SAME WORDS. Each drawing gets the same presses, areas, keys and
 * walks from a real mouse, a real finger and a real keyboard. After every step the whole record, everything the
 * assistant reads and everything a screen reader was given is compared, character for character.
 */
import { chromium } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { networkPage } from './build.mjs';

const TOOLS = ['React', 'D3', 'Canvas'];
const NAMES = ['flour', 'water', 'starter', 'butter', 'salt', 'dough', 'bread', 'croissant', 'toast'];
const URL_OF = 'https://network.test/';
let browser, html;

beforeAll(async () => {
  html = await networkPage();
  browser = await chromium.launch({ executablePath: process.env.VZF_CHROME });
}, 120_000);
afterAll(() => browser?.close());

async function open(query) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, hasTouch: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.route('**/*', route => (route.request().url().startsWith(URL_OF) ? route.fulfill({ contentType: 'text/html', body: html }) : route.abort()));
  await page.goto(URL_OF + query);
  await page.waitForFunction('window.drawings');
  return { page, errors };
}

/** One drawing with its pointer and its keys. `steps` keeps what was there after each gesture. */
async function drive(page, tool) {
  const element = page.locator('section', { has: page.getByRole('heading', { name: tool, exact: true }) }).locator('svg, canvas');
  const { x, y } = await element.boundingBox();
  const places = await page.evaluate(name => {
    const { picture, nameOf } = window.drawings[name].host;
    return { nodes: picture.nodes.map(n => [nameOf(n.key), n.x, n.y]), edges: picture.edges.map(e => [e.middle.x, e.middle.y]) };
  }, tool);
  const node = (name, dx = 0, dy = 0) => { const [, left, top] = places.nodes.find(([n]) => n === name); return [x + left + dx, y + top + dy]; };
  const edge = i => [x + places.edges[i][0], y + places.edges[i][1]];
  const empty = [x + 5, y + 5];

  const read = () => page.evaluate(name => {
    const { host: { session, context }, heard } = window.drawings[name];
    return { records: session.log.records.map(({ ts, at, time, ...record }) => record), read: JSON.stringify(context.read()), heard: [...heard] };
  }, tool);
  const steps = [];
  /** Do it, wait until `added` steps were recorded and described, and keep what there is then. */
  async function step(name, gesture, added) {
    const before = (await read()).records.length;
    await gesture();
    await page.waitForFunction(([t, n]) => {
      const { session, context } = window.drawings[t].host, { records } = session.log;
      return records.length >= n && context.read().cursor === (records.at(-1)?.id ?? null);
    }, [tool, before + added]);
    await page.waitForTimeout(60); // what must not come would come now
    const now = await read();
    expect([tool, name, now.records.length - before]).toEqual([tool, name, added]);
    steps.push({ name, ...now });
    return now;
  }
  const press = (at, { hold = [] } = {}) => async () => {
    for (const k of hold) await page.keyboard.down(k);
    await page.mouse.click(...at);
    for (const k of hold) await page.keyboard.up(k);
  };
  const drag = (path, { lift = true } = {}) => async () => {
    await page.mouse.move(...path[0]);
    await page.mouse.down();
    for (const at of path.slice(1)) await page.mouse.move(...at, { steps: 4 });
    if (lift) await page.mouse.up();
  };
  const keys = (...names) => async () => { for (const name of names) await page.keyboard.press(name); };
  return { element, node, edge, empty, step, steps, press, drag, keys, read };
}

const around = (a, b) => [a, [b[0], a[1]], b, [a[0], b[1]]];

/** Everything a person can do, and the number of steps each gesture may record. */
async function everyGesture(page, tool) {
  const { element, node, edge, empty, step, steps, press, drag, keys } = await drive(page, tool);
  const mode = value => page.selectOption('#drag', value);

  await step('empty space, nothing selected', press(empty), 0);
  await step('a node', press(node('dough')), 1);
  await step('an edge', press(edge(0)), 1);
  await step('a walk', press(node('starter'), { hold: ['Alt'] }), 1);
  await step('a second node, with Shift', press(node('flour'), { hold: ['Shift'] }), 1);
  await step('empty space, with Shift', press(empty, { hold: ['Shift'] }), 0);
  await step('a press that began elsewhere', async () => {
    await page.mouse.move(5, 5);
    await page.mouse.down();
    await page.mouse.move(...node('bread'), { steps: 4 });
    await page.mouse.up();
  }, 0);
  await step('a press that ended on another node', drag([node('bread'), node('toast')]), 0);
  await step('hover', async () => { for (const name of NAMES) await page.mouse.move(...node(name)); }, 0);
  await step('empty space', press(empty), 1);
  await step('empty space again', press(empty), 0);

  await mode('box');
  await step('a box', drag([node('croissant', -60, -30), node('bread', 60, 30)]), 1);
  await step('a box over nothing', drag([empty, [empty[0] + 8, empty[1] + 8]]), 0);
  await step('an area given up', async () => {
    await drag([empty, node('toast', 60, 30)], { lift: false })();
    await page.keyboard.press('Escape');
    await page.mouse.move(...node('dough'), { steps: 4 });
    await page.mouse.up();
  }, 0);
  await step('one out of several, in area mode', press(node('bread'), { hold: ['Shift'] }), 1);
  await mode('lasso');
  await step('a line around nodes', drag(around(node('flour', -60, -26), node('starter', 60, 30))), 1);
  const input = await page.context().newCDPSession(page);
  const fingers = async (type, ...at) => { await input.send('Input.dispatchTouchEvent', { type, touchPoints: at.map(([left, top], id) => ({ x: left, y: top, id })) }); };
  const pinch = async () => {
    const [from, to] = [node('flour'), node('dough')];
    await fingers('touchStart', from);
    await fingers('touchStart', from, to);
    for (const d of [10, 20, 30]) await fingers('touchMove', [from[0] - d, from[1] - d], [to[0] + d, to[1] + d]);
    await fingers('touchEnd');
  };
  await step('a pinch, in area mode', pinch, 0);
  await mode('nearest');
  await step('a pinch', async () => {
    await pinch();
    expect(await page.evaluate(() => visualViewport.scale)).toBeGreaterThan(1); // the page took it
    await input.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
  }, 0);
  await step('a finger', () => page.touchscreen.tap(...node('salt')), 1);
  await step('the same finger again', () => page.touchscreen.tap(...node('salt')), 1);

  await page.locator('#drag').focus();
  await step('into the drawing', () => element.focus(), 0);
  await step('to an edge and on', keys('Home', 'ArrowRight', 'ArrowDown', 'ArrowRight'), 0);
  await step('Enter', keys('Enter'), 1);
  await step('another node, with Shift and Enter', keys('ArrowUp', 'Shift+Enter', 'ArrowDown'), 1);
  await step('Alt and Enter', keys('Alt+Enter'), 1);
  await step('an edge', keys('ArrowRight', 'Space'), 1);
  await step('Escape', keys('Escape'), 0);
  await step('Delete', keys('Delete'), 1);
  await step('Delete again', keys('Delete'), 0);
  return steps;
}

describe('one network, drawn with React, with D3 and on a canvas', () => {
  for (const [keys, query, type] of [['text', '', 'string'], ['number', '?keys=numbers', 'number']]) {
    it(`records the same acts and gives the same words, on ${keys} keys`, async () => {
      const { page, errors } = await open(query);
      const react = await everyGesture(page, 'React');
      for (const tool of ['D3', 'Canvas']) expect(await everyGesture(page, tool)).toEqual(react);
      const { records, read } = react.at(-1);
      expect(records.map(({ kind, viewId }) => `${kind} ${viewId}`)).toMatchInlineSnapshot(`
        [
          "point recipe~items",
          "point recipe~steps",
          "neighbourhood recipe~steps",
          "match recipe~items",
          "point selections:clear",
          "match recipe~items",
          "match recipe~items",
          "match recipe~items",
          "point recipe~items",
          "point recipe~items",
          "point recipe~items",
          "match recipe~items",
          "neighbourhood recipe~steps",
          "point recipe~steps",
          "point selections:clear",
        ]
      `);
      expect(typeof records[0].value).toBe(type);
      expect(JSON.parse(read).charts[0]).toMatchObject({ kind: 'network', marks: 20, omitted: 2, details: { nodesWithoutKey: 1, edgesWithoutNode: 1, directed: true } });
      expect(errors).toEqual([]);
      await page.close();
    }, 120_000);
  }

  it('reaches every node and every edge by key, and says each one', async () => {
    const { page } = await open('');
    const spoken = [];
    for (const tool of TOOLS) {
      const { element, read } = await drive(page, tool);
      const key = async name => { await page.keyboard.press(name); return (await read()).heard.at(-1); };
      await element.focus();
      const reached = new Set([await key('Home')]);
      let at = [...reached][0];
      for (let i = 0; i < NAMES.length; i += 1) {
        reached.add(at);
        for (let words = await key('ArrowRight'); words.startsWith('Edge') && !reached.has(words); words = await key('ArrowDown')) reached.add(words);
        await key('Escape');
        at = await key('ArrowDown');
      }
      expect([...reached].filter(words => !words.startsWith('Edge')).map(words => words.split('.')[0]).sort()).toEqual([...NAMES].sort());
      expect([...reached].filter(words => words.startsWith('Edge')).sort()).toHaveLength(11);
      expect((await read()).records).toEqual([]);
      spoken.push((await read()).heard);
    }
    expect(spoken[1]).toEqual(spoken[0]);
    expect(spoken[2]).toEqual(spoken[0]);
    await page.close();
  }, 120_000);

  it('gives the assistant no name when names are kept from it', async () => {
    const { page } = await open('?names=hidden');
    for (const tool of TOOLS) {
      const steps = await everyGesture(page, tool);
      for (const { name, read } of steps) for (const item of [...NAMES, 'yeast', 'unnamed']) expect([tool, name, item, read.includes(item)]).toEqual([tool, name, item, false]);
    }
    await page.close();
  }, 120_000);

  it('leaves Ctrl and a press to the menu on a Mac, and adds elsewhere', async () => {
    const { page } = await open('');
    for (const tool of TOOLS) {
      const { node, empty, step, press } = await drive(page, tool);
      await step('a node', press(node('dough')), 1);
      await step('another node, with Ctrl', press(node('flour'), { hold: ['Control'] }), process.platform === 'darwin' ? 0 : 1);
      await step('empty space, with Ctrl', press(empty, { hold: ['Control'] }), 0);
    }
    await page.close();
  }, 60_000);

  it('shows what is selected and where the keyboard is', async () => {
    const { page } = await open('');
    for (const tool of TOOLS) {
      const { element, node, step, press, keys } = await drive(page, tool);
      const plain = await element.screenshot();
      await step('a node', press(node('dough')), 1);
      const selected = await element.screenshot();
      expect(selected.equals(plain)).toBe(false);
      await element.focus();
      await step('a key', keys('Home'), 0);
      expect((await element.screenshot()).equals(selected)).toBe(false);
      if (tool !== 'Canvas') expect([await element.locator('.node.selected').textContent(), await element.locator('.node.focused').textContent()]).toEqual(['dough', 'flour']);
    }
    await page.close();
  }, 60_000);
});
