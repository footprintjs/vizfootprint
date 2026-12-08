/**
 * The scheduler's laws over random job mixes. The repository does not use
 * fast-check, so this draws its mixes from a seeded generator (mulberry32):
 * each seed is one mix, the same on every run, and a failure names its seed.
 *
 * | law, for every mix                                                           |
 * |------------------------------------------------------------------------------|
 * | every job ends exactly once (`ended` settles once, `end()` set, none pending)  |
 * | no step runs after its job ended                                               |
 * | within a slice, a job is stepped at most once, and higher priority first       |
 * | a lower job is never stepped in a slice while a higher one waiting is not      |
 * | every end is one of `done`, `cancelled`, `failed`, and its words name the job  |
 *
 * A mix: up to 30 turns; each turn starts up to three jobs (any priority, a
 * key from a small set or none, an owner shared with other jobs or its own),
 * may abort an owner, and runs a slice on a hand-turned source. A job costs
 * 0–6 ms a step and finishes in 1–5 steps; some throw, some return no
 * progress, some abort their own owner mid-step. The budget is fixed (1–10
 * ms) or adaptive. After the last turn, slices run until none is asked for.
 */
import { describe, expect, it } from 'vitest';
import { adaptive, createScheduler, fixed, manual, PRIORITIES, type Job, type JobPriority } from './index.js';

const SEEDS = 300;

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Stepped {
  readonly id: number;
  readonly rank: number;
}

async function runMix(seed: number): Promise<void> {
  const random = mulberry32(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)] as T;
  const frames = manual();
  const scheduler = createScheduler({ frames, budget: random() < 0.5 ? fixed(1 + Math.floor(random() * 10)) : adaptive() });
  const owners: AbortController[] = [];
  const jobs: Job[] = [];
  const settled = new Map<number, number>();
  const violations: string[] = [];
  let slice: Stepped[] = [];

  function start(): void {
    const priority = pick<JobPriority>(PRIORITIES);
    const key = pick([undefined, undefined, 'points', 'lines', 'hover']);
    const owner = owners.length > 0 && random() < 0.4 ? pick(owners) : new AbortController();
    if (!owners.includes(owner)) owners.push(owner);
    const cost = Math.floor(random() * 7);
    const steps = 1 + Math.floor(random() * 5);
    const fault = pick(['none', 'none', 'none', 'throws', 'garbage', 'aborts'] as const);
    const faultAt = 1 + Math.floor(random() * steps);
    let done = 0;
    let job: Job | undefined;
    job = scheduler.startJob(owner.signal, () => {
      const self = job as Job;
      if (self.end() !== undefined) violations.push(`job ${self.id} was stepped after it ended`);
      slice.push({ id: self.id, rank: PRIORITIES.indexOf(self.priority) });
      frames.advance(cost);
      done += 1;
      if (fault !== 'none' && done === faultAt) {
        if (fault === 'throws') throw new Error('step broke');
        if (fault === 'garbage') return Number.NaN;
        owner.abort();
      }
      return done / steps;
    }, { priority, key });
    settled.set(job.id, 0);
    void job.ended.then(() => settled.set((job as Job).id, (settled.get((job as Job).id) ?? 0) + 1));
    jobs.push(job);
  }

  function turnSlice(): boolean {
    const waiting = new Map(jobs.filter((job) => job.end() === undefined).map((job) => [job.id, PRIORITIES.indexOf(job.priority)]));
    slice = [];
    const ran = frames.runSlice(random() < 0.2 ? frames.now() + random() * 4 : undefined);
    const ids = slice.map((step) => step.id);
    if (new Set(ids).size !== ids.length) violations.push(`a job was stepped twice in one slice: ${ids.join(', ')}`);
    for (let i = 1; i < slice.length; i += 1) {
      if ((slice[i] as Stepped).rank < (slice[i - 1] as Stepped).rank) violations.push(`a higher job waited behind a lower one: ${ids.join(', ')}`);
    }
    const lowest = Math.max(-1, ...slice.map((step) => step.rank));
    for (const [id, rank] of waiting) {
      const job = jobs[id - 1] as Job;
      // a job that ended before its turn came (its owner aborted by another job's step) is not waiting any more
      const endedUnstepped = job.end() !== undefined && !ids.includes(id);
      if (rank < lowest && !ids.includes(id) && !endedUnstepped) violations.push(`job ${id} (rank ${rank}) was passed over for a rank ${lowest} job`);
    }
    return ran;
  }

  const turns = 1 + Math.floor(random() * 30);
  for (let turn = 0; turn < turns; turn += 1) {
    const starts = Math.floor(random() * 4);
    for (let i = 0; i < starts; i += 1) start();
    if (owners.length > 0 && random() < 0.15) pick(owners).abort();
    turnSlice();
  }
  for (let rounds = 0; turnSlice(); rounds += 1) {
    if (rounds > 10_000) throw new Error(`seed ${seed}: the slices never stopped`);
  }
  await Promise.resolve();
  await Promise.resolve();

  expect.soft(violations, `seed ${seed}`).toEqual([]);
  expect(scheduler.pending(), `seed ${seed}`).toBe(0);
  expect(frames.armed(), `seed ${seed}`).toBe(0);
  for (const job of jobs) {
    const end = job.end();
    expect(end, `seed ${seed} job ${job.id}`).toBeDefined();
    expect(['done', 'cancelled', 'failed']).toContain(end?.outcome);
    expect(end?.words.startsWith(`job ${job.id}`)).toBe(true);
    expect(settled.get(job.id), `seed ${seed} job ${job.id} settled`).toBe(1);
  }
}

describe('the laws over random job mixes', () => {
  it(`hold for ${SEEDS} seeded mixes`, async () => {
    for (let seed = 1; seed <= SEEDS; seed += 1) await runMix(seed);
  });
});
