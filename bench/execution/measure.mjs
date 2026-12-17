import { createBrowserExecution } from 'vizfootprint/execution/browser';
import { preparePointIndex } from 'vizfootprint/execution/points';
import { createPointIndex } from 'vizfootprint/interaction';
import { prepareDensePlot, prepareDensePlotAsync } from 'vizfootprint/dense';

function equal(actual, expected) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw Error('Projection or query mismatch');
}

const frame = () => new Promise(resolve => requestAnimationFrame(resolve));

export function lineCase(n, shuffled) {
  // 7919 is coprime to every tested size. Both orders contain two observations per x.
  const rows = Array.from({ length: n }, (_, i) => {
    const rank = shuffled ? i * 7919 % n : i;
    const id = rank === 0 ? '007' : rank === 1 ? '7' : 'row-' + rank;
    const y = rank === 2 || rank === Math.floor(n / 3) ? null :
      rank < 2 ? 0 : rank % 977 === 0 ? -99 : Math.sin(rank / 50);
    return { id, x: Math.floor(rank / 2), y };
  });
  const snapshot = { rows, version: 17 };
  const options = { kind: 'line', width: 960, height: 320, sampling: 'bucket-envelope', budget: 800, xRange: [0, n * 0.45] };
  function inspect(plot) {
    const { points, summary, starts, xDomain, yDomain } = plot;
    const detail = [0, Math.floor(points.length / 2), points.length - 1].map(i => plot.detail(points[i].id));
    return { points, summary, starts, xDomain, yDomain, detail, box: plot.box({ left: 40, top: 10, right: 900, bottom: 300 }) };
  }
  const reference = inspect(prepareDensePlot(snapshot, options));
  equal(reference.summary.gaps, 2);
  equal(reference.starts.length, 3);
  equal(reference.xDomain, options.xRange);
  return {
    prepare: executor => executor ? prepareDensePlotAsync(snapshot, options, { executor }) : prepareDensePlot(snapshot, options),
    query: plot => plot.nearest(plot.points[0], 0),
    check(plot, hit) {
      equal(hit, ['007', '7']);
      equal(inspect(plot), reference);
    },
    verified: { drawn: reference.points.length, gaps: reference.summary.gaps, runs: reference.starts.length },
  };
}

function pointCase(n) {
  let state = 157;
  const random = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 2 ** 32;
  const points = Array.from({ length: n }, () => ({ x: random(), y: random() }));
  points[1] = { ...points[0] };
  const box = { left: 0.25, top: 0.25, right: 0.35, bottom: 0.35 };
  // Check both the coincident tie and a different five-neighbor search.
  const query = index => [index.nearest(points[0]), index.nearest({ x: 0.4, y: 0.6 }, { k: 5 })];
  const scan = createPointIndex(points, { strategy: 'scan' });
  const expected = query(scan), inside = scan.box(box);
  equal(expected[0], [0, 1]);
  return {
    prepare: (executor, mode) => executor ? preparePointIndex(points, { executor }) :
      createPointIndex(points, { strategy: mode === 'sync-tree' ? 'kd-tree' : 'auto' }),
    query,
    check(index, hit, mode) {
      equal(index.size, n);
      equal(index.lastStrategy, 'kd-tree');
      equal(hit, expected);
      equal(index.box(box), inside);
    },
    verified: { points: n, inside: inside.length, ties: expected[0] },
  };
}

function runner(strategy) {
  let workers = 0, jobs = 0;
  const executor = createBrowserExecution({
    strategy,
    openWorker() {
      workers++;
      return new Worker('/dist/execution/browser/thread.js', { type: 'module' });
    },
    onRoute(actual) {
      equal(actual, strategy);
      jobs++;
    },
  });
  return {
    executor,
    finish(count) {
      executor.close();
      equal(jobs, count);
      equal(workers, strategy === 'worker' ? 1 : 0);
    },
  };
}

// Exercise the actual shipped worker URL and its readiness handshake in auto.
function automatic() {
  const routes = [];
  const executor = createBrowserExecution({ onRoute: place => routes.push(place) });
  return { executor, routes };
}

async function measure(test, mode, executor) {
  await frame();
  const start = performance.now();
  const timer = new Promise(resolve => setTimeout(() => resolve(performance.now() - start), 0));
  const pending = test.prepare(executor, mode);
  const launchMs = performance.now() - start;
  const output = await pending;
  const readyMs = performance.now() - start;
  const hit = test.query(output);
  const totalMs = performance.now() - start;
  const timerMs = await timer;
  test.check(output, hit, mode);
  return { launchMs, readyMs, totalMs, timerMs };
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

export async function compare(workload, n, repeats) {
  const points = workload === 'points';
  const test = points ? pointCase(n) : lineCase(n, workload === 'shuffled');
  const direct = points ? ['sync-auto', 'sync-tree'] : ['sync'];
  const modes = [...direct, 'auto-cold', 'auto-reused', 'inline', 'sliced', 'worker-cold', 'worker-reused'];
  const byMode = Object.fromEntries(modes.map(mode => [mode, []]));
  const local = { 'auto-reused': automatic(), inline: runner('inline'), sliced: runner('sliced'), 'worker-reused': runner('worker') };
  try {
    // Start a worker before measuring reuse and warm the direct and inline paths.
    for (let pass = 0; pass <= repeats; pass++) {
      for (let step = 0; step < modes.length; step++) {
        const mode = modes[(pass + step) % modes.length];
        const fresh = mode === 'worker-cold' ? runner('worker') : mode === 'auto-cold' ? automatic() : undefined;
        const session = local[mode] ?? fresh;
        try {
          const times = await measure(test, mode, session?.executor);
          if (session?.routes) {
            const expected = workload === 'ordered' || n < 50_000 ? 'inline' :
              navigator.hardwareConcurrency === 1 ? 'sliced' : 'worker';
            equal(session.routes.splice(0), [expected]);
            test.verified.automaticRoute = expected;
          }
          if (pass > 0) byMode[mode].push(times);
        } finally {
          if (fresh?.routes) fresh.executor.close();
          else fresh?.finish(1);
        }
      }
    }
    for (const runner of Object.values(local)) runner.finish?.(repeats + 1);
  } finally {
    for (const runner of Object.values(local)) runner.executor.close();
  }
  return modes.map(mode => {
    const samples = byMode[mode];
    const medians = Object.fromEntries(Object.keys(samples[0]).map(key => [key, median(samples.map(s => s[key]))]));
    return { workload, n, mode, verified: test.verified, medians, samples };
  });
}
