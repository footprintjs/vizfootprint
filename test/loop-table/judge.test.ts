/**
 * The column "reaches the agent" names a linked chart only where the news SAYS the link reached
 * it: a selection's `reaches` with the response the chart now has, or a cleared selection's
 * `released` when the chart only lost a clause. The chart's id said anywhere else is not that.
 */
import { describe, expect, it } from 'vitest';
import { judgeReaches } from './judge.js';

const quiet = { status: 'ready', acts: [] } as const;
const ready = { status: 'ready', entries: [] } as const;
const delta = (parts: Record<string, unknown>): Record<string, unknown> => ({ ok: true, since: { served: 'delta' }, ...parts });
const judged = (parts: Record<string, unknown>, linked: { viewId: string; response: string }[]) => judgeReaches(delta(parts), quiet, quiet, ready, [], linked, 0).is;

describe('a linked chart is named by `reaches` or `released`, never by its id alone', () => {
  it('a selection that lists the chart with the response it now has names it', () => {
    expect(judged({ activeSelections: [{ viewId: 'sizes', reaches: [{ view: 'products', response: 'highlight', how: 'direct' }] }] }, [{ viewId: 'products', response: 'highlight' }])).toBe('yes');
    // a chart two sources reach answers `filter+highlight`: one of them is enough
    expect(judged({ activeSelections: [{ viewId: 'sizes', reaches: [{ view: 'products', response: 'filter', how: 'direct' }] }] }, [{ viewId: 'products', response: 'filter+highlight' }])).toBe('yes');
  });

  it('the id said elsewhere, or with another response, does not name it', () => {
    expect(judged({ links: { edges: [{ source: 'sizes', target: 'products' }] }, activeSelections: [{ viewId: 'sizes' }] }, [{ viewId: 'products', response: 'highlight' }])).toBe('no');
    expect(judged({ activeSelections: [{ viewId: 'sizes', reaches: [{ view: 'products', response: 'filter', how: 'direct' }] }] }, [{ viewId: 'products', response: 'highlight' }])).toBe('no');
    expect(judged({ clearedSelections: [{ viewId: 'sizes', released: ['products'] }] }, [{ viewId: 'products', response: 'highlight' }])).toBe('no');
  });

  it('a chart that only lost a clause is named by `released`, and not by a `reaches` entry', () => {
    expect(judged({ clearedSelections: [{ viewId: 'sizes', released: ['products'] }] }, [{ viewId: 'products', response: 'cleared' }])).toBe('yes');
    expect(judged({ activeSelections: [{ viewId: 'sizes', reaches: [{ view: 'products', response: 'filter', how: 'direct' }] }] }, [{ viewId: 'products', response: 'cleared' }])).toBe('no');
  });
});
