/**
 * RANDOM HISTORIES, DISTURBED WHILE A YES TO ADOPT A PATH LANDS. Whatever the page or a person does meanwhile, what lands
 * is the first steps of the path as it was shown, each as it was there: never a later one without the ones before it.
 */
import { expect, it } from 'vitest';
import { allCalculations } from '../calculations/index.js';
import { buildDashboard, type AnalysisSlot } from '../def/index.js';
import type { InteractionSession } from '../session/index.js';
import type { LiveSession } from '../session/runtime/state.js';
import { vizAsTools, type VizPrepared } from './index.js';

const KIM = { approval: { by: 'user', approver: 'Kim' } } as const;
const PERSON = { requestedBy: 'user', computedBy: 'user' } as const;
const NAMES = ['more', 'two'] as const;

/** The same numbers for the same seed, between 0 and 1. */
function numbersOf(seed: number): () => number {
  let at = seed >>> 0;
  return () => {
    at = (at + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(at ^ (at >>> 15), 1 | at);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}
type Next = () => number;
const oneOf = <T>(next: Next, list: readonly T[]): T => list[Math.floor(next() * list.length)]!;
/** A calculation. Now and then it fills the column of the other name. */
const slot = (next: Next, id: string): AnalysisSlot => ({ builtin: 'formula', table: 'sales', name: next() < 0.85 ? id : oneOf(next, NAMES), expression: `cups * ${oneOf(next, [2, 3])}` });
const run = (on: InteractionSession, analysisId: string, def?: AnalysisSlot) => on.dispatch({ verb: 'analyze', analysisId, ...(def ? { def } : {}), cause: PERSON });
const pick = (on: InteractionSession, viewId: string, day: string) => on.dispatch({ verb: 'select', viewId, field: 'day', value: day, cause: PERSON });

/** One act where the session stands. */
async function act(on: InteractionSession, next: Next): Promise<void> {
  const [id, kind] = [oneOf(next, NAMES), next()];
  if (kind < 0.3) on.registerAnalysis(id, slot(next, id));
  if (kind < 0.4) return void (on.hasAnalysis(id) && (await run(on, id)));
  if (kind < 0.6) return void (await vizAsTools(on).call('viz.declare_analysis', { analysisId: id, def: slot(next, id) }));
  if (kind < 0.9) return void (await on.dispatch({ verb: 'filter', viewId: 'dots', field: oneOf(next, NAMES), range: [2, 6], cause: PERSON }));
  await pick(on, 'bars', oneOf(next, ['Mon', 'Tue', 'Wed']));
}
/** What leaves the session where it stood: the page registers, or a person's act is overtaken by a jump. */
async function disturb(on: InteractionSession, next: Next): Promise<void> {
  const [id, kind] = [oneOf(next, NAMES), next()];
  const again = (on as unknown as LiveSession).analysis(id)?.record as AnalysisSlot | undefined;
  if (kind < 0.4 || again === undefined) return void on.registerAnalysis(id, slot(next, id));
  if (kind < 0.7) return void on.registerAnalysis(id, again);
  const begun = run(on, id, slot(next, id));
  on.switchPath('third');
  await begun;
  on.switchPath('main');
}

async function history(seed: number) {
  const next = numbersOf(seed);
  const on = buildDashboard({
    data: { sales: { rows: [{ id: 'a', day: 'Mon', cups: 1 }, { id: 'b', day: 'Tue', cups: 2 }, { id: 'c', day: 'Wed', cups: 3 }], key: 'id' } },
    defaultTable: 'sales',
    actors: { bars: { actor: 'user', label: 'Bars' }, dots: { actor: 'user', label: 'Dots' } },
    encodings: ['bars', 'dots'].map((viewId) => ({ viewId, chartKind: 'bar', channels: ['x'], initial: { x: 'day' } })),
  }, { analyses: allCalculations }).createSession();
  await pick(on, 'bars', 'Mon');
  const fork = on.cursor()!;
  on.newPathAt(fork, 'third');
  await pick(on, 'dots', 'Wed');
  on.newPathAt(fork, 'side');
  for (let left = 2 + Math.floor(next() * 3); left > 0; left -= 1) await act(on, next);
  const shown = on.commits('path').slice(1);
  on.switchPath('main');
  for (let left = Math.floor(next() * 3); left > 0; left -= 1) await (next() < 0.4 ? act(on, next) : disturb(on, next));
  const call = (await vizAsTools(on).prepare('viz.paths', { action: 'adopt', name: 'side' })) as Extract<VizPrepared, { status: 'ready' }>;
  return { on, call, shown, next };
}
/** What a step did, without who did it, when and where. */
const did = ({ viewId, kind, field, value }: ReturnType<InteractionSession['commits']>[number]) => JSON.stringify([viewId, kind, field, (value as { def?: unknown } | null)?.def ?? value]);

it('lands the first steps as they were shown, or none', async () => {
  const seen = { whole: 0, part: 0, none: 0 };
  for (let seed = 1; seed <= 60; seed += 1) for (const turns of [-1, 0, 3, 9, 18]) {
    const { on, call, shown, next } = await history(seed);
    if (turns < 0) await disturb(on, next); // while the person decides
    const before = new Set(on.commits('anywhere').map(({ id }) => id));
    const landing = call.land(KIM);
    for (let left = turns; left > 0; left -= 1) await null;
    if (turns >= 0) await disturb(on, next); // while it lands
    await landing;
    const landed = on.commits('anywhere').filter(({ id, approval }) => !before.has(id) && approval?.approver === 'Kim');
    expect(landed.map(({ cause }) => cause.replayedFrom), `seed ${seed}, ${turns} turns`).toEqual(shown.slice(0, landed.length).map(({ id }) => id));
    expect(landed.map(did), `seed ${seed}, ${turns} turns`).toEqual(shown.slice(0, landed.length).map(did));
    seen[landed.length === shown.length ? 'whole' : landed.length > 0 ? 'part' : 'none'] += 1;
  }
  expect(Math.min(...Object.values(seen))).toBeGreaterThan(20); // each of the three did happen
});
