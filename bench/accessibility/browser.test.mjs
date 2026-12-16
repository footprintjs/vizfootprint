import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { pageHTML, tasks } from './page.mjs';
import { checkTextContrast } from './textContrast.mjs';

let browser, html;
beforeAll(async () => {
  html = await pageHTML();
  browser = await chromium.launch({ executablePath: process.env.VZF_CHROME });
});
afterAll(async () => { await browser?.close(); });

// Ask Chromium for the exposed names, descriptions and states, including focus.
// DOM attributes alone can be present on an entirely hidden subtree.
async function controls(page) {
  const session = await page.context().newCDPSession(page);
  async function tree() {
    const { nodes } = await session.send('Accessibility.getFullAXTree');
    return nodes.filter(node => !node.ignored).map(node => ({
      role: node.role.value, name: node.name?.value, value: node.value?.value,
      description: node.description?.value,
      ...Object.fromEntries((node.properties ?? []).map(p => [p.name, p.value.value])),
    }));
  }
  return {
    page, tree,
    async keys(...keys) { for (const key of keys) await page.keyboard.press(key); },
    async focus(role, name, state = {}) {
      const focused = (await tree()).filter(node => node.focused && node.role !== 'RootWebArea');
      expect(focused).toHaveLength(1);
      expect(focused[0]).toMatchObject({ role, name, ...state });
    },
    async received(...values) {
      expect(JSON.parse(await page.locator('pre').textContent())).toEqual(values);
    },
  };
}

function toggle(group, label, value, description) {
  return async ({ tree, keys, focus, received }) => {
    if (group) expect(await tree()).toContainEqual(expect.objectContaining({ role: 'group', name: group }));
    await focus('button', label, { pressed: 'false', ...(description && { description }) });
    await keys('Enter');
    await focus('button', label, { pressed: 'true' });
    await received(value);
    await keys('Space');
    await focus('button', label, { pressed: 'false' });
    await received(value, null);
  };
}

