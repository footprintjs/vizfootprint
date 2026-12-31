/**
 * A LOG SAYS OF EACH STEP WHOSE IT IS, as the session that wrote it knew it: opened whole or one path of it alone,
 * by a session that has none of the code. Random acts of a person and an agent on two paths, from fixed seeds.
 */
import { expect, it } from 'vitest';
import type { Actor } from '../../cause/index.js';
import { mulberry32 } from '../../fdr/rng.js';
import type { CommitRecord } from '../../log/index.js';
import type { LiveSession } from '../runtime/state.js';
import type { InteractionSession } from '../index.js';
import { agentTakes, by, code, last, notes, opened, pathOf, record, session } from './acts.fixture.js';
import { wordFor } from './declarer.js';

const IDS = ['K', 'M'] as const;
const NAMES = ['z', 'w'] as const;
/** What each id may be declared as: code of its own, or one of the records. */
const SLOTS = { K: [code(100, 'z'), record(2, 'z'), record(3, 'w')], M: [code(200, 'w'), record(2, 'w'), record(3, 'z')] };

async function play(seed: number): Promise<InteractionSession> {
  const roll = mulberry32(seed);
  const pick = <T>(of: readonly T[]): T => of[Math.floor(roll() * of.length)]!;
  const s = session();
  await notes(s);
  s.newPathAt(last(s).id, 'side');
  for (let act = 0; act < 9; act++) {
    const [id, who, kind] = [pick(IDS), pick<Actor>(['user', 'agent']), roll()];
    if (kind < 0.5) await s.declareAnalysis(id, { def: pick(SLOTS[id]), cause: by(who) });
    else if (kind < 0.65) s.switchPath(pick(['main', 'side']), 'user');
    else if (kind < 0.8 && s.hasAnalysis(id)) await s.declareAnalysis(id, { cause: by(who) });
    else await s.bringOver(pick(s.log.records).id, { as: who });
  }
  return s;
}

/** Whose each step of the log is, in the session's own book. */
function whoseSteps(s: InteractionSession, log: readonly CommitRecord[]): readonly unknown[] {
  const book = (s as unknown as LiveSession).stepDeclaredBy;
  return log.filter(({ id }) => book.has(id)).map(({ id }) => [id, wordFor(book.get(id)!)]);
}

it('says the same live and opened again, and an agent gets no more there', async () => {
  let steps = 0;
  const answers = new Set<string>();
  for (let seed = 0; seed < 60; seed++) {
    const live = await play(seed);
    const path = pathOf(live);
    steps += whoseSteps(live, live.log.records).length;
    expect(whoseSteps(await opened(live.log.records), live.log.records), `seed ${seed}`).toEqual(whoseSteps(live, live.log.records));
    expect(whoseSteps(await opened(path), path), `seed ${seed}, its path alone`).toEqual(whoseSteps(live, path));
    for (const name of NAMES) {
      const again = await opened(live.log.records);
      again.seek(live.cursor()!, 'user');
      const [there, here] = [await agentTakes(again, 'other', name), await agentTakes(live, 'other', name)];
      expect(there, `seed ${seed}, column ${name}`).toBe(here);
      answers.add(`${name} ${here}`);
    }
  }
  // the seeds reach what this is about
  expect(steps).toBeGreaterThan(200);
  expect([...answers].sort()).toEqual(['w false', 'w true', 'z false', 'z true']);
});
