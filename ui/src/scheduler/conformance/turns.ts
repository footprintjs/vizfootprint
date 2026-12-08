import { thrownWords } from '../words.js';

/** A turn when the case gives none: 10 ms of real time, a little more than a timer's or a frame's own wait. */
export const TURN_MS = 10;

/**
 * The turns a source has to answer a request: 20. A source answers in one turn
 * when it answers at all; twenty leave room for a slow host (with no `turn`,
 * 200 ms) before the check says it never answered.
 */
export const WAIT_TURNS = 20;

/** The turns watched after a run or a cancel for a run that should not come: 3, room for a late one to show itself. */
export const QUIET_TURNS = 3;

/** Lets promise continuations run (a source built on promises answers in one). */
async function settle(): Promise<void> {
  for (let round = 0; round < 10; round += 1) await Promise.resolve();
}

/** A pause on the host's real timer, or a settle where it has none. */
function pause(ms: number): Promise<void> {
  const set = (globalThis as { setTimeout?: unknown }).setTimeout;
  if (typeof set !== 'function') return settle();
  return new Promise((resolve) => (set as (callback: () => void, delay: number) => unknown)(resolve, ms));
}

/** One turn of a case. A throwing turn is a sentence, never a throw out of the check. */
export async function turnOnce(turn: (() => void | Promise<void>) | undefined): Promise<string | undefined> {
  try {
    if (turn === undefined) await pause(TURN_MS);
    else await turn();
  } catch (thrown) {
    return `its turn threw ${thrownWords(thrown)}`;
  }
  await settle();
  return undefined;
}

/** Turns until `done()` holds, up to `limit` turns. Answers the turns taken, or a sentence why it stopped. */
export async function turnUntil(turn: (() => void | Promise<void>) | undefined, done: () => boolean, limit: number): Promise<{ readonly turns: number } | { readonly failed: string }> {
  for (let turns = 0; ; turns += 1) {
    if (done()) return { turns };
    if (turns === limit) return { failed: `nothing came within ${limit} turns` };
    const failed = await turnOnce(turn);
    if (failed !== undefined) return { failed };
  }
}
