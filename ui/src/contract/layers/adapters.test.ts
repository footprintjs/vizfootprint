/**
 * THE FIVE ADAPTERS ANSWER WHAT THE FRAME'S OWN TABLES ANSWERED.
 *
 * Before the port, `renderers.tsx` held one table per question, keyed by kind.
 * Each row below is that table's answer, copied from 4.10.0, and each adapter
 * must give it back through `facts`:
 *
 * | question (4.10.0 owner)                                    | line          | point         | bar             | histogram     | boxplot      |
 * |------------------------------------------------------------|---------------|---------------|-----------------|---------------|--------------|
 * | x / y channel (`AXIS_CHANNELS`)                            | x / y         | x / y         | category / y    | x / y         | x / y        |
 * | x a band whatever its column (`BAND_MARKS`, `RUN_MARKS`)   | column        | column        | band            | run           | band         |
 * | y a count (`COUNT_KINDS`)                                  | no            | no            | yes             | yes           | no           |
 * | brush · tap · highlight (`MARK_CAPABILITIES`)              | yes·yes·spec  | yes·no·yes    | no·yes·spec     | yes·no·spec   | no·yes·no    |
 * | emission kinds (`MARK_CAPABILITIES`)                       | interval match point | interval | point match  | interval      | point        |
 * | own y on a two-scale frame (`SIDED_KINDS`, `mayTakeFirstScale`) | either   | either        | first           | none          | none         |
 * | y never logarithmic (`LENGTH_KINDS`)                       | no            | no            | yes             | yes           | yes          |
 * | refused on a band it does not draw (the point arm)         | no            | yes           | no              | no            | no           |
 * | orders its own slots (the box-plot arm)                    | no            | no            | no              | no            | yes          |
 * | default legend in its own box (`colouredLineRefusal`)      | yes           | no            | no              | no            | no           |
 * | margin (`FRAME_PADS`)                                      | its kind's    | its kind's    | its kind's      | its kind's    | its kind's   |
 * | reads its dates as text (`kind === 'line'`, dateOrder)     | yes           | no            | no              | no            | no           |
 * | y never checked against its column (`kind === 'bar'`, yTarget) | no        | no            | yes (count)     | yes (count)   | no           |
 *
 * And the three laws the definition door owns (`drawsIntervalBrush`,
 * `drawsZeroGuide`, `mayTakeFirstScale`) are read from the door for every
 * scale and channel, so the adapter cannot drift from it.
 */
import { describe, expect, it } from 'vitest';
import { drawsIntervalBrush, drawsZeroGuide, mayTakeFirstScale } from 'vizfootprint/def';
import { FRAME_PADS, type FrameChartKind } from '../../charts/VizFrame.js';
import { defaultLayerAdapters } from './defaults.js';
import type { LayeredLayerSpec } from './spec.js';
import type { ColumnScale, LayerFacts } from './types.js';

const factsOf = (kind: FrameChartKind, spec: Partial<LayeredLayerSpec> = {}): LayerFacts => {
  const adapter = defaultLayerAdapters.find((one) => one.kind === kind)!;
  const checked = adapter.check({ kind, ...spec });
  if (!('spec' in checked)) throw new Error(checked.refused);
  return adapter.facts(checked.spec, [], {});
};

const TABLE = [
  { kind: 'line', dateText: true, channels: { x: 'x', y: 'y' }, x: 'column', countY: false, brush: true, point: true, kinds: ['interval', 'match', 'point'], ySide: 'either', lengthY: false, onBand: false, sharedBand: false },
  { kind: 'point', dateText: false, channels: { x: 'x', y: 'y' }, x: 'column', countY: false, brush: true, point: false, kinds: ['interval'], ySide: 'either', lengthY: false, onBand: true, sharedBand: false },
  { kind: 'bar', dateText: false, channels: { x: 'category', y: 'y' }, x: 'band', countY: true, brush: false, point: true, kinds: ['point', 'match'], ySide: 'first', lengthY: true, onBand: false, sharedBand: false },
  { kind: 'histogram', dateText: false, channels: { x: 'x', y: 'y' }, x: { run: 'its bins sit on a number' }, countY: true, brush: true, point: false, kinds: ['interval'], ySide: 'none', lengthY: true, onBand: false, sharedBand: false },
  { kind: 'boxplot', dateText: false, channels: { x: 'x', y: 'y' }, x: 'band', countY: false, brush: false, point: true, kinds: ['point'], ySide: 'none', lengthY: true, onBand: false, sharedBand: true },
] as const;

