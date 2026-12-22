/** What the two channels of the edge layer ask of the chart. */
import { describe, expect, it, vi } from 'vitest';
import type { RenderLayer } from '../types.js';
import { captioned, edgeLayerProps } from './networkKinds.js';

const layer = (encodings: Record<string, string>, more: Partial<RenderLayer> = {}): RenderLayer => ({ layerId: 'steps', table: 'steps', rows: [], encodings, ...more });
const edge = (row: Record<string, unknown>) => ({ source: 'a', target: 'b', sx: 0, sy: 0, tx: 1, ty: 1, row });
const shared = (domain: readonly string[]) => ({ kind: { mode: 'shared', basis: 'table', guide: 'merged', scale: 'categorical', domain } }) as const;

describe('a layer of edges', () => {
  it('that binds neither channel asks for nothing, whatever the options say', () => {
    expect(edgeLayerProps(layer({ key: 'step' }), { kinds: { hand: { light: true } }, edgeLabels: 'all' }, shared(['hand']), undefined)).toEqual({});
  });

  it('captions the edge in hand, or all of them where the host asks', () => {
    const props = (edgeLabels?: 'all' | 'focus') => edgeLayerProps(layer({ label: 'step' }), { ...(edgeLabels && { edgeLabels }) }, undefined, undefined);
    expect([props(), props('focus'), props('all')]).toEqual([{ edgeLabelsOnFocus: true }, { edgeLabelsOnFocus: true }, { showEdgeLabels: true }]);
  });

  it('hands its kinds the column, its title, the looks, the voice, and the order of the whole table', () => {
    const emit = vi.fn(), voice = { emit, hover() {}, navigate() {}, reencodeRequest() {} };
    const bound = layer({ kind: 'how' }, { fieldLabels: [{ field: 'how', label: 'Way of making' }] });
    const kinds = edgeLayerProps(bound, { kinds: { oven: { line: 'dotted' } } }, shared(['mill', 'hand', 'oven']), voice).edgeKinds!;
    expect([kinds.field, kinds.emit]).toEqual(['how', emit]);
    const read = kinds.read(['hand', 'oven'].map((how) => edge({ how })), 1);
    // the mill comes first in the table, so the hand is dashed though no edge of the mill is here
    expect(read.kindOf(0)).toMatchObject({ line: 'dashed' });
    expect(read.kindOf(1)).toMatchObject({ line: 'dotted' });
    expect(read.describe({ kind: 'network' } as never, []).channels).toMatchObject({ kind: { label: 'Way of making', domain: ['oven', 'mill', 'hand'] } });

    const alone = (frame?: Parameters<typeof edgeLayerProps>[2]) => edgeLayerProps(layer({ kind: 'how' }), {}, frame, undefined).edgeKinds!;
    for (const frame of [undefined, {}, { kind: { mode: 'independent' } }, { kind: { ...shared([]).kind, scale: 'quantitative', domain: [0, 1] } }]) {
      const own = alone(frame as never);
      expect(own.emit).toBeUndefined();
      expect(own.read([edge({ how: 'hand' })], 1).kindOf(0)).toMatchObject({ line: 'solid', label: 'hand' });
    }
  });

  it('writes a cell as a caption the way a box writes a name, and leaves a blank one out', () => {
    const cells = ['knead', 2019, new Date(Date.UTC(2026, 2, 1)), null, undefined, ' ', '\u200b', false];
    expect(captioned(cells.map((what) => edge({ what })), 'what').map(({ label }) => label)).toEqual(['knead', '2019', '2026-03-01', undefined, undefined, undefined, undefined, 'false']);
    const edges = [edge({ what: 'knead' })];
    expect(captioned(edges, undefined)).toBe(edges);
  });
});
