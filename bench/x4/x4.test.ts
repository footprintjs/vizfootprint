/**
 * X4 (R15) acceptance — WRITTEN FIRST, before the bench implementation.
 *
 * Claim under test: Mosaic owns the 60Hz hot path; our commit log never sits
 * in it (commit-on-intent). During a 3s / 60Hz brush gesture (180 transient
 * Selection.update calls via requestAnimationFrame, each followed by N=100k
 * synthetic rows of predicate-evaluation work), the CauseSelectionSession
 * commit log:
 *
 *   (R13) records EXACTLY ONE commit for the whole gesture (at gesture end),
 *   and adds ~ZERO main-thread blocking versus logging disabled — measured
 *   as the delta in PerformanceObserver('longtask') counts and total
 *   blocking time (TBT = Σ max(0, duration − 50ms)) between
 *     (a) mode 'log'   — commit log attached, one commit on gesture end
 *     (b) mode 'nolog' — no log anywhere, raw Mosaic only.
 *
 * Both arms run the byte-identical hot path: same seeded data, same 180
 * clauseInterval → selection.update calls, same 100k-row scan per update.
 * The ONLY difference is the session object existing and its single
 * gesture-end commit.
 *
 * Environment: the locked Chromium headless shell driven by
 * playwright-core; the page runs the real @uwdata/mosaic-core Selection and
 * the real CauseSelectionSession from src/log/log.ts (L1), bundled by
 * esbuild at test time. Runs are interleaved (nolog, log, nolog, log, …) to
 * cancel warm-up/thermal drift.
 */

import { afterAll, beforeAll, describe, it, expect } from 'vitest';
import { workloadDeadline } from '../../test/workload/deadline.mjs';
import { openX4, summarizeX4 } from './runner.mjs';

// Case | Before | After
// Detector and four gestures | One timed test | One control and one test per gesture in order
// Whole-run budget | Two means per arm | Same four checksums, means, limits and deadline

// Give the browser bench ample room; a hard-kill watchdog inside the runner
// guarantees we fail fast instead of hanging if the renderer ever stalls.
const BENCH_TIMEOUT_MS = 240_000;

describe('X4 (R15): commit log stays out of the Mosaic 60Hz hot path', { shuffle: false, concurrent: false }, () => {
  let bench: Awaited<ReturnType<typeof openX4>>;
  let detector: Awaited<ReturnType<typeof bench.detectorControl>>;
  const runs: Awaited<ReturnType<typeof bench.gesture>>[] = [];
  let deadline: ReturnType<typeof workloadDeadline>;
  beforeAll(async () => {
    deadline = workloadDeadline(BENCH_TIMEOUT_MS);
    bench = await openX4(4, deadline);
  }, BENCH_TIMEOUT_MS);
  afterAll(async () => {
    await bench?.close();
    deadline.remaining();
  }, BENCH_TIMEOUT_MS);

  it('detects the deliberate long task in the measurement browser', async () => {
    detector = await bench.detectorControl();
    expect(detector.longTasks).toBeGreaterThanOrEqual(1);
    expect(detector.maxDurationMs).toBeGreaterThan(50);
  }, BENCH_TIMEOUT_MS);

  for (const rep of [0, 1]) {
    for (const mode of ['nolog', 'log'] as const) {
      it(`R13: pair ${rep + 1}, ${mode}, 180 frames over 100k rows`, async () => {
        const r = await bench.gesture({ mode, rows: 100_000, frames: 180, seed: 42 });
        expect(r.mode).toBe(mode);
        expect(r.stalled).toBe(false);
        expect(r.frames).toBe(180);
        expect(r.commits).toBe(mode === 'log' ? 1 : 0);
        expect(r.selectionClauseCount).toBe(1);
        if (mode === 'log') {
          expect(r.activeClauseCause).toEqual({
            requestedBy: 'user', computedBy: 'user', intent: 'brush amount to final window',
          });
        }
        runs.push(r);
      }, BENCH_TIMEOUT_MS);
    }
  }

  it('R13: compares the checksums and main-thread budget across all four gestures', () => {
    deadline.remaining();
    expect(runs.map(r => r.mode)).toEqual(['nolog', 'log', 'nolog', 'log']);
    expect(new Set(runs.map(r => r.checksum)).size).toBe(1);
    const { summary } = summarizeX4(runs, detector);
    // --- THE NUMBER: main-thread budget delta ~ 0 --------------------------
    // "≈ 0" bound: less than one long task of difference on average, and
    // less than one frame (16ms) of TBT difference. Measured values are
    // printed so the report states real numbers, not just a pass.
    const longTaskDelta = Math.abs(
      summary.log.longTasksMean - summary.nolog.longTasksMean,
    );
    const tbtDelta = Math.abs(summary.log.tbtMsMean - summary.nolog.tbtMsMean);
    expect(longTaskDelta).toBeLessThanOrEqual(1);
    expect(tbtDelta).toBeLessThanOrEqual(16);

    // publish the measured table into the test output (anti-fabrication)
    // eslint-disable-next-line no-console
    console.log(summary.table);
    // eslint-disable-next-line no-console
    console.log(
      `MEASURED: longTasks log=${summary.log.longTasksMean} nolog=${summary.nolog.longTasksMean} delta=${longTaskDelta}` +
        ` | TBT(ms) log=${summary.log.tbtMsMean.toFixed(2)} nolog=${summary.nolog.tbtMsMean.toFixed(2)} delta=${tbtDelta.toFixed(2)}` +
        ` | one-commit cost=${summary.log.commitMsMean.toFixed(3)}ms (after gesture end)`,
    );
  }, BENCH_TIMEOUT_MS);
});
