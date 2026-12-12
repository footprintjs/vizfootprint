// Browser samples use trusted keys and a paint opportunity. No timing includes
// a wait for the test driver to notice an updated DOM or to send the next key.
import assert from 'node:assert/strict';
import { tabTo } from './checks.mjs';

function instrument() {
  const afterRender = () => new Promise(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now()))));
  window.ready = new Promise(resolve => addEventListener('load', async () => {
    await document.fonts.ready;
    const end = await afterRender();
    const marks = [...document.querySelectorAll('section svg [role=button][aria-pressed]')];
    const usable = marks.length === 8 && marks.every(el => {
      const box = el.getBoundingClientRect();
      return el.tabIndex === 0 && el.getAttribute('aria-pressed') === 'false' && box.width > 0 && box.height > 0 &&
        document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) === el;
    });
    resolve(usable ? end : null);
  }));
  addEventListener('keydown', event => {
    if (!event.isTrusted || !['Enter', ' '].includes(event.key)) return;
    const el = event.target;
    window.response = afterRender().then(end => {
      if (document.activeElement !== el || !el.matches(':focus-visible')) throw Error('Lost focus on ' + el.outerHTML.slice(0,150));
      if (el.id === 'point') {
        const box = document.querySelector('.vzf-pointer-highlight:not([hidden])')?.getBoundingClientRect();
        const hit = box && document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        if (!hit?.matches('section:nth-child(2) [aria-label*="West"][aria-pressed=false]')) {
          throw Error('Expected a highlight on Returns, West.');
        }
      }
      return { ms: end - event.timeStamp, pressed: el.getAttribute('aria-pressed') };
    });
  }, true);
}

async function sample(browser, html, css, script, connected) {
  const page = await browser.newPage({ viewport: { width: 1050, height: 810 } });
  try {
    const errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    // Fresh context, local navigation. Serve every resource from memory.
    const files = {
      '/': ['text/html', html],
      '/ui.css': ['text/css', css],
      '/app.js': ['text/javascript', script],
    };
    await page.route('**/*', route => {
      const resource = files[new URL(route.request().url()).pathname];
      return resource ? route.fulfill({ contentType: resource[0], body: resource[1] }) : route.abort();
    });
    await page.addInitScript(instrument);
    await page.goto('http://renderer.invalid/');
    const ready = await page.evaluate(() => window.ready);
    assert(ready > 0, 'Eight reachable bars required at startup');
    async function press(key, expected) {
      await page.keyboard.press(key);
      const result = await page.evaluate(() => window.response);
      assert.equal(result?.pressed, expected, 'Expected focused action after the key');
      return result.ms;
    }
    await tabTo(page, 'section:nth-child(2) [role=button][aria-label*="West"]');
    const select = [];
    for (let i = 0; i < 2; i++) {
      select.push(await press('Enter', 'true'), await press('Space', 'false'));
    }
    const cue = [];
    if (connected) {
      await tabTo(page, '#read', true);
      await press('Enter', null);
      await tabTo(page, '#point');
      for (let i = 0; i < 4; i++) cue.push(await press('Enter', null));
    }
    assert.deepEqual(errors, []);
    return { ready, select, cue };
  } finally {
    await page.close();
  }
}

function stats(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  const median = (sorted[Math.floor((n - 1) / 2)] + sorted[Math.floor(n / 2)]) / 2;
  return { n, medianMs: +median.toFixed(2), p95Ms: +sorted[Math.ceil(n * .95) - 1].toFixed(2) };
}

export async function measure(browser, html, css, scripts) {
  const plain = [], connected = [];
  for (let i = 0; i < 6; i++) {
    for (const enabled of i % 2 ? [true, false] : [false, true]) {
      const arm = enabled ? connected : plain;
      arm.push(await sample(browser, html, css, enabled ? scripts.connected : scripts.plain, enabled));
    }
  }
  const summary = samples => ({
    ready: stats(samples.map(s => s.ready)),
    selection: stats(samples.flatMap(s => s.select)),
  });
  const delta = (a, b) => stats(a.map((v, i) => v - b[i]));
  return {
    plain: summary(plain),
    connected: { ...summary(connected), point: stats(connected.flatMap(s => s.cue)) },
    connectedMinusPlain: {
      ready: delta(connected.map(s => s.ready), plain.map(s => s.ready)),
      selection: delta(connected.flatMap(s => s.select), plain.flatMap(s => s.select)),
    },
  };
}
