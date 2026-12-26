/** ONE CHECK ACROSS MANY RANDOM SESSIONS, for the tests that hold a record against sessions that nobody wrote by hand (`./sessionRecord.property.test.ts`). */
import type { BuiltinAnalysisDecl } from '../def/index.js';
import type { Found } from './checks.coverage.helpers.js';
import { randomSession, type RandomOptions, type RandomSession } from './sessions.coverage.helpers.js';

const STEPS = 30;

/** What a check found in the sessions of the seeds `from` to `to`, each complaint with its seed, and which kinds of calculation those sessions had. */
export async function across(from: number, to: number, check: (one: RandomSession) => Found | Promise<Found>, options: RandomOptions = {}): Promise<Found & { readonly kinds: readonly string[] }> {
  const wrong: string[] = [];
  const kinds = new Set<string>();
  let looked = 0;
  for (let seed = from; seed < to; seed += 1) {
    const one = await randomSession(seed, STEPS, options);
    const found = await check(one);
    looked += found.looked;
    wrong.push(...found.wrong.map((complaint) => `seed ${seed}: ${complaint}`));
    for (const { value } of one.session.log.records) kinds.add((value as { readonly def?: BuiltinAnalysisDecl } | null)?.def?.builtin ?? '');
  }
  return { looked, wrong, kinds: [...kinds].filter((kind) => kind !== '').sort() };
}
