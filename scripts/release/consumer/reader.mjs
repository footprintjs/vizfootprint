// Run against the installed archive. Both records have the same visible value.
// A number alone cannot identify which stage wrote it.
import assert from 'node:assert/strict';
import { flowChart } from 'footprintjs';
import { keysReadFromExecutionTree, sliceForKey, sliceToJSON } from 'foottrace';
import { buildDashboard, vizAsTools } from 'vizfootprint';
import { defineAnalysis, readRecordedScalar } from 'vizfootprint/calculations';

let namesAbsentReads;
for (const recorded of [true, false]) {
  let run;
  const session = await buildDashboard({
    data: { sales: { rows: [{ units: 6 }] } }, defaultTable: 'sales',
    actors: { chart: { actor: 'user' } },
  }).createSession();
  const def = {
    id: 'units', kind: 'transform', produces: 'scalar', inputs: [],
    build: () => flowChart('set up', scope => {
      scope.$setValue('other', 7);
      scope.$setValue('input', 6);
    }, 'setup').addFunction('compute', scope => {
      scope.$setValue('result', scope.$getValue('input') + (scope.$getValue('bonus') ?? 1));
    }, 'calculate').build(),
    toRunInput: () => undefined,
    readOutput: ({ snapshot }) => {
      run = snapshot;
      return {
        ok: true, output: recorded ? readRecordedScalar(snapshot, 'result', 'Count')
          : { as: 'scalar', name: 'Count', value: 7 },
      };
    },
  };
  const act = await session.declareAnalysis(def.id, { def: defineAnalysis(def) });
  assert.deepEqual(act.result, { ok: true, output: { as: 'scalar', name: 'Count', value: 7 } });
  const target = { kind: 'hypothesis', analysisId: def.id };
  const why = session.why(target);
  assert.deepEqual(await vizAsTools(session).call('viz.why', { target }), why);
  assert.equal(why.ok, true);
  assert.equal(why.viz.commitId, act.commit.id);
  if (recorded) {
    assert.equal(why.key, 'result');
    assert.equal(why.kernel.writerId, 'calculate#1');
    assert.deepEqual(why.kernel.stageIds, ['calculate', 'setup']);
    // The step looked for "bonus" and nobody had written it: what this reader says of that is in the answer.
    const slice = sliceToJSON(sliceForKey(run.commitLog, 'result', keysReadFromExecutionTree(run.executionTree)));
    const absent = slice.nodes['calculate#1'].absentReads;
    namesAbsentReads = absent !== undefined;
    assert.deepEqual(why.kernel.limits.absentReads, absent && [{ commitId: 'calculate#1', keys: ['bonus'] }]);
    assert.deepEqual(why.kernel.limits.preRun, [{ commitId: 'calculate#1', keys: ['bonus'] }]);
    assert.equal(why.flags.kernelLimitsReported, true);
  } else {
    assert.equal(why.kernel, null);
    assert(why.misses.some(m => m.tier === 'kernel' && m.missing === 'kernel-key-unresolved'));
  }
}
console.log(JSON.stringify({ namesAbsentReads }));
