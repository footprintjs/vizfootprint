import assert from 'node:assert/strict';

/** Check the identity of a marker even if its coordinates and value stay the same. */
export async function pointChecks(browser, script, css) {
  const page = await browser.newPage({ viewport: { width: 375, height: 480 } });
  try {
    await page.setContent('<main></main>');
    await page.addStyleTag({ content: css });
    await page.addScriptTag({ content: script });
    const results = [];
    for (const renderer of ['visx', 'highcharts']) for (const type of ['line', 'scatter']) {
      const result = await page.evaluate(async ([renderer, type]) => {
        const d = window.mountPoints(renderer, type);
        const ring = () => document.querySelector('.vzf-pointer-highlight:not([hidden])');
        const hit = async read => {
          if (!read.ok) throw Error(renderer + ' ' + type + ': ' + read.reason);
          const result = await d.point(read);
          if (result.display !== 'shown') return result;
          const box = ring().getBoundingClientRect();
          return document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2) === d.marker();
        };
        const first = await d.read();
        const previous = d.marker();
        const initial = await hit(first);
        d.replace();
        const replaced = !previous.isConnected && previous !== d.marker() && !ring();
        const stale = (await d.point(first)).reason;
        const current = await d.read();
        const fresh = await hit(current);
        d.access(null);
        const cleared = !ring();
        const revoked = (await d.point(current)).reason;
        const denied = (await d.read()).reason;
        d.access('viewer-2');
        const restored = await hit(await d.read());
        d.remove();
        const unmounted = (await d.read()).reason;
        d.dispose();
        return { values: first.marks.map(m => [m.label, m.measure]), initial, replaced, stale, fresh,
          cleared, revoked, denied, restored, unmounted };
      }, [renderer, type]);
      assert.deepEqual(result, {
        values: [['1', 8], ['2.5', 8], ['5', 3]], initial: true, replaced: true, stale: 'refresh_context',
        fresh: true, cleared: true, revoked: 'refresh_context', denied: 'unavailable',
        restored: true, unmounted: 'unavailable',
      }, renderer + ' ' + type);
      results.push({ renderer, type, ...result });
    }
    return results;
  } finally {
    await page.close();
  }
}
