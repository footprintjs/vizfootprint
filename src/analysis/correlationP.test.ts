/**
 * The correlation's DEFAULT judge is the exact t test, and "no p" stays honest
 * downstream: a pair with no p is NOT TESTED — the run returns the degenerate
 * result with its n, no hypothesis is emitted, and the false-discovery
 * procedure neither counts it nor rejects it.
 */
import { describe, expect, it } from 'vitest';
import type { HypothesisRecord } from '../fdr/index.js';
import { correlationAnalysis, correlationPValue, normalApproxPValue, type DataRow } from '../calculations/index.js';

const rows = (pairs: ReadonlyArray<readonly [number, number]>): DataRow[] => pairs.map(([x, y]) => ({ x, y }));
/** r = 0.98 over 3 rows: t on ONE degree of freedom. */
const THREE = rows([[1, 1], [2, 3], [3, 3.2]]);

describe('correlationAnalysis — the default judge is the exact t test on n − 2 degrees of freedom', () => {
  it('three rows: the p is the t test p (about 0.13), not the large-sample one (far below 0.05)', async () => {
    const { result, hypothesis } = await correlationAnalysis({ x: 'x', y: 'y' }).run(THREE);
    expect(result.ok).toBe(true);
    const r = result.ok ? (result.output.value as number) : Number.NaN;
    expect(hypothesis!.pValue).toBe(correlationPValue(r, 3));
    expect(hypothesis!.pValue).toBeCloseTo(1 - (2 / Math.PI) * Math.atan(Math.abs(r * Math.sqrt(1 / (1 - r * r)))), 12);
    expect(hypothesis!.pValue).toBeGreaterThan(0.1);
    // the large-sample approximation would have called it significant
    expect(normalApproxPValue(r, 3)).toBeLessThan(0.05);
  });

  it('two rows have no p: the pair is not tested — the degenerate result with its n, no hypothesis, nothing in the sink', async () => {
    const captured: HypothesisRecord[] = [];
    const { result, hypothesis } = await correlationAnalysis({ x: 'x', y: 'y' }).run(rows([[1, 1], [2, 5]]), { sink: (h) => captured.push(h) });
    expect(result).toEqual({ ok: false, reason: 'degenerate-fit', n: 2, fitDegenerate: true, missing: 'p-value' });
    expect(hypothesis).toBeUndefined();
    expect(captured).toEqual([]);
  });

  it('a perfect line over five rows is p = 0 exactly (the formatter prints a bound), and rounding never makes it "no p"', async () => {
    const xs = [0.1, 0.2, 0.30000000000000004, 0.4, 0.5];
    const line = xs.map((x) => ({ x, y: x * 5.1 + 1 })); // unbounded, r would be 1.0000000000000002
    const { result, hypothesis } = await correlationAnalysis({ x: 'x', y: 'y' }).run(line);
    expect(result.ok && result.output.value).toBe(1);
    expect(hypothesis!.pValue).toBe(0);
  });
});

describe('correlationAnalysis — a caller-supplied judge', () => {
  it('is asked once per run, with r and n, and its p is the one recorded', async () => {
    const asked: Array<[number, number]> = [];
    const { hypothesis } = await correlationAnalysis({ x: 'x', y: 'y', pValue: (r, n) => (asked.push([r, n]), 0.25) }).run(THREE);
    expect(asked).toHaveLength(1);
    expect(asked[0]![1]).toBe(3);
    expect(hypothesis!.pValue).toBe(0.25);
  });

  it('may answer "no p" (undefined): the pair is then not tested, whatever its n', async () => {
    const captured: HypothesisRecord[] = [];
    const { result, hypothesis } = await correlationAnalysis({ x: 'x', y: 'y', pValue: () => undefined }).run(THREE, { sink: (h) => captured.push(h) });
    expect(result).toEqual({ ok: false, reason: 'degenerate-fit', n: 3, fitDegenerate: true, missing: 'p-value' });
    expect(hypothesis).toBeUndefined();
    expect(captured).toEqual([]);
  });

  it('a minimum-rows policy is the host\'s, written as its own judge', async () => {
    const atLeast = (minRows: number) => (r: number, n: number) => (n < minRows ? undefined : correlationPValue(r, n));
    expect((await correlationAnalysis({ x: 'x', y: 'y', pValue: atLeast(10) }).run(THREE)).hypothesis).toBeUndefined();
    expect((await correlationAnalysis({ x: 'x', y: 'y', pValue: atLeast(3) }).run(THREE)).hypothesis).toBeDefined();
  });

  it('a minimum-rows judge refusing 50 rows with r = 0.9: the r was computed, only the p-value is missing — not a claim that no fit exists', async () => {
    // 50 rows, y = x + a fixed wobble: r about 0.9 (checked below)
    const fifty = rows(Array.from({ length: 50 }, (_, i) => [i, i + 10 * Math.sin(i * 7.3)] as const));
    const r = (await correlationAnalysis({ x: 'x', y: 'y' }).run(fifty)).result;
    expect(r.ok && (r.output.value as number)).toBeGreaterThan(0.85);
    const { result, hypothesis } = await correlationAnalysis({ x: 'x', y: 'y', pValue: (rr, n) => (n < 100 ? undefined : correlationPValue(rr, n)) }).run(fifty);
    expect(result).toEqual({ ok: false, reason: 'degenerate-fit', n: 50, fitDegenerate: true, missing: 'p-value' });
    expect(hypothesis).toBeUndefined();
  });

  it('no finite r (a column that never varies): the fit itself is missing', async () => {
    const { result } = await correlationAnalysis({ x: 'x', y: 'y' }).run(rows([[1, 3], [2, 3], [3, 3], [4, 3]]));
    expect(result).toEqual({ ok: false, reason: 'degenerate-fit', n: 4, fitDegenerate: true, missing: 'fit' });
  });

  it('a snapshot its own run never accepted has no p: NaN, which defineAnalysis refuses by name', () => {
    const mod = correlationAnalysis({ x: 'x', y: 'y' });
    const ctx = { snapshot: {}, input: THREE, output: { as: 'scalar', name: 'corr_x_y', value: 1 } } as unknown as Parameters<NonNullable<typeof mod.def.test>['pValue']>[0];
    expect(mod.def.test!.pValue(ctx)).toBeNaN();
  });
});
