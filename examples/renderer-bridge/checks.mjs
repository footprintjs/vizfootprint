import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const ring = '.vzf-pointer-highlight:not([hidden])';
const pressed = 'svg [role=button][aria-pressed]';

// No locator.press or focus(). Each chart and its actual SVG buttons must
// participate in document order. Fail if a focus trap makes a target unreachable.
export async function tabTo(page, selector, reverse = false) {
  for (let i = 0; i < 20; i++) {
    if (await page.evaluate(s => document.activeElement.matches(s), selector)) return;
    await page.keyboard.press(reverse ? 'Shift+Tab' : 'Tab');
  }
  throw Error('Could not reach ' + selector + ' with Tab');
}

export async function checks(page) {
  const read = () => page.evaluate(() => window.demo.read());
  const before = await read();
  assert.equal(before.ok, true, JSON.stringify(before));
  assert.deepEqual(before.marks.map(m => [m.chart, m.label, m.measure, m.outline]),
    [19, 34, 23, 42, 7, 12, 4, 5].map((count, i) => [i < 4 ? 'c1' : 'c2', ['East','West','South','North'][i%4], count, 'none']));
  assert(!JSON.stringify(before).includes('private-'));
  const contextBytes = Buffer.byteLength(JSON.stringify(before));
  // Compare exactly what each caller saw except for the disposable identifiers.
  const neutral = structuredClone(before);
  neutral.snapshot = '0'.repeat(32);
  for (const row of neutral.marks) row.mark = row.mark.replace(before.snapshot.slice(0, 12), '0'.repeat(12));
  const normalizedContextSha256 = createHash('sha256').update(JSON.stringify(neutral)).digest('hex');

  const status = page.locator('output');
  const act = async (id, reverse = false) => {
    await tabTo(page, '#' + id, reverse);
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement.id), id);
  };
  const hits = [];
  async function show(expected, label) {
    await act('read', true);
    assert.equal(await status.textContent(), expected);
    await act('point');
    assert.equal(await status.textContent(), 'Highlighted. Selection unchanged.');
    const hit = await page.locator(ring).evaluate(el => {
      const box = el.getBoundingClientRect();
      const bar = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return [bar.closest('section')?.querySelector('h2').textContent, bar.getAttribute('aria-label')];
    });
    assert.equal(hit[0], 'Returns');
    assert(hit[1].includes(label + ' (12)'));
    assert.equal(await page.locator(pressed + '[aria-pressed=true]').count(), 0);
    hits.push('c2 ' + label);
  }
  const stale = {};
  async function refused(change) {
    assert.equal(await page.locator(ring).count(), 0);
    await act('point', true);
    assert.equal(await status.textContent(), 'refresh_context', change);
    assert.equal(await page.locator(ring).count(), 0);
    stale[change] = 'refresh_context';
  }

  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'read');
  await show('West had the most returns (12).', 'West');
  await act('update');
  await refused('redraw');
  assert.equal((await read()).marks[0].measure, 20);
  await act('ties');
  assert.deepEqual((await read()).marks.filter(m => m.measure === 12).map(m => [m.chart,m.label]),
    [['c1','West'], ['c2','West'], ['c2','South']]);
  const tied = 'West and South had the most returns (12).';
  await show(tied, 'West');

  await page.setViewportSize({ width: 375, height: 812 });
  await page.waitForFunction(() => {
    const charts = [...document.querySelectorAll('section svg')];
    return charts.length === 2 && charts.every(svg => svg.getBoundingClientRect().width === 333);
  }, undefined, { timeout: 3000 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'point');
  await refused('resize');
  await show(tied, 'West');
  await act('filter');
  await refused('filter');
  assert.deepEqual((await read()).marks.map(m => m.label), ['East','South','North','East','South','North']);
  await show('South had the most returns (12).', 'South');
  await act('access');
  await refused('revocation');
  assert.equal((await read()).reason, 'unavailable');
  await act('access');
  await show('South had the most returns (12).', 'South');

  await act('filter');
  await act('ties', true);
  const west = 'section:nth-child(2) ' + pressed + '[aria-label*="West"]';
  await tabTo(page, west);
  await page.keyboard.press('Enter');
  assert.deepEqual((await read()).marks.filter(m => m.outline !== 'none').map(m => [m.chart, m.label]), [['c2','West']]);
  await page.setViewportSize({ width: 1050, height: 810 });
  await page.waitForFunction(() => document.querySelector('section svg').getBoundingClientRect().width === 380);
  assert.equal(await page.locator(west).evaluate(el => el.matches(':focus-visible[aria-pressed=true]')), true);
  await page.keyboard.press('Space');
  assert.equal((await read()).marks.filter(m => m.outline !== 'none').length, 0);

  const controls = await page.evaluate(async () => {
    const d = window.demo;
    const page = await d.read({ chart:'c2', offset:1, limit:2 });
    const old = await d.read();
    const cover = document.createElement('div');
    cover.style.cssText = 'position:fixed;inset:0;background:white;z-index:10000';
    document.body.append(cover);
    const obscured = await d.point(old.snapshot, old.marks[5].mark);
    cover.remove();
    return { page: page.marks.map(m => m.measure), obscured: obscured.reason };
  });
  assert.deepEqual(controls, { page: [12, 4], obscured: 'not-seen' });
  return { contextBytes, normalizedContextSha256, hits, stale, ...controls };
}
