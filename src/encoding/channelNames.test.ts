/**
 * A CHANNEL OR A COLUMN MAY BE NAMED ANYTHING — through the encoding plane.
 *
 * A host may name a channel `constructor`, `toString` or `__proto__`, and a
 * column likewise. The plane keeps maps keyed by those names (the channel
 * vocabulary the ranking reads, the fits per channel, the accepted names per
 * channel, a frame's resolutions, a proposal's reasons). A plain object keyed
 * that way answers `Object.prototype`'s members for a name it does not hold —
 * `CHANNEL_NAMES['constructor']` was `Object`, and `.has` on it threw — and
 * drops a `__proto__` key into the prototype. These tests drive every such map
 * with those names and check each answer against an oracle that never touches
 * an object key.
 */
import { describe, expect, it } from 'vitest';
import type { ColumnFacet } from '../data/types.js';
import { CHANNEL_NAMES, acceptsOf, frameDomains, placeIn, policyRecommender, resolutionFor, validateBindings, whatFits } from './index.js';
import type { FitColumn } from './index.js';

const HOSTILE = ['constructor', 'toString', '__proto__', 'valueOf', 'hasOwnProperty'] as const;

describe('the channel vocabulary the ranking reads', () => {
  it('a channel named like an Object.prototype member is a channel no name rule speaks about, and ranking it does not throw', () => {
    for (const channel of HOSTILE) {
      expect(Object.hasOwn(CHANNEL_NAMES, channel)).toBe(false);
      expect(CHANNEL_NAMES[channel]).toBeUndefined();
      const facet: ColumnFacet = { field: 'constructor', type: 'string' };
      expect(placeIn(facet, channel).rule).toBeNull();
      expect(policyRecommender().rank(channel, [{ field: 'constructor', ok: true }], [facet])).toEqual([{ field: 'constructor', ok: true, reason: placeIn(facet, channel).reason }]);
    }
  });

  it('still names the channels it names', () => {
    expect(CHANNEL_NAMES['x']?.has('week')).toBe(true);
    expect(Object.keys(CHANNEL_NAMES)).toEqual(['x', 'y', 'size', 'color', 'region']);
  });
});

describe('the maps keyed by a channel', () => {
  const columns: FitColumn[] = [
    { name: 'constructor', type: 'number' },
    { name: '__proto__', type: 'string' },
    { name: 'plain', type: 'number' },
  ];

  it('whatFits and acceptsOf answer one own entry per channel, whatever its name', () => {
    const channels = [...HOSTILE, 'x'];
    // a chart kind with no declared requirements: every column fits every channel
    const fits = whatFits({ columns, chartKind: 'custom', channels, ports: { recommender: policyRecommender() } });
    expect(Object.keys(fits).sort()).toEqual([...channels].sort());
    for (const channel of channels) {
      expect(Object.hasOwn(fits, channel)).toBe(true);
      expect(Object.getOwnPropertyDescriptor(fits, channel)!.value.map((fit: { field: string }) => fit.field).sort()).toEqual(['__proto__', 'constructor', 'plain']);
    }
    const accepts = acceptsOf(fits);
    expect(Object.keys(accepts).sort()).toEqual([...channels].sort());
    expect(Object.getOwnPropertyDescriptor(accepts, '__proto__')!.value).toHaveLength(3);
  });

  it('a frame with no entry for a channel named constructor reads the default, and frameDomains answers own keys', () => {
    expect(resolutionFor('constructor', {})).toEqual(resolutionFor('anything', {}));
    expect(resolutionFor('__proto__', JSON.parse('{"__proto__":{"mode":"independent"}}') as never)).toMatchObject({ mode: 'independent' });
    const layer = { channels: { constructor: { type: 'number' as const, values: [1, 2] }, __proto__: { type: 'number' as const, values: [3] } } };
    Object.defineProperty(layer.channels, '__proto__', { value: { type: 'number', values: [3] }, enumerable: true });
    const domains = frameDomains([layer as never]);
    expect(Object.hasOwn(domains, 'constructor')).toBe(true);
    expect(Object.hasOwn(domains, '__proto__')).toBe(true);
  });
});

describe('a binding read by channel name', () => {
  it('an unbound channel named like an Object.prototype member is unbound, not a column named "function Object"', () => {
    const facets: ColumnFacet[] = [{ field: 'plain', type: 'number' }];
    for (const channel of HOSTILE) {
      const view = { viewId: 'v', chartKind: 'custom', channels: [channel] };
      expect(validateBindings({ view, bindings: {}, facets, changed: [channel] })).toEqual([]);
      expect(validateBindings({ view, bindings: JSON.parse(`{"${channel}":"nope"}`) as Record<string, string>, facets, changed: [channel] })).toMatchObject([{ rule: 'column', channel, field: 'nope' }]);
    }
  });
});
