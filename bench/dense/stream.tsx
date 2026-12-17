import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { createLiveTable } from 'vizfootprint/live';
import { createDashboardContext, DashboardContextProvider } from 'vizfootprint/ui/context';
import { VizDense, prepareDenseData } from 'vizfootprint/ui/dense';

/** One correction per version. Keep a selected spike and a true missing row. */
export function mount(n: number, renderer: 'canvas' | 'webgl') {
  const x = n / 2, id = String(x);
  const feed = createLiveTable({
    maxRows: n,
    rows: Array.from({length: n}, (_, i) => ({
      id: String(i), x: i, y: i === n / 4 ? null : i === x ? 99 : Math.sin(i / 300) * 14,
    })),
  });
  const context = createDashboardContext();
  const root = createRoot(document.querySelector('main')!);
  const options = { kind: 'line', width: innerWidth - 24, height: 270, sampling: 'bucket-envelope', budget: 800 } as const;
  let snapshot = feed.read();
  let data = prepareDenseData(snapshot);
  let plot = data.plot(options);
  let selected: readonly string[] = [];
  function render() {
    flushSync(() => root.render(
      <DashboardContextProvider context={context} dataVersion={snapshot.version}>
        <VizDense label="Live" plot={plot} renderer={renderer} selected={selected} live={feed.status()}
          onPick={(ids, version) => {
            if (snapshot.version !== version || !feed.select(snapshot, ids).ok) throw Error('stale pick');
            selected = ids;
            render();
          }} />
      </DashboardContextProvider>,
    ));
  }
  render();
  const box = document.querySelector('[role=slider]')!.getBoundingClientRect();
  const mark = plot.mark(id)!;
  const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  function check(version: number) {
    const chart = context.read().charts[0]!;
    if (selected.length !== 1 || selected[0] !== id || chart.outline?.values[0] !== id ||
      chart.details?.version !== version || chart.details?.sampling !== 'bucket-envelope' ||
      chart.details?.renderer !== renderer || plot.summary.runs !== 2 ||
      document.querySelector('[data-highlight]')?.getAttribute('data-highlight') !== id ||
      data.plot(options) !== plot) throw Error('Selection, context or geometry drift');
  }
  return {
    point: {x: box.left + mark.x, y: box.top + mark.y},
    async measure() {
      check(0);
      const samples = [];
      for (let version = 1; version <= 24; version++) {
        const y = version % 2 ? -99 : 99;
        const old = snapshot;
        await frame();
        const start = performance.now();
        feed.push({ version, changes: [{op: 'put', row: {id, x, y}}] });
        snapshot = feed.read();
        const received = performance.now();
        data = prepareDenseData(snapshot);
        plot = data.plot(options);
        const prepared = performance.now();
        render();
        const submitted = performance.now();
        await frame();
        await frame();
        const end = performance.now();
        check(version);
        if (feed.select(old, [id]).ok || data.row(id)?.y !== y || (plot.mark(id)!.y < 135) !== (y > 0))
          throw Error('Correction did not land');
        if (version > 4) samples.push({ receive: received - start, prepare: prepared - received,
          submit: submitted - prepared, total: end - start, drawn: plot.points.length });
      }
      return samples;
    },
  };
}
