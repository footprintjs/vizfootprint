import { describe, expect, it } from 'vitest';
import type { DashboardDef } from '../def/types.js';
import { Dashboard } from './dashboard.js';
import { startOf } from './start.js';

const DEF: DashboardDef = {
  data: { sales: { rows: [{ day: 'Mon', cups: 2 }] } },
  actors: { bars: { actor: 'user', label: 'Bars' }, dots: { actor: 'user', label: 'Dots' }, pie: { actor: 'user', label: 'Pie' } },
  encodings: [
    { viewId: 'bars', chartKind: 'bar', channels: ['x', 'y'], initial: { x: 'day', y: 'cups' } },
    { viewId: 'dots', chartKind: 'point', channels: ['x'], layers: [{ layerId: 'each', table: 'sales', chartKind: 'bar', channels: ['x'], initial: { x: 'cups' } }, { layerId: 'mean', table: 'sales', chartKind: 'bar', channels: ['x'] }] },
  ],
  links: [{ source: 'bars', kind: 'point', target: 'dots', response: 'highlight' }],
  prose: [{ viewId: 'bars', slots: { title: { text: 'Cups by day', author: { kind: 'human', by: 'Kim' } } } }],
};

describe('what the definition shows before the first step', () => {
  it('is the declared axes of every chart and layer, the declared links and the declared words', () => {
    expect(Object.fromEntries(startOf(new Dashboard(DEF)))).toEqual({
      'encoding:bars:x': { kind: 'encoding', viewId: 'bars', channel: 'x', field: 'day' },
      'encoding:bars:y': { kind: 'encoding', viewId: 'bars', channel: 'y', field: 'cups' },
      'encoding:dots~each:x': { kind: 'encoding', viewId: 'dots~each', channel: 'x', field: 'cups' },
      'link:bars:point→dots': { kind: 'link', edgeId: 'bars:point→dots', link: DEF.links![0] },
      'prose:bars:title': { kind: 'prose', viewId: 'bars', slot: 'title', record: DEF.prose![0]!.slots.title },
    });
  });

  it('is nothing where nothing is declared', () => {
    expect(startOf(new Dashboard({ data: DEF.data, actors: DEF.actors })).size).toBe(0);
  });

  it('is a copy: whoever changes it does not change the definition', () => {
    const start = startOf(new Dashboard(DEF));
    const [link, words] = [start.get('link:bars:point→dots'), start.get('prose:bars:title')] as unknown as readonly [{ readonly link: unknown }, { readonly record: { readonly author: unknown } }];
    expect(link.link).not.toBe(DEF.links![0]);
    expect(words.record.author).not.toBe(DEF.prose![0]!.slots.title!.author);
  });
});
