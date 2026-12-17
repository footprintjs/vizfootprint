import { describe, expect, it, vi } from 'vitest';
import { createExecution, sliced, type Executor, type Work } from 'vizfootprint/execution';
import type { DenseInput, DenseResult } from 'vizfootprint/execution/dense';
import { prepareDensePlot, prepareDensePlotAsync, type DenseOptions, type DenseSnapshot } from './index.js';

const line: DenseOptions = { kind: 'line', width: 320, height: 110, sampling: 'm4', budget: 8 };
const rows = Array.from({ length: 313 }, (_, i) => ({
  id: 'row ' + i, x: (i * 71) % 107, y: i % 83 === 0 ? null : i % 2 ? i % 4 : -i % 7,
}));
const snapshot = { rows, version: 11 };

// Exercise both directions of the structured clone boundary, including detached buffers.
const executor: Executor = {
  close() {},
  async run<I, O>(job: Work<I, O>) {
    const clone = structuredClone(job.input, { transfer: [...job.transfer!] });
    const answer = job.compute(clone);
    return structuredClone(answer);
  },
};

async function compare(snapshot: DenseSnapshot, options: DenseOptions) {
  const expected = prepareDensePlot(snapshot, options);
  const actual = await prepareDensePlotAsync(snapshot, options, { executor });
  for (const key of ['points', 'starts', 'summary', 'xDomain', 'yDomain', 'kind', 'width', 'height'] as const) {
    expect(actual[key]).toEqual(expected[key]);
    expect(Object.isFrozen(actual[key])).toBe(true);
  }
  for (const { id } of snapshot.rows) {
    expect(actual.mark(id)).toEqual(expected.mark(id));
    expect(actual.detail(id)).toEqual(expected.detail(id));
  }
  for (const p of expected.points.slice(0, 3)) {
    expect(actual.nearest(p, 0)).toEqual(expected.nearest(p, 0));
  }
  const box = { left: 280, top: 70, right: 13, bottom: 5 };
  expect(actual.box(box)).toEqual(expected.box(box));
}

