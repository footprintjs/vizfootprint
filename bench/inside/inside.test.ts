/** The bench of going inside a box: its page was measured at the size it names, and says when the numbers are void. */
import { describe, expect, it } from 'vitest';
// @ts-expect-error the page writer is plain .mjs, so the runner needs no build step
import { tableOf } from './table.mjs';
import results from './results.json' with { type: 'json' };

describe('the page', () => {
  it('was measured at the size a map is meant for, with both controls alive', () => {
    expect(results.controls.live).toBe(true);
    expect(results.sizes[0]).toMatchObject({ nodes: 5_000, boxes: 400, edges: 10_000 });
    expect(tableOf(results)).toContain('| step | 5,000 nodes, 400 boxes, 10,000 edges |');
  });

  it('drew another map inside the box than outside it', () => {
    for (const { first, inside } of results.sizes) {
      expect(first.places).toBeGreaterThan(0);
      expect(inside).not.toEqual(first);
    }
  });

  it('voids every number when a control is dead', () => {
    const page = tableOf({ ...results, controls: { ...results.controls, grows: false, live: false } });
    expect(page).toContain('**CONTROL FAILED. Every number below is void.**');
    expect(page).not.toContain('Controls: a block');
  });
});
