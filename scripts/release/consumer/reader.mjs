// Run against the installed archives. Both records have the same visible value.
// A number alone cannot identify which stage wrote it.
import assert from 'node:assert/strict';
import { flowChart } from 'footprintjs';
import { buildDashboard, vizAsTools } from 'vizfootprint';
import { readRecordedScalar } from 'vizfootprint/analysis';

for (const recorded of [true, false]) {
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
      scope.$setValue('result', scope.$getValue('input') + 1);
    }, 'calculate').build(),
    toRunInput: () => undefined,
    readOutput: ({ snapshot }) => ({
      ok: true, output: recorded ? readRecordedScalar(snapshot, 'result', 'Count')
        : { as: 'scalar', name: 'Count', value: 7 },
    }),
  };
  const act = await session.declareAnalysis(def.id, { def });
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
  } else {
    assert.equal(why.kernel, null);
    assert(why.misses.some(m => m.tier === 'kernel' && m.missing === 'kernel-key-unresolved'));
  }
}
