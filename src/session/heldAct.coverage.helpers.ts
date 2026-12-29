/**
 * A dashboard whose engine can be HELD OPEN: while held, every read of the
 * table waits until the test lets it go. An act that reads the engine before
 * its commit can be started, left waiting, and the history moved under it.
 * Not shipped (a test helper); made-up rows only.
 */
import { buildDashboard } from '../def/index.js';
import type { Cause } from '../cause/index.js';
import { memoryProvider, reject, type DataProvider } from '../data/index.js';
import type { InteractionSession } from './index.js';
import { makeDashboardDef, SAMPLE_ROWS } from './dashboard.fixture.js';
import { allCalculations } from '../calculations/index.js';

export const cause: Cause = { requestedBy: 'user', computedBy: 'user' };

export interface HeldDashboard {
  readonly s: InteractionSession;
  /** From now on every read of the engine waits. */
  hold(): void;
  /** New reads go through; the ones already waiting keep waiting. */
  stopHolding(): void;
  /** Let every waiting read go, and stop holding. */
  release(): Promise<void>;
  /** Let the first waiting read go, and keep holding the rest and every new one. */
  releaseOne(): Promise<void>;
  /** How many reads are waiting now. */
  waiting(): number;
  /** From now on the engine describes no table: an act that asks for its column is refused. */
  down(): void;
}

/** Let every act that was let go run on to its end, or to its next held read. */
async function settle(): Promise<void> {
  for (let i = 0; i < 200; i += 1) await Promise.resolve();
}

export function heldDashboard(): HeldDashboard {
  const real = memoryProvider(SAMPLE_ROWS, { tableName: 'data' });
  let holding = false;
  let isDown = false;
  let waiters: (() => void)[] = [];
  const gate = async (): Promise<void> => {
    if (!holding) return;
    await new Promise<void>((resolve) => waiters.push(resolve));
  };
  const provider: DataProvider = {
    ...real,
    columns: async (table) => { await gate(); return isDown ? reject('memory', 'columns', 'no-backend-connection') : real.columns(table); },
    evaluate: async (table, clause, options) => { await gate(); return real.evaluate(table, clause, options); },
  };
  const s = buildDashboard(makeDashboardDef(), { analyses: allCalculations, providers: { data: provider } }).createSession();
  return {
    s,
    hold: () => { holding = true; },
    stopHolding: () => { holding = false; },
    release: async () => {
      holding = false;
      const go = waiters;
      waiters = [];
      for (const resolve of go) resolve();
      await settle();
    },
    releaseOne: async () => {
      waiters.shift()?.();
      await settle();
    },
    waiting: () => waiters.length,
    down: () => { isDown = true; },
  };
}

/** Wait until the engine holds `n` reads (an act reached its first read). */
export async function untilWaiting(d: HeldDashboard, n = 1): Promise<void> {
  for (let i = 0; i < 200 && d.waiting() < n; i += 1) await Promise.resolve();
  if (d.waiting() < n) throw new Error(`the engine holds ${d.waiting()} reads, not ${n}`);
}
