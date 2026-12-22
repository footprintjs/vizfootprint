/** The `layered` bench: its shapes cost what they are asked to cost, and its page says when the numbers are void. */
import { describe, expect, it } from 'vitest';
import { downwardOf } from '../../src/analysis/layout/layered/downward.js';
import { ranksOf } from '../../src/analysis/layout/layered/ranks.js';
import { LAYERED_STEP_CAP, stepsOf } from '../../src/analysis/layout/layered.js';
import { SHAPES } from './layered-shapes.js';
// @ts-expect-error the page writer is plain .mjs, so the runner needs no build step
import { layeredTableOf } from './layered-table.mjs';
import results from './layered-results.json' with { type: 'json' };

const stepsOfShape = (shape: string, steps: number): number => {
  const { nodes, edges } = SHAPES[shape]!(steps);
  const below = downwardOf(nodes, edges);
  return stepsOf({ below, rank: ranksOf(below) });
};

describe('the shapes', () => {
  it.each(Object.keys(SHAPES))('%s comes close to the steps asked for', (shape) => {
    for (const steps of [12_500, 50_000]) {
      const ratio = stepsOfShape(shape, steps) / steps;
      expect(ratio).toBeGreaterThan(0.8);
      expect(ratio).toBeLessThan(1.2);
    }
  });
});

describe('the page', () => {
  it('was measured against the ceiling the layout has, with both controls alive', () => {
    expect(results.cap).toBe(LAYERED_STEP_CAP);
    expect(results.controls.live).toBe(true);
    expect(layeredTableOf(results)).toContain('The ceiling is 50,000 steps');
  });

  it('voids every number when a control is dead', () => {
    const page = layeredTableOf({ ...results, controls: { ...results.controls, grows: false, live: false } });
    expect(page).toContain('**CONTROL FAILED. Every number below is void.**');
    expect(page).not.toContain('Controls: a block');
  });
});
