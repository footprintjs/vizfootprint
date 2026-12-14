// Install before setViewportSize. A fluid SVG can adopt its CSS width before
// the dashboard's resize listener has invalidated the old point.
function observe({ width, height, chartWidth }) {
  const matches = () => window.innerWidth === width && window.innerHeight === height;
  let delivered = false;
  function changed(event) {
    if (event.isTrusted && matches()) delivered = true;
  }
  window.addEventListener('resize', changed);
  return {
    ready() {
      if (!delivered || !matches()) return false;
      const charts = [...document.querySelectorAll('section svg')];
      return charts.length === 2 && charts.every(svg => svg.getBoundingClientRect().width === chartWidth);
    },
    stop() { window.removeEventListener('resize', changed); },
  };
}

export async function resizeCharts(page, viewport, chartWidth, timeout) {
  const watch = await page.evaluateHandle(observe, { ...viewport, chartWidth });
  try {
    await page.setViewportSize(viewport);
    const done = await page.waitForFunction(state => state.ready(), watch, { timeout });
    await done.dispose();
  } finally {
    await watch.evaluate(state => state.stop());
    await watch.dispose();
  }
}
