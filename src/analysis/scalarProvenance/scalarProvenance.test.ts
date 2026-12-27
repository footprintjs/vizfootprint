import { describe, expect, it } from 'vitest';
import { FlowChartExecutor, flowChart } from 'footprintjs';
import { vizAsTools } from 'vizfootprint/agent';
import { buildDashboard } from 'vizfootprint/def';
import { traceOf, type ScalarOutput } from 'vizfootprint/analysis';
import { correlationAnalysis, defineAnalysis, readRecordedScalar, type AnalysisDef } from 'vizfootprint/calculations';
import { allCalculations } from 'vizfootprint/calculations';

function session() {
  return buildDashboard({
    data: { data: { rows: [{ x: 1, y: 4 }, { x: 2, y: 6 }, { x: 3, y: 5 }] } },
    actors: { chart: { actor: 'user' } },
    defaultTable: 'data',
  }, { analyses: allCalculations }).createSession();
}

function analysis(readOutput: AnalysisDef<void, ScalarOutput>['readOutput'], recordResult = true): AnalysisDef<void, ScalarOutput> {
  return {
    id: 'statistic',
    kind: 'transform',
    produces: 'scalar',
    inputs: [],
    build: () => flowChart<Record<string, unknown>>('unrelated write', (scope) => {
      scope.$setValue('unrelated', 7);
      scope.$setValue('input', 6);
    }, 'setup').addFunction('calculate statistic', (scope) => {
      const input = scope.$getValue('input') as number;
      scope.$setValue('unrounded', input + 0.6);
      if (recordResult) scope.$setValue('recorded', input + 1);
    }, 'calculate').build(),
    toRunInput: () => undefined,
    readOutput,
  };
}

const target = { kind: 'hypothesis', analysisId: 'statistic' } as const;

