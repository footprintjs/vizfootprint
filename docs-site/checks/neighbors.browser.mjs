import assert from 'node:assert/strict';

async function drag(page, touch, start, ...moves) {
  if (!touch) {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    for (const p of moves) await page.mouse.move(p.x, p.y, { steps: 5 });
    await page.mouse.up();
    return;
  }
  const cdp = await page.context().newCDPSession(page);
  try {
    for (const [type, touchPoints] of [['touchStart', [start]], ...moves.map(p => ['touchMove', [p]]), ['touchEnd', []]]) {
      await cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    }
  } finally {
    await cdp.detach();
  }
}

export async function neighbors(t, browser, port, width) {
  const mobile = width < 700;
  const page = await browser.newPage({ viewport: { width, height: mobile ? 780 : 960 }, hasTouch: mobile, isMobile: mobile });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(async () => { await page.close(); assert.deepEqual(errors, []); });
  page.setDefaultTimeout(8_000);
  await page.goto('http://127.0.0.1:' + port + '/vizfootprint/neighbors/');
  const heading = () => page.textContent('#heading');
  const ids = () => page.locator('#list button').allTextContents();
  const used = () => page.textContent('#used');
  const compare = async () => {
    await page.click('#compare');
    await page.getByText('All four matched', { exact: false }).waitFor();
    assert.equal(await page.locator('tbody tr').count(), 4);
  };
  const canvas = page.locator('#cursor');
  const fits = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const position = async (x, y) => {
    await canvas.evaluate(c => c.scrollIntoView({ block: 'center' }));
    const box = await canvas.boundingBox();
    return { x: box.x + box.width * x, y: box.y + box.height * y };
  };
  async function pin(x, y) {
    const pt = await position(x, y);
    if (mobile) await page.touchscreen.tap(pt.x, pt.y);
    else await page.mouse.click(pt.x, pt.y);
  }

  await page.waitForFunction(() => document.querySelector('#heading').textContent === '#001');
  assert.equal((await ids()).length, 5);
  assert.equal(await used(), 'Scan');
  await fits();
  if (!mobile) {
    const at = await position(.39, .49);
    await page.mouse.move(at.x, at.y);
    await page.locator('#probe').filter({ hasText: '#002' }).waitFor();
    assert.equal(await heading(), '#001');
    await pin(.01, .01);
    assert.equal(await heading(), '#001');
  }
  await pin(.39, .49);
  assert.equal(await heading(), '#002');
  await page.click('#plus');
  assert.equal((await ids()).length, 6);
  await page.click('#overlap');
  assert.deepEqual(await ids(), ['#0080.0 px', '#0090.0 px']);
  await compare();
  assert.match(await page.textContent('#comparison-status'), /2 results/);
  await pin(.754, .31);
  assert.equal(await heading(), '#008');
  await pin(.754, .31);
  assert.equal(await heading(), '#009');
  await drag(page, mobile, await position(.734, .29), await position(.774, .33));
  assert.equal(await heading(), '3 selected');
  assert.deepEqual((await ids()).map(row => row.slice(0, 4)), ['#007', '#008', '#009']);
  await page.selectOption('#tool', 'radius');
  await drag(page, mobile, await position(.754, .31), await position(.784, .31));
  assert.equal(await page.textContent('#role'), 'Radius selection');
  assert.equal(await heading(), '3 selected');
  await compare();
  await page.selectOption('#tool', 'lasso');
  await drag(page, mobile, await position(.73, .28), await position(.78, .28), await position(.754, .34));
  assert.equal(await page.textContent('#role'), 'Lasso selection');
  assert.equal(await heading(), '3 selected');
  await compare();
  await page.selectOption('#tool', 'box');
  await page.click('#clear');
  assert.equal(await heading(), 'No pin');
  await canvas.focus();
  for (const key of ['Enter', 'Space', 'Shift+ArrowRight', 'Shift+ArrowDown', 'Space']) await page.keyboard.press(key);
  assert.match(await heading(), / selected$/);
  await page.keyboard.press('Escape');
  assert.equal(await heading(), 'No pin');

  await page.selectOption('#count', '100000');
  await drag(page, mobile, await position(.98, .98), await position(.02, .02));
  assert.equal(await heading(), '100,000 selected');
  assert.equal(await used(), 'KD-tree');
  if (!mobile) await compare();
  await page.evaluate(() => {
    document.querySelector('#compare').click();
    document.querySelector('#next').click();
    document.querySelector('#list button').click();
  });
  assert.equal(await heading(), '#007');
  assert.ok(await page.isHidden('.compare table'));
  assert.equal(await used(), 'KD-tree');
  await page.selectOption('#count', '10000');
  await drag(page, mobile, await position(.40, .40), await position(.46, .46));
  assert.equal(await used(), 'KD-tree');
  await compare();
  assert.deepEqual(await page.locator('tbody td:nth-child(2)').allTextContents(), ['KD-tree', 'Scan', 'Grid', 'KD-tree']);
  await fits();
  await page.selectOption('#density', 'line');
  assert.equal(await used(), 'KD-tree');
  assert.ok(await page.isHidden('.compare table'));
  await compare();
  await page.selectOption('#density', 'clusters');
  await page.click('#overlap');
  for (const [strategy, label] of [['grid', 'Grid'], ['kd-tree', 'KD-tree'], ['scan', 'Scan']]) {
    await page.selectOption('#strategy', strategy);
    assert.equal(await used(), label);
    assert.deepEqual(await ids(), ['#0080.0 px', '#0090.0 px']);
  }
  await page.selectOption('#density', 'stacks');
  await page.click('[data-theme-switch]');
  await page.setViewportSize({ width: width + 20, height: 800 });
  await fits();
  assert.deepEqual(await ids(), ['#0080.0 px', '#0090.0 px']);
}
