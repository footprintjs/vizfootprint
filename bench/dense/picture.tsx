import { useMemo, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { createLiveTable } from 'vizfootprint/live';
import { createDashboardContext, DashboardContextProvider } from 'vizfootprint/ui/context';
import { prepareDensePlot, VizDense, type DenseRenderer } from 'vizfootprint/ui/dense';

/** Allow the browser runner to deliver real updates while a pointer is held. */
export function mountLive() {
  const feed = createLiveTable({
    rows: [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 2, y: 2 }], maxRows: 3, maxPending: 1,
  });
  const start = feed.read();
  const context = createDashboardContext();
  const picks: { ids: readonly string[], version: number }[] = [];
  function Live() {
    const snapshot = useSyncExternalStore(feed.subscribe, feed.read);
    const live = useSyncExternalStore(feed.subscribe, feed.status);
    const plot = useMemo(() => prepareDensePlot(snapshot,
      { kind: 'line', width: 200, height: 100 }), [snapshot]);
    return <DashboardContextProvider context={context} dataVersion={snapshot.version}>
      <VizDense plot={plot} label="Live" live={live} onPick={(ids, version) => {
        if (!feed.select(snapshot, ids).ok) throw Error('Stale callback');
        picks.push({ ids, version });
      }} />
    </DashboardContextProvider>;
  }
  const root = createRoot(document.body.appendChild(document.createElement('main')));
  flushSync(() => root.render(<Live />));
  return {
    delay: () => feed.push({ version: 2, changes: [
      { op: 'put', row: { id: 'a', x: 0, y: 3 } }, { op: 'delete', id: 'b' },
    ] }),
    deliver: () => feed.push({ version: 1, changes: [{ op: 'put', row: { id: 'c', x: 1, y: 1 } }] }),
    state: () => ({ picks, chart: context.read().charts[0], old: feed.select(start, ['a']) }),
  };
}

// Keep the same projected data and pick index in both modes. Only the baseline
// invalidates the source renderer when the picked ID changes.
export function mount(renderer: DenseRenderer, redraw: boolean) {
  const version = 1;
  const rows = Array.from({ length: 100_000 }, (_, i) =>
    ({ id: String(i), x: i % 400, y: Math.floor(i / 400) }));
  const table = createLiveTable({ rows, version, maxRows: rows.length });
  const snapshot = table.read();
  const plot = prepareDensePlot(snapshot, { width: 812, height: 512, kind: 'scatter' });
  const linked = prepareDensePlot({ version, rows: [rows[0]!, rows.at(-1)!] },
    { width: 220, height: 112, kind: 'scatter' });
  const context = createDashboardContext();
  const host = document.body.appendChild(document.createElement('main'));
  let picks = 0;
  function Pair() {
    const [selected, select] = useState<readonly string[]>([]);
    return <DashboardContextProvider context={context} dataVersion={version}>
      <VizDense label="Source" plot={redraw ? { ...plot } : plot} renderer={renderer}
        selected={selected} onPick={ids => {
          if (!table.select(snapshot, ids).ok) throw Error('Stale selection');
          picks++;
          select(ids);
        }} />
      <VizDense label="Linked" plot={linked} selected={selected} />
    </DashboardContextProvider>;
  }
  const root = createRoot(host);
  flushSync(() => root.render(<Pair />));
  const source = host.firstElementChild!;
  const overlay = source.lastElementChild!;
  const linkedOverlay = host.lastElementChild!.lastElementChild!;
  const box = overlay.getBoundingClientRect();
  const targets = linked.points.map(({ id }) => {
    const mark = plot.mark(id)!;
    return { id, x: box.left + mark.x, y: box.top + mark.y };
  });
  function check(id: string) {
    const result = context.read();
    return result.dataVersion === version && result.charts.length === 2 &&
      result.charts.every(c => c.details?.version === version && c.outline?.values[0] === id) &&
      [overlay, linkedOverlay].every(el => el.querySelector('[data-highlight]')?.getAttribute('data-highlight') === id);
  }

  // The first frame callback precedes paint. End on the next frame opportunity.
  // This is a timing proxy, not a hardware presentation timestamp.
  let measurement: Promise<number>;
  overlay.addEventListener('pointerup', () => {
    const start = performance.now();
    measurement = new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now() - start))));
  }, true);
  return {
    targets, surface: source.getAttribute('data-renderer'), check, picks: () => picks,
    async result(id: string, expected: number) {
      const ms = await measurement;
      if (picks !== expected || !check(id) || !Number.isFinite(ms)) throw Error('Expected one pick, two rings and the committed context at ' + id);
      return ms;
    },
  };
}

/** Same prepared plot and selection on all three backends. The runner
 * changes only the enclosing theme and measures the pixels actually shown. */
export function mountThemes() {
  const plot = prepareDensePlot({ version: 1, rows: [{ id: 'chosen', x: 1, y: 1 }] },
    { width: 64, height: 32, kind: 'scatter' });
  const host = document.body.appendChild(document.createElement('main'));
  const root = createRoot(host);
  const backends = ['svg', 'canvas', 'webgl'] as const;
  flushSync(() => root.render(backends.map(renderer =>
    <VizDense key={renderer} label={renderer} plot={plot} renderer={renderer} selected={['chosen']} />,
  )));
}