describe('scalar kernel provenance', () => {
  it('withholds the kernel tier when a rounded result matches only an unrelated key', async () => {
    const s = session();
    const def = analysis(({ snapshot }) => ({
      ok: true,
      output: { as: 'scalar', name: 'Rounded', value: Math.round(snapshot.sharedState.unrounded as number) },
    }), false);
    const act = await s.declareAnalysis('statistic', { def: defineAnalysis(def) });
    expect(act.result).toEqual({ ok: true, output: { as: 'scalar', name: 'Rounded', value: 7 } });
    const why = s.why(target);
    expect(await vizAsTools(s).call('viz.why', { target })).toEqual(why);
    expect(why).toMatchObject({
      ok: true,
      viz: { commitId: act.commit!.id },
      kernel: null,
      misses: expect.arrayContaining([{ tier: 'kernel', missing: 'kernel-key-unresolved' }]),
    });
  });

  it('withholds the writer when readOutput changes the recorded scalar in place', async () => {
    const s = session();
    const def = analysis(({ snapshot }) => {
      const before = snapshot.sharedState.unrounded as number;
      expect(before).toBe(6.6);
      snapshot.sharedState.unrounded = Math.round(before);
      return { ok: true, output: readRecordedScalar(snapshot, 'unrounded', 'Rounded')! };
    }, false);
    const act = await s.declareAnalysis('statistic', { def: defineAnalysis(def) });
    expect(act.result).toEqual({ ok: true, output: { as: 'scalar', name: 'Rounded', value: 7 } });
    const why = s.why(target);
    expect(await vizAsTools(s).call('viz.why', { target })).toEqual(why);
    expect(why).toMatchObject({
      ok: true,
      viz: { commitId: act.commit!.id },
      kernel: null,
      misses: expect.arrayContaining([{ tier: 'kernel', missing: 'kernel-key-unresolved' }]),
    });
  });

  it.each(['commit log', 'run id'])('withholds the writer when readOutput substitutes the %s', async (field) => {
    const s = session();
    const def = analysis(({ snapshot }) => {
      const output = readRecordedScalar(snapshot, 'recorded', 'Recorded')!;
      if (field === 'commit log') snapshot.commitLog = [...snapshot.commitLog];
      else Object.defineProperty(snapshot, 'runId', { value: 'another-run' });
      return { ok: true, output };
    });
    const act = await s.declareAnalysis('statistic', { def: defineAnalysis(def) });
    expect(act.result).toEqual({ ok: true, output: { as: 'scalar', name: 'Recorded', value: 7 } });
    const why = s.why(target);
    expect(await vizAsTools(s).call('viz.why', { target })).toEqual(why);
    expect(why).toMatchObject({
      kernel: null,
      misses: expect.arrayContaining([{ tier: 'kernel', missing: 'kernel-key-unresolved' }]),
    });
  });

  it('credits the exact writer when two keys contain the same scalar', async () => {
    const s = session();
    const def = analysis(({ snapshot }) => ({
      ok: true,
      output: readRecordedScalar(snapshot, 'recorded', 'Recorded')!,
    }));
    const act = await s.declareAnalysis('statistic', { def: defineAnalysis(def) });
    expect(act.result).toEqual({ ok: true, output: { as: 'scalar', name: 'Recorded', value: 7 } });
    const why = s.why(target);
    expect(await vizAsTools(s).call('viz.why', { target })).toEqual(why);
    expect(why).toMatchObject({
      ok: true,
      key: 'recorded',
      viz: { commitId: act.commit!.id },
      kernel: { writerId: 'calculate#1', stageIds: ['calculate', 'setup'], runId: expect.any(String) },
    });
  });

  it('refuses a prior output in a second run even when writer IDs and values repeat', async () => {
    const s = session();
    let priorOutput: ScalarOutput | undefined;
    const def = analysis(({ snapshot }) => ({
      ok: true,
      output: priorOutput ??= readRecordedScalar(snapshot, 'recorded', 'Recorded')!,
    }));
    await s.declareAnalysis('statistic', { def: defineAnalysis(def) });
    expect(s.why(target)).toMatchObject({ kernel: { writerId: 'calculate#1' } });
    const next = await s.declareAnalysis('statistic');
    expect(next.result).toEqual({ ok: true, output: { as: 'scalar', name: 'Recorded', value: 7 } });
    const why = s.why(target);
    expect(await vizAsTools(s).call('viz.why', { target })).toEqual(why);
    expect(why).toMatchObject({
      viz: { commitId: next.commit!.id },
      kernel: null,
      misses: expect.arrayContaining([{ tier: 'kernel', missing: 'kernel-key-unresolved' }]),
    });
  });

  it('serves an output from a hand-authored module without claiming producer evidence', async () => {
    const s = session();
    const def = analysis(({ snapshot }) => ({
      ok: true,
      output: readRecordedScalar(snapshot, 'recorded', 'Recorded')!,
    }));
    const executor = new FlowChartExecutor(def.build());
    await executor.run();
    const snapshot = executor.getSnapshot();
    s.registerAnalysis('statistic', {
      id: def.id,
      kind: def.kind,
      def,
      run: async () => ({ trace: traceOf(snapshot), result: def.readOutput({ snapshot, input: undefined }) }),
    });
    const act = await s.declareAnalysis('statistic');
    expect(act.result).toEqual({ ok: true, output: { as: 'scalar', name: 'Recorded', value: 7 } });
    const why = s.why(target);
    expect(await vizAsTools(s).call('viz.why', { target })).toEqual(why);
    expect(why).toMatchObject({
      kernel: null,
      misses: expect.arrayContaining([{ tier: 'kernel', missing: 'kernel-key-unresolved' }]),
    });
  });

  it('names no writer for a number that a wrapper changed after the run', async () => {
    const inner = defineAnalysis(analysis(({ snapshot }) => ({ ok: true, output: readRecordedScalar(snapshot, 'recorded', 'Recorded')! })));
    const wrapped = async (change: (output: ScalarOutput) => ScalarOutput) => {
      const s = session();
      s.registerAnalysis('statistic', {
        ...inner,
        run: async (input: void) => {
          const ran = await inner.run(input);
          return ran.result.ok ? { ...ran, result: { ok: true, output: change(ran.result.output) } } : ran;
        },
      });
      await s.declareAnalysis('statistic');
      return s.why(target);
    };
    expect(await wrapped((output) => output)).toMatchObject({ kernel: { writerId: 'calculate#1' } });
    const changed = await wrapped((output) => ({ ...output, value: 1000 }));
    expect(changed).toMatchObject({ kernel: null, misses: expect.arrayContaining([{ tier: 'kernel', missing: 'kernel-key-unresolved' }]) });
  });

  it('lands the answer, and names no writer, where the proof that an app wrote itself throws', async () => {
    const inner = defineAnalysis(analysis(({ snapshot }) => ({ ok: true, output: readRecordedScalar(snapshot, 'recorded', 'Recorded')! })));
    const s = session();
    const run = async (input: void) => {
      const { trace, ...ran } = await inner.run(input);
      return { ...ran, trace: { ...trace!, keyOf: () => { throw new Error('no proof today'); } } };
    };
    s.registerAnalysis('statistic', { ...inner, run });
    expect((await s.declareAnalysis('statistic')).commit).toBeDefined();
    expect(s.why(target)).toMatchObject({ kernel: null, misses: expect.arrayContaining([{ tier: 'kernel', missing: 'kernel-key-unresolved' }]) });
  });

  it('preserves the built-in correlation result and both public reads', async () => {
    const s = session();
    const act = await s.declareAnalysis('statistic', { def: correlationAnalysis({ x: 'x', y: 'y' }) });
    expect(act.result).toEqual({ ok: true, output: { as: 'scalar', name: 'corr_x_y', value: 0.5 } });
    const why = s.why(target);
    expect(await vizAsTools(s).call('viz.why', { target })).toEqual(why);
    expect(why).toMatchObject({ ok: true, key: 'r', kernel: { writerId: 'correlate#1', stageIds: ['correlate', 'load'] } });
  });

  it('reads only own scalar state and permits more than one output from a snapshot', async () => {
    const chart = flowChart<Record<string, unknown>>('write values', (scope) => {
      scope.$setValue('nested', { level: 1 });
      scope.$setValue('label', 'observed');
      scope.$setValue('ready', false);
    }, 'write').build();
    const executor = new FlowChartExecutor(chart);
    await executor.run();
    const snapshot = executor.getSnapshot();
    expect(readRecordedScalar(snapshot, 'nested', 'Nested')).toBeUndefined();
    expect(readRecordedScalar(snapshot, 'missing', 'Missing')).toBeUndefined();
    expect(readRecordedScalar(snapshot, 'toString', 'Inherited')).toBeUndefined();
    expect(readRecordedScalar(snapshot, 'label', 'Label')).toEqual({ as: 'scalar', name: 'Label', value: 'observed' });
    expect(readRecordedScalar(snapshot, 'ready', 'Ready')).toEqual({ as: 'scalar', name: 'Ready', value: false });
  });
});
