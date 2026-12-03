/**
 * The column "reaches the agent" names a linked chart only where the row of the selection that
 * changed it SAYS the link reached it: that source's `reaches` with the response its clause now
 * has there, or that cleared source's `released` when the chart only lost its clause. The chart's
 * id said anywhere else, or on another selection's row, is not that.
 */
import { describe, expect, it } from 'vitest';
import { judgeReaches, type Reach } from './judge.js';

const quiet = { status: 'ready', acts: [] } as const;
const ready = { status: 'ready', entries: [] } as const;
const delta = (parts: Record<string, unknown>): Record<string, unknown> => ({ ok: true, since: { served: 'delta' }, ...parts });
const judged = (parts: Record<string, unknown>, linked: Reach[]) => judgeReaches(delta(parts), quiet, quiet, ready, [], linked, 0);
const products = (from: string, response: string, overall = response): Reach => ({ viewId: 'products', response: overall, sources: [{ from, response }] });

describe('a linked chart is named on the row of the selection that changed it, never by its id alone', () => {
  it('the changed source\'s row lists the chart with the response its clause now has', () => {
    expect(judged({ activeSelections: [{ viewId: 'sizes', reaches: [{ view: 'products', response: 'highlight', how: 'direct' }] }] }, [products('sizes', 'highlight')]).is).toBe('yes');
    // a chart two sources reach answers `filter+highlight`; the one that changed is judged on its own row
    expect(judged({ activeSelections: [{ viewId: 'sizes', reaches: [{ view: 'products', response: 'filter', how: 'direct' }] }] }, [products('sizes', 'filter', 'filter+highlight')]).is).toBe('yes');
  });

  it('the id said elsewhere, or with another response, does not name it', () => {
    expect(judged({ links: { edges: [{ source: 'sizes', target: 'products' }] }, activeSelections: [{ viewId: 'sizes' }] }, [products('sizes', 'highlight')]).is).toBe('no');
    expect(judged({ activeSelections: [{ viewId: 'sizes', reaches: [{ view: 'products', response: 'filter', how: 'direct' }] }] }, [products('sizes', 'highlight')]).is).toBe('no');
    expect(judged({ clearedSelections: [{ viewId: 'sizes', released: ['products'] }] }, [products('sizes', 'highlight')]).is).toBe('no');
  });

  it('a chart that only lost a source\'s clause is named by that source\'s `released`, and not by a `reaches` entry', () => {
    expect(judged({ clearedSelections: [{ viewId: 'sizes', released: ['products'] }] }, [products('sizes', 'cleared')]).is).toBe('yes');
    expect(judged({ activeSelections: [{ viewId: 'sizes', reaches: [{ view: 'products', response: 'filter', how: 'direct' }] }] }, [products('sizes', 'cleared')]).is).toBe('no');
  });

  it('another selection\'s row naming the chart does not count: the review\'s case, where only the unchanged `regions` row names it', () => {
    const verdict = judged({
      activeSelections: [
        { viewId: 'regions', reaches: [{ view: 'products', response: 'filter', how: 'direct' }] },
        { viewId: 'sizes' },
      ],
    }, [products('sizes', 'filter')]);
    expect(verdict.is).toBe('no');
    expect(verdict.evidence).toContain('linked charts not named: products (sizes: filter)');
  });

  it('every changed source must name the chart; a source with no row at all names nothing', () => {
    const both: Reach = { viewId: 'products', response: 'filter', sources: [{ from: 'regions', response: 'filter' }, { from: 'sizes', response: 'cleared' }] };
    const named = { activeSelections: [{ viewId: 'regions', reaches: [{ view: 'products', response: 'filter', how: 'direct' }] }] };
    expect(judged(named, [both]).is).toBe('no');
    expect(judged(named, [both]).evidence).toContain('products (sizes: cleared, no row)');
    expect(judged({ ...named, clearedSelections: [{ viewId: 'sizes', released: ['products'] }] }, [both]).is).toBe('yes');
  });

  it('the newest row for a source is the one judged', () => {
    const older = { activeSelections: [{ viewId: 'sizes', reaches: [{ view: 'products', response: 'filter', how: 'direct' }] }] };
    const newer = { activeSelections: [{ viewId: 'sizes' }] };
    expect(judgeReaches(delta({ a: older, b: newer }), quiet, quiet, ready, [], [products('sizes', 'filter')], 0).is).toBe('no');
    expect(judgeReaches(delta({ a: newer, b: older }), quiet, quiet, ready, [], [products('sizes', 'filter')], 0).is).toBe('yes');
  });

  it('a source whose row is gone (a seek or an undo took the selection away) is named by the row the agent held, only when its list moved', () => {
    const held = { activeSelections: [{ viewId: 'sizes', reaches: [{ view: 'products', response: 'filter', how: 'direct' }] }] };
    const gone = products('sizes', 'cleared');
    const moved = judgeReaches(delta({ activeSelections: [] }), quiet, quiet, ready, [], [gone], 0, held);
    expect(moved.is).toBe('yes');
    expect(moved.evidence).toContain('(sizes: the row is gone, and the row held before lists them)');
    // the list did not move: the agent has no news that the row went, so the held row says nothing
    expect(judgeReaches(delta({ filters: [] }), quiet, quiet, ready, [], [gone], 0, held).is).toBe('no');
    // the held row did not list the chart (the review's mutant: only the oldest selection keeps `reaches`)
    const bare = judgeReaches(delta({ activeSelections: [] }), quiet, quiet, ready, [], [gone], 0, { activeSelections: [{ viewId: 'sizes' }] });
    expect(bare.is).toBe('no');
    expect(bare.evidence).toContain('sizes: cleared, its row gone and the held row does not list it');
    // a held row answers only for a chart the selection no longer reaches, never for one it now reaches
    expect(judgeReaches(delta({ activeSelections: [] }), quiet, quiet, ready, [], [products('sizes', 'filter')], 0, held).is).toBe('no');
  });
});
