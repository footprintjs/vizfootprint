/** WHAT A RUN LEAVES FOR THE CORE (`index.ts`): its name, its state at the end, where its one value stands, and the steps that led to a value. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runKernel } from '../../why/kernel.fixture.js';
import { traceOf } from './index.js';

const RUN = { correlationId: 'q', field: 'amount', range: [10, 20] } as const;

describe('what a run leaves', () => {
  it('its name and its state at the end', async () => {
    const { snapshot, trace, rowCount } = await runKernel(RUN);
    expect(trace.runId).toBe(snapshot.runId);
    expect(trace.state['rowCount']).toBe(rowCount);
    expect('answerKey' in trace).toBe(false);
    expect(traceOf(snapshot, 'rowCount').answerKey).toBe('rowCount');
  });

  it('the steps that led to a value, each by its name in the run and by its name in every run', async () => {
    const { trace } = await runKernel(RUN);
    const led = trace.leadTo('rowCount')!;
    expect(led.writerId).toBe('count#3');
    expect([...led.commitIds].sort()).toEqual(['count#3', 'filter#2', 'load#0']);
    expect(led.stageIds).toEqual(led.commitIds.map((id) => id.split('#')[0]));
  });

  it('nothing for a value that no step wrote', async () => {
    const { trace } = await runKernel(RUN);
    expect(trace.leadTo('never-written-key')).toBeUndefined();
  });
});

describe('a record of another version', () => {
  afterEach(() => {
    vi.doUnmock('foottrace');
    vi.resetModules();
  });

  it('that has no name for its run says null, and its steps are still found', async () => {
    const { snapshot } = await runKernel(RUN);
    const { runId: _none, ...older } = snapshot;
    const trace = traceOf(older as typeof snapshot);
    expect(trace.runId).toBeNull();
    expect(trace.leadTo('rowCount')!.commitIds.length).toBeGreaterThan(0);
  });

  it('whose reader does not say which step wrote the value says so with an empty name', async () => {
    vi.resetModules();
    vi.doMock('foottrace', async (original) => {
      const real = await original<typeof import('foottrace')>();
      return { ...real, sliceToJSON: (slice: Parameters<typeof real.sliceToJSON>[0]) => ({ ...real.sliceToJSON(slice), writerId: undefined }) };
    });
    const { trace } = await (await import('../../why/kernel.fixture.js')).runKernel(RUN);
    expect(trace.leadTo('rowCount')).toMatchObject({ writerId: '', commitIds: expect.arrayContaining(['count#3']) as unknown });
  });
});
