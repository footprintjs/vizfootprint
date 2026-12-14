import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

// Build only against the supplied packages, in a clean consumer directory.
const { version } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
if (!process.argv[2]) throw Error(`Pass the directory containing the three ${version} archives`);
const archives = ['', '-ui', '-studio'].map(part => resolve(process.argv[2], `vizfootprint${part}-${version}.tgz`));
const cwd = mkdtempSync(join(tmpdir(), 'viz-host-'));
let browser;
try {
  writeFileSync(join(cwd, 'package.json'), '{"private":true}');
  execFileSync('npm', ['install', '--ignore-scripts', '--strict-peer-deps', '--prefer-offline', '--no-audit', '--no-fund',
    ...archives, 'footprintjs@14.6.0', 'foottrace@2.3.2', 'react@18.3.1', 'react-dom@18.3.1',
    'esbuild@0.28.1', 'playwright-core@1.61.1'], { cwd, stdio: 'inherit' });
  const require = createRequire(join(cwd, 'package.json'));
  const { outputFiles } = await require('esbuild').build({
    stdin: { contents: readFileSync(new URL('host.jsx', import.meta.url), 'utf8'), loader: 'jsx', resolveDir: cwd },
    bundle: true, write: false, minify: true, jsx: 'automatic', format: 'esm',
  });
  browser = await require('playwright-core').chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', err => { errors.push(err.message); console.error(err.message); });
  page.setDefaultTimeout(5000);
  // Serve an in-memory secure page for the checkpoint digest. No web server needed.
  await page.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><main class="vzf"></main>' }));
  await page.goto('https://host.invalid/');
  await page.addStyleTag({ content: readFileSync(require.resolve('vizfootprint-ui/styles.css'), 'utf8') });
  await page.addScriptTag({ type: 'module', content: outputFiles[0].text });
  const click = name => page.getByRole('button', { name, exact: true }).click();
  async function check(message) {
    await page.getByText(message, { exact: true }).waitFor();
    console.log(message);
  }
  await click('Propose comparison');
  await click('Decline');
  await check('declined · 0 steps');
  assert.equal(await page.locator('svg').count(), 0);
  await click('Propose comparison');
  await click('Renew access');
  await click('Approve add');
  await check('refused · 0 steps');
  assert.equal(await page.locator('svg').count(), 0);
  await click('Propose comparison');
  await click('Approve add');
  await check('applied · 1 step');
  await click('Ask');
  // Observe the actual highlighted bar while the first answer is still withheld.
  const ring = page.locator('.vzf-pointer-highlight:not([hidden])');
  await ring.waitFor({ state: 'visible' });
  assert.deepEqual(await ring.evaluate(element => {
    const { x, y, width, height } = element.getBoundingClientRect();
    const bar = document.elementFromPoint(x + width / 2, y + height / 2);
    return [bar.getAttribute('aria-label'), bar.getAttribute('aria-pressed'), document.querySelector('output').textContent];
  }), ['select North (8)', 'false', 'applied · 1 step']);
  await check('North had the longest wait at 8 min. · 1 step');
  assert.equal(await ring.count(), 0);
  await check('full · Wait by desk · Tickets by desk');
  await click('select North (8)');
  await click('Follow up');
  await check('Yes. North had the longest wait at 8 min. · 2 steps');
  await check('delta · Wait by desk');
  // The accessible button state alone cannot detect a missing stylesheet scope.
  const selected = page.locator('.vzf-barrect.vzf-selected');
  assert.equal(await selected.count(), 1);
  assert.notEqual(await selected.evaluate(bar => getComputedStyle(bar).stroke), 'none');
  await click('Save finding');
  await check('Saved · 3 steps');
  await click('Propose removal');
  await click('Approve remove');
  await check('applied · 4 steps');
  assert.equal(await page.locator('svg').count(), 0);
  await click('Reopen');
  await check('Replayed North · row n · waits');
  await page.getByRole('figure', { name: 'Wait by desk' }).waitFor();
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  rmSync(cwd, { recursive: true, force: true });
}
