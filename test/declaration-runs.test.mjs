import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { memoryProvider } from 'vizfootprint/data';
import { NAMED, runDeclarationRuns } from './declaration-runs.twins.mjs';

// What the build before the name rule answered, recorded from that build with the same twins — re-recorded once
// for one deliberate change since: a run over another table lands by row key (its commit says `landsOn`), and
// the read of the target's keys before its commit moves where overlapping acts settle. Every answer, commit,
// table and analysis is otherwise the recording's, checked before it was re-recorded.
const before = JSON.parse(readFileSync(new URL('./declaration-runs.before.json', import.meta.url), 'utf8'));

describe('for every sequence of acts, overlapping ones included, in which no act has an agent actor, this build answers as the build before the name rule did', async () => {
  const now = JSON.parse(JSON.stringify(await runDeclarationRuns({ buildDashboard, memoryProvider })));

  it('one actor\'s acts, one after another: answers, commits, tables, rows and registered analyses', () => {
    expect(now.sequential).toEqual(before.sequential);
  });

  it('seeded interleavings of a person\'s, the system\'s and the host\'s acts', () => {
    expect(now.overlapping).toHaveLength(before.overlapping.length);
    for (const [i, run] of now.overlapping.entries()) expect(run, `interleaving with seed ${run.seed}`).toEqual(before.overlapping[i]);
  });

  for (const name of Object.keys(NAMED)) {
    it(name, () => {
      expect(now.named[name]).toEqual(before.named[name]);
    });
  }

  it('the named cases show what they say, in every order they settle', () => {
    for (const run of now.named['overlapping runs of one record analysis both land']) expect(run.answers.every(([, a]) => a.commit !== null)).toBe(true);
    for (const run of now.named['two person analyses landing one column at once both land']) expect(run.answers.map(([, a]) => a.materialized)).toEqual([['score'], ['score']]);
    for (const run of now.named['a refused def stays registered']) {
      expect(run.answers[0][1]).toMatchObject({ ok: false, commit: null });
      expect(run.analyses).toContain('bad');
    }
    for (const run of now.named['registerAnalysis during a person\'s act does not throw']) expect(run.answers.slice(1).map(([, a]) => a)).toEqual([{ returned: 'nothing' }, { returned: 'nothing' }]);
  });
});