describe('each first-party adapter gives back the answer its kind had in the frame’s tables', () => {
  it('lists the five kinds in the order a refusal names them', () => {
    expect(defaultLayerAdapters.map((a) => a.kind)).toEqual(['line', 'bar', 'point', 'histogram', 'boxplot']);
  });

  it.each(TABLE)('$kind', (row) => {
    const facts = factsOf(row.kind);
    expect(facts.channels).toEqual(row.channels);
    expect(facts.x).toEqual(row.x);
    expect(facts.countY).toBe(row.countY);
    expect([facts.brush, facts.point]).toEqual([row.brush, row.point]);
    expect(facts.emissionKinds).toEqual(row.kinds);
    expect(facts.ySide).toBe(row.ySide);
    expect(facts.refusals.logY !== undefined).toBe(row.lengthY);
    expect(facts.refusals.onBand !== undefined).toBe(row.onBand);
    expect(facts.refusals.sharedBand !== undefined).toBe(row.sharedBand);
    expect(facts.pad).toBe(FRAME_PADS[row.kind]);
    expect(facts.dateText).toBe(row.dateText);
  });

  it.each(TABLE)('$kind reads the definition door’s laws for every scale and channel', ({ kind }) => {
    const facts = factsOf(kind);
    const scales: readonly ColumnScale[] = ['quantitative', 'temporal', 'categorical'];
    expect(facts.brushScales).toEqual(scales.filter((scale) => drawsIntervalBrush(kind, scale)));
    expect(facts.zeroGuideChannels).toEqual([facts.channels.x, facts.channels.y].filter((channel) => drawsZeroGuide(kind, channel)));
    if (facts.ySide !== 'either') expect(facts.ySide === 'first').toBe(mayTakeFirstScale(kind, facts.channels.y));
  });

  it('draws a highlight exactly where the spec names what it can draw it from', () => {
    expect(TABLE.map(({ kind }) => factsOf(kind).highlight)).toEqual([false, true, false, false, false]);
    expect(factsOf('bar', { highlightCountField: 'bright' }).highlight).toBe(true);
    expect(factsOf('bar', { highlightCountField: '' }).highlight).toBe(false);
    expect(factsOf('histogram', { highlightCountField: 'bright' }).highlight).toBe(true);
    expect(factsOf('line', { selectSeries: true }).highlight).toBe(true);
  });

  it('lays a line’s legend in its own box only with its default legend', () => {
    expect(factsOf('line').legendInBox).toBe(true);
    expect(factsOf('line', { legend: false }).legendInBox).toBe(false);
    expect(factsOf('line', { legend: ['a'] }).legendInBox).toBe(false);
    expect(factsOf('line', { legend: [] }).legendInBox).toBe(false);
    expect(TABLE.filter(({ kind }) => kind !== 'line').map(({ kind }) => factsOf(kind).legendInBox)).toEqual([false, false, false, false]);
  });

  it('accepts every spec as given: nothing in the bag is refused today', () => {
    for (const adapter of defaultLayerAdapters) {
      const spec = { kind: adapter.kind, countField: 'n' };
      expect(adapter.check(spec)).toEqual({ spec });
    }
  });

  it('says each kind’s own refusal in its own words', () => {
    expect(factsOf('point').refusals.onBand!('layer "p"', 'k', ', or give it a frame of its own')).toBe(
      'layer "p" is a point on a band — column "k" is a category — and a point chart draws no band in this version. Draw it as a line, or give it a frame of its own.',
    );
    expect(factsOf('boxplot').refusals.sharedBand!('layer "x"', 'layer "b"')).toBe(
      'layer "x" is a box plot on a shared band: a box plot orders its slots by its own rows in this version, so it cannot line up with layer "b". Give it a frame of its own.',
    );
    expect(factsOf('histogram').refusals.logY!('layer "h"')).toContain('its y is its count');
    expect(factsOf('bar').refusals.logY!('layer "b"')).toContain('layer "b" is a bar');
    expect(factsOf('boxplot').refusals.logY!('layer "x"')).toContain('layer "x" is a boxplot');
  });
});