const checks = {
  Bar: toggle('count by desk', 'select North (8)', 'North'),
  Box: toggle('box plot of minutes by desk', 'desk North · 9 rows · median 4', 'North'),
  Heatmap: toggle('rows by minutes and desk', 'minutes 2–5 and desk North · 8 rows', [[2, 5], 'North']),
  Line: toggle('minutes over day', 'Select series North', 'North'),
  Map: toggle('rows by region', 'North · 8 rows', 'North'),
  Network: toggle('Routes between desks', 'North · 1 link', 'North'),

  async Icons(ctx) {
    await toggle(null, 'Occupied. 7 of 12 seats.', 7, 'North wing only.')(ctx);
    expect((await ctx.tree()).filter(n => n.role === 'image')).toEqual([]);
    await ctx.keys('Tab');
    await ctx.focus('button', 'Clear history');
  },

  async Headline({ tree, focus }) {
    const images = (await tree()).filter(n => n.role === 'image').map(n => n.name);
    expect(images).toEqual(['Wait. 8 minutes. Comparison unavailable. Units differ.']);
    await focus('button', 'Clear history');
  },

  async Unavailable({ tree, focus, keys, received }) {
    await focus('button', 'Wait. 8 minutes.', { description: 'Pilot desk only.' });
    await keys('Tab', 'Enter');
    await focus('button', 'Withdraw value');
    const nodes = await tree();
    const text = nodes.filter(n => n.role === 'StaticText').map(n => n.name).join('');
    expect(text).toMatch(/Wait\.\s+Value unavailable\./);
    expect(text).not.toMatch(/Pilot desk|8 minutes/);
    expect(nodes.filter(n => n.role === 'button').map(n => n.name).sort()).toEqual(['Clear history', 'Withdraw value']);
    await keys('Shift+Tab');
    await focus('combobox', 'Example');
    await received();
  },

  async Overview({ page, tree, keys, focus, received }) {
    const initial = await tree();
    expect(initial).toContainEqual(expect.objectContaining({ role: 'region', name: 'Orders by desk' }));
    expect(initial).toContainEqual(expect.objectContaining({ role: 'status', live: 'polite', atomic: true }));
    expect(initial.some(n => n.role === 'table')).toBe(false);
    await focus('button', 'select North (8)');
    await keys('Enter', 'Tab', 'Tab', 'Tab');
    await focus('DisclosureTriangle', 'View data table', { expanded: false });
    await keys('Enter');
    await focus('DisclosureTriangle', 'View data table', { expanded: true });
    const open = await tree();
    expect(open).toContainEqual(expect.objectContaining({ role: 'table', name: 'Orders by desk · measured marks' }));
    expect(open.filter(n => n.role === 'columnheader').map(n => n.name)).toEqual(['Mark', 'Value (orders)', 'Selection']);
    const rows = nodes => nodes.filter(n => ['rowheader', 'cell'].includes(n.role)).map(n => n.name);
    expect(rows(open)).toEqual(['North', '8', 'selected', 'West', '3', 'none']);
    await keys('Tab', 'Enter', 'Enter');
    expect(rows(await tree())).toEqual(['North', '10', 'selected', 'West', '3', 'none']);
    const status = page.getByRole('status');
    await expect.poll(() => status.textContent(), { timeout: 5000 }).toContain('North, 10 orders. selected');
    expect(await tree()).toContainEqual(expect.objectContaining({ role: 'StaticText', name: await status.textContent() }));
    await focus('button', 'Add an order to North');
    await keys('Shift+Tab', 'Space');
    await focus('DisclosureTriangle', 'View data table', { expanded: false });
    await received('North');
  },

  async Empty({ tree, focus, keys }) {
    expect(await tree()).toContainEqual(expect.objectContaining({
      role: 'group', name: 'count by desk — nothing is drawn: no rows',
    }));
    await focus('button', 'Encode the category axis (currently desk)');
    await keys('Tab');
    await focus('button', 'Clear history');
  },

  async Missing({ tree, keys, focus }) {
    const nodes = await tree();
    expect(nodes).toContainEqual(expect.objectContaining({
      role: 'group', name: 'count by desk — 1 row draws nothing: 1 has no value to draw',
    }));
    expect(nodes.filter(n => n.role === 'button' && n.name.startsWith('select ')).map(n => n.name))
      .toEqual(['select North (8)', 'select West (0)']);
    await keys('Tab');
    await focus('button', 'select West (0)');
  },

  async Histogram({ keys, focus, received }) {
    await focus('button', 'minutes 0–5 (8 rows)');
    await keys('Tab', 'Tab');
    await focus('button', 'Select a range of minutes', { description: expect.stringContaining('preview') });
    await keys('Enter');
    await focus('slider', 'minutes, from', { value: 0, valuemax: 10 });
    await keys('ArrowRight');
    await focus('slider', 'minutes, from', { value: 5, valuetext: '5' });
    await keys('Tab');
    await focus('slider', 'minutes, to', { value: 10, valuemin: 5, description: expect.stringContaining('Escape') });
    await keys('Escape');
    await focus('button', 'Select a range of minutes');
    await received();
    await keys('Space', 'ArrowRight', 'Enter');
    await received([5, 10]);
  },

  async Scatter({ tree, keys, focus, received }) {
    const images = (await tree()).filter(n => n.role === 'image').map(n => n.name);
    expect(images).toEqual(['North · a · x 1 · y 4', 'West · b · x 1 · y 4']);
    await focus('button', 'Select a range of x');
    await keys('Shift+Tab');
    await focus('combobox', 'Example');
    await received();
  },

  async Table({ page, tree, keys, focus, received }) {
    expect(await tree()).toContainEqual(expect.objectContaining({ role: 'table', name: 'Wait by desk' }));
    await focus('row', 'row North');
    await keys('ArrowUp', 'ArrowRight');
    await focus('columnheader', 'sort by minutes');
    await checkTextContrast(page, true);
    await keys('Enter', 'ArrowDown');
    await focus('row', 'row West');
    await keys('Enter');
    await focus('row', 'row West selected');
    await received('West');
  },
};

const names = Object.keys(checks);

it('keeps the README badge, guide, and manual example picker aligned with the checks', async () => {
  const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');
  const badge = read('../../README.md').split('\n').find(line => line.includes('/badge/accessibility-'));
  expect(badge).toContain('bench/accessibility/README.md"');
  expect(badge).toContain(`alt="Accessibility checks in Chromium, ${names.length} examples"`);
  expect(badge).toContain(`/badge/accessibility-${names.length}_Chromium_examples-`);
  expect(tasks.map(([name]) => name).sort()).toEqual([...names].sort());
  const page = await browser.newPage();
  try {
    await page.setContent(html);
    await page.getByRole('combobox').waitFor();
    expect((await page.locator('option').allTextContents()).sort()).toEqual([...names].sort());
  } finally { await page.close(); }
});

it.each(names)('Chromium accessibility tree and keyboard — %s', async name => {
  const page = await browser.newPage({ viewport: { width: 320, height: 720 } });
  try {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setContent(html);
    const examples = page.getByRole('combobox', { name: 'Example' });
    await examples.selectOption(name);
    await examples.focus();
    const controlsForPage = await controls(page);
    await controlsForPage.keys('Tab');
    await checks[name](controlsForPage);
    if (await page.locator('svg text').count()) await checkTextContrast(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    expect(errors).toEqual([]);
  } finally {
    await page.close();
  }
});
