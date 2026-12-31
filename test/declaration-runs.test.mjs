import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { memoryProvider } from 'vizfootprint/data';
import { allCalculations } from 'vizfootprint/calculations';
import { NAMED, runDeclarationRuns } from './declaration-runs.twins.mjs';

// What the build before the name rule answered, recorded from that build with the same twins — re-recorded once
// for one deliberate change since: per-row values land by row identity, never by position. A run over another
// table lands by key (its commit says `landsOn`, `missing`, `unplaced`), and rows a run is handed are placed by
// the table's key; the read of the target's keys before the commit moves where overlapping acts settle. Only the
// interleavings holding such an act differ from the earlier recording (seeds 1, 3, 4, 10, 12, 13, 14, 16, 18, 21,
// 23, 38), and only by that order and those fields; every answer, commit, table and analysis is otherwise equal.
// Re-recorded a second time for a second deliberate change: an act is bound to the position it read. Of acts that
// overlap, the first to commit lands and every other one, having read the session before that commit, lands
// nothing and answers `stale-offer`. The sequential runs and two named cases are unchanged; in the interleavings
// every changed answer is such a refusal or a commit id moved down by the refusals before it.
// Re-recorded a third time for a third deliberate change: an act that can leave nothing behind is refused before
// its commit. The sequential runs and three named cases are unchanged. In the interleavings the refusal changes
// only the runs that hold such an act (the column over the table's own "region": seeds 2, 12, 15, 17, 25, 33, 34,
// 35). An act may also ask its engine for the table's columns before it commits, here where the scheduler still
// holds the answer the build asked for; asking changes no answer but which of the overlapping acts commits first
// (seeds 2, 12, 16, 17, 21, 25, 28, 29, 30, 33, 34, 35, and one order of the first named case).
// Re-recorded a fourth time for a fourth deliberate change: an act over rows it is handed says `rows: 'given'` on its
// commit where the table gives another answer. To find out, an analysis that lands no column has its table read beside
// its run: one more answer that waits at the scheduler, which then draws in another order. So of the runs that hold the
// refused correlation (it is handed its rows), four settle differently (seeds 1, 8, 22, 35). Everywhere else the word is
// the only difference: the runs of the person and of the system, and seeds 11, 12, 18, 38. With the reads of that
// correlation let through at once, on both builds, the word is the only difference in 400 seeds.
const before = JSON.parse(readFileSync(new URL('./declaration-runs.before.json', import.meta.url), 'utf8'));

describe('for every sequence of acts, overlapping ones included, in which no act has an agent actor, this build answers as the build before the name rule did', async () => {
  const now = JSON.parse(JSON.stringify(await runDeclarationRuns({ buildDashboard, memoryProvider, allCalculations })));

  it('one actor\'s acts, one after another: answers, commits, tables, rows and registered analyses', () => {
    // every commit of an agent says since whose analysis it ran (`declaredBy`); a person's and the system's say nothing new
    const without = JSON.parse(JSON.stringify(now.sequential), function (key, value) { return key === 'declaredBy' ? undefined : value; });
    expect(without).toEqual(before.sequential);
    const says = Object.fromEntries(now.sequential.map((run) => [run.actor, [...new Set(JSON.stringify(run).match(/(?<="declaredBy":")\w+/g))].sort()]));
    expect(says).toEqual({ agent: ['definition', 'host'], user: [], system: [] });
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
    const firstLandsRestMoved = (answers) => {
      expect(answers.filter(([, a]) => a.commit !== null)).toHaveLength(1);
      for (const [, a] of answers.filter(([, a]) => a.commit === null)) expect(a.gap.code).toBe('stale-offer');
    };
    for (const run of now.named['overlapping runs of one record analysis: the first to commit lands, the others are refused as moved']) firstLandsRestMoved(run.answers);
    for (const run of now.named['two person analyses landing one column at once: the first to commit lands, the other is refused as moved']) {
      firstLandsRestMoved(run.answers);
      expect(run.answers.map(([, a]) => a.materialized).filter((m) => m !== null)).toEqual([['score']]);
    }
    for (const run of now.named['a refused def stays registered']) {
      expect(run.answers[0][1]).toMatchObject({ ok: false, commit: null });
      expect(run.analyses).toContain('bad');
    }
    for (const run of now.named['registerAnalysis during a person\'s act does not throw']) expect(run.answers.slice(1).map(([, a]) => a)).toEqual([{ returned: 'nothing' }, { returned: 'nothing' }]);
  });
});
