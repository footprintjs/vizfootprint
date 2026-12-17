import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { prepareDensePlot, VizDense } from 'vizfootprint/ui/dense';

const frame = () => new Promise(resolve => requestAnimationFrame(resolve));

function prepare(kind, n, peak) {
  const rows = Array.from({ length: n }, (_, i) => {
    const gap = kind === 'line' && Math.abs(i - n / 2) === 1;
    const wave = kind === 'line' ? Math.sin(i / n * 60) : (i * 7919 % n) / n;
    return { id: String(i), x: i, y: gap ? null : i === peak ? 3 : wave };
  });
  const plot = prepareDensePlot({ version: 17, rows }, { kind, width: 800, height: 320 });
  if (plot.summary.drawn !== n - (kind === 'line' ? 2 : 0)) throw Error('Unexpected sampling');
  return { plot, peak: plot.mark(String(peak)) };
}

function mount(mode) {
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  const picks = [];
  const onPick = (ids, version) => picks.push({ ids, version });
  return {
    host, mode, picks, samples: [],
    update(plot) {
      flushSync(() => root.render(createElement(VizDense, { renderer: mode, label: mode, plot, onPick })));
    },
    close() {
      root.unmount();
      host.remove();
    },
  };
}

function waitForPicture(host) {
  return new Promise((resolve, reject) => {
    const observer = new MutationObserver(() => {
      if (host.querySelector('[aria-busy]')) return;
      observer.disconnect();
      clearTimeout(deadline);
      resolve();
    });
    const deadline = setTimeout(() => {
      observer.disconnect();
      reject(Error('No worker picture'));
    }, 12000);
    observer.observe(host, { attributes: true, subtree: true, childList: true });
  });
}

async function measure(chart, plot) {
  await frame();
  const start = performance.now();
  chart.update(plot);
  const launchMs = performance.now() - start;
  if (chart.mode === 'offscreen') {
    if (!chart.host.querySelector('[aria-busy="true"]')) throw Error('Expected a pending worker frame');
    await waitForPicture(chart.host);
  }
  const readyMs = performance.now() - start;
  // The first callback is before paint. Use the next opportunity as a presentation proxy.
  await frame();
  await frame();
  const presentMs = performance.now() - start;
  if (chart.host.firstElementChild.dataset.renderer !== chart.mode || !chart.host.querySelector('[role=slider]')) {
    throw Error('Renderer fallback or unavailable picture');
  }
  return { launchMs, readyMs, presentMs };
}

// Reading pixels can change the browser's Canvas backend. Never read during timed passes.
function check(charts, target, previous) {
  const pixels = charts.map(({ host }) => {
    const canvas = host.querySelector('canvas');
    return canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  });
  const [a, b] = pixels;
  if (a.length !== b.length) throw Error('Different bitmap dimensions');
  let painted = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) throw Error('Channel mismatch at byte ' + i);
    if (i % 4 === 3 && a[i] > 0) painted++;
  }
  function present({ x, y }) {
    for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) {
      const index = (Math.floor(y) + dy) * target.plot.width + Math.floor(x) + dx;
      if (a[4 * index + 3]) return true;
    }
    return false;
  }
  if (!present(target.peak) || present(previous.peak)) throw Error('Missing or stale peak');
  return painted;
}

function median(values) {
  return [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
}

export async function compare(workload, n, warmups, repeats) {
  // Both handles have the same version and dimensions but the spike moves.
  const pair = [prepare(workload, n, n * 0.3), prepare(workload, n, n * 0.7)];
  const charts = [mount('canvas'), mount('offscreen')];
  try {
    for (let pass = 0; pass < 1 + warmups + repeats; pass++) {
      for (const chart of pass % 2 ? [...charts].reverse() : charts) {
        const sample = await measure(chart, pair[pass % 2].plot);
        if (pass === 0) chart.mount = sample;
        if (pass > warmups) chart.samples.push(sample);
      }
    }
    const painted = [];
    for (let pass = 0; pass < 2; pass++) {
      const index = (1 + warmups + repeats + pass) % 2;
      for (const chart of charts) {
        const control = chart.host.querySelector('[role=slider]');
        control.focus();
        if (document.activeElement !== control) throw Error('Control cannot receive keyboard focus');
        await measure(chart, pair[index].plot);
        if (document.activeElement !== control) throw Error('Redraw lost keyboard focus');
      }
      painted.push(check(charts, pair[index], pair[1 - index]));
    }
    for (const { host, picks } of charts) {
      host.querySelector('[role=slider]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      if (JSON.stringify(picks) !== JSON.stringify([{ ids: ['0'], version: 17 }])) throw Error('Different keyboard pick');
    }
    return charts.map(({ mode, mount, samples }) => {
      const medians = Object.fromEntries(Object.keys(samples[0]).map(key => [key, median(samples.map(s => s[key]))]));
      const verified = { drawn: pair[0].plot.summary.drawn, painted, retainedFocus: true, equalPixels: true, key: '0', version: 17 };
      return { workload, n, mode, verified, mount, medians, samples };
    });
  } finally {
    for (const chart of charts) chart.close();
  }
}
