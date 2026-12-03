/**
 * `reachesBySource` on its own: a graph and a fold handed in, the lists it gives back. The
 * session-level cases are in `reaches.session.test.ts`; this file pins what only a direct call
 * can reach — a pair the caller did not note arrives `direct`, and nothing is keyed by a view id.
 */
import { describe, expect, it } from 'vitest';
import { materializeLinks } from '../links/index.js';
import { noteHow, reachesBySource, type ReachHows } from './reaches.js';

const views = [
  { viewId: 'b', voice: ['point'] as const },
  { viewId: 'a', voice: ['point'] as const },
  { viewId: '__proto__', voice: ['point'] as const },
];
const graph = materializeLinks(views, [{ source: 'a', kind: 'point', target: 'b', response: 'mirror', onClear: 'leave' }], 'crossfilter');
const point = { kind: 'point' as const, field: 'region', value: 'North' };

describe('reachesBySource', () => {
  it('lists each source\'s charts in the order the consumers are given, `direct` where no `how` was noted', () => {
    const out = reachesBySource({ consumers: ['b', 'a', '__proto__'], graph, live: new Map([['a', point]]), cleared: new Map(), hows: new Map(), labelOf: () => undefined });
    expect(out.reaches.get('a')).toEqual([
      { view: 'b', response: 'mirror', how: 'direct' },
      { view: '__proto__', response: 'filter', how: 'direct' },
    ]);
    expect(out.released.size).toBe(0);
  });

  it('a noted `how` and a label ride the entry; a cleared source splits into held and released', () => {
    const hows: ReachHows = new Map();
    noteHow(hows, 'a', '__proto__', 'narrowed');
    noteHow(hows, 'a', 'b', 'travelled');
    const cleared = new Map([['a', { clause: point, clearedBy: 'c2', landedBy: 'c1' }]]);
    const out = reachesBySource({ consumers: ['b', 'a', '__proto__'], graph, live: new Map(), cleared, hows, labelOf: (v) => (v === 'b' ? 'Bars' : undefined) });
    expect(out.reaches.get('a')).toEqual([{ view: 'b', response: 'mirror', how: 'travelled', held: 'leave', label: 'Bars' }]);
    expect(out.released.get('a')).toEqual(['__proto__']);
  });
});