describe('opt-in asynchronous dense projection', () => {
  it.each(['none', 'm4', 'minmax', 'lttb'] as const)('matches the current picture and exact detail for %s', async sampling => {
    await compare(snapshot, { ...line, sampling });
    await compare(snapshot, { ...line, sampling, xRange: [15, 85], budget: 24 });
  });

  it('keeps unsampled scatter order, empty windows, gaps and constant runs', async () => {
    await compare(snapshot, { ...line, kind: 'scatter', sampling: 'none' });
    await compare(snapshot, { ...line, xRange: [-2, -1] });
    await compare({ rows: [], version: 0 }, line);
    await compare({ rows: rows.map(row => ({ ...row, x: 1, y: 3 })), version: 0 }, line);
    await compare({ rows: [{ id: 'gap', x: 3, y: Infinity }], version: 0 }, line);
  });

  it('fits the transferable capacity across sparse, interrupted runs and tiny target budgets', async () => {
    const source = Array.from({ length: 1801 }, (_, i) => ({
      id: String(i), x: Math.floor(i / 3), y: i % 89 === 0 || i % 173 === 0 ? NaN : Math.sin(i),
    }));
    const shuffled = { version: 13, rows: source.reverse() };
    for (const sampling of ['m4', 'minmax', 'lttb'] as const) {
      for (const budget of [1, 2, 17, 50, 90, 99, 127, 500, 1799, 1800, 1801, Number.MAX_SAFE_INTEGER]) {
        const options = { ...line, sampling, budget };
        const inline = prepareDensePlot(shuffled, options);
        const asyncPlot = await prepareDensePlotAsync(shuffled, options, { executor });
        expect(asyncPlot.points).toEqual(inline.points);
        expect(asyncPlot.starts).toEqual(inline.starts);
        expect(asyncPlot.summary).toEqual(inline.summary);
      }
    }
  });

  it('exposes only numeric coordinates and detached settings to the executor', async () => {
    const rows = Array.from({ length: 10 }, (_, i) => ({
      x: i, y: i, id: 'private ' + i,
      get hidden(): never { throw new Error('unrelated field read'); },
    }));
    const call = vi.spyOn(executor, 'run');
    const controller = new AbortController();
    const input = { rows, version: 2 };
    const options = { ...line, budget: 4, xRange: [0, 9] as [number, number], extra: 'private' };
    const work = prepareDensePlotAsync(input, options, { executor, key: 'plot', signal: controller.signal });
    input.version++;
    rows[0]!.id = 'changed';
    rows[1]!.x = 100;
    options.xRange[1] = 0;
    const plot = await work;
    const [job, runtime] = call.mock.calls[0]!;
    expect(runtime).toEqual({ key: 'plot', signal: controller.signal });
    expect(job).toMatchObject({ kind: 'dense', size: 10, bytes: 160 });
    const sent = job.input as DenseInput;
    expect(Object.keys(sent).sort()).toEqual(['options', 'xy']);
    expect(sent.options).toEqual({ ...line, budget: 4, left: 0, right: 9 });
    expect(sent.xy.byteLength).toBe(0);
    expect(plot.summary.version).toBe(2);
    const detail = plot.detail('private 0');
    expect(detail[1]).toEqual({ x: 1, y: 1, id: 'private 1' });
    expect(detail).toBe(plot.detail('private 9'));
    expect(plot.mark('changed')).toBeUndefined();
    call.mockRestore();
  });

  it('refuses malformed projections and duplicates before touching a worker', async () => {
    const run = vi.fn();
    const execution = { executor: { run, close() {} } };
    await expect(prepareDensePlotAsync({ rows: [...rows, rows[0]!], version: 1 }, line, execution)).rejects.toThrow(/unique/);
    await expect(prepareDensePlotAsync(snapshot, { ...line, xRange: [undefined, undefined] } as unknown as DenseOptions, execution)).rejects.toThrow(/bounds/);
    expect(run).not.toHaveBeenCalled();
  });

  it('skips pre-cancelled jobs and discards an old result on cancellation', async () => {
    const controller = new AbortController();
    const execution = { executor, signal: controller.signal };
    const work = prepareDensePlotAsync(snapshot, line, execution);
    controller.abort();
    await expect(work).rejects.toMatchObject({ name: 'AbortError' });
    await expect(prepareDensePlotAsync({ get rows(): never { throw Error('read'); }, version: 1 }, line, execution))
      .rejects.toMatchObject({ name: 'AbortError' });
  });

  it('rejects corrupt source positions, run boundaries and bucket ranges', async () => {
    const corruptions: Partial<DenseResult>[] = [
      { ordinals: new Uint32Array() }, { gaps: -1 }, { input: -1 }, { xDomain: [2, 1] },
      { xy: new Float64Array() }, { members: Uint32Array.of(rows.length) },
      { starts: Uint32Array.of(1) }, { buckets: Uint32Array.of(0, 4, rows.length) },
      { buckets: Uint32Array.of(100, 0, 3) },
    ];
    for (const change of corruptions) {
      const bad: Executor = {
        close() {},
        async run<I, O>(job: Work<I, O>) { return Object.assign({}, job.compute(job.input), change); },
      };
      await expect(prepareDensePlotAsync(snapshot, line, { executor: bad })).rejects.toThrow(/projection result/);
    }
  });
});

it('pauses between phases and respects abort on a pinned sliced executor', async () => {
  const controller = new AbortController();
  let cancel = false;
  const pause = vi.fn(async () => { if (cancel) controller.abort(); });
  const executor = createExecution({ strategy: 'sliced', adapters: { sliced: sliced(pause) } });
  try {
    const state = { executor, key: 'line', signal: controller.signal };
    for (const options of [line, { ...line, kind: 'scatter', sampling: 'none' }] as const) {
      const asyncPlot = await prepareDensePlotAsync(snapshot, options, state);
      const direct = prepareDensePlot(snapshot, options);
      expect(asyncPlot.points).toEqual(direct.points);
      expect(asyncPlot.starts).toEqual(direct.starts);
      expect(asyncPlot.summary).toEqual(direct.summary);
      expect(pause.mock.calls.length).toBeGreaterThanOrEqual(3);
      pause.mockClear();
    }
    cancel = true;
    await expect(prepareDensePlotAsync(snapshot, line, state)).rejects.toMatchObject({ name: 'AbortError' });
    expect(pause).toHaveBeenCalledOnce();
  } finally {
    executor.close();
  }
});
