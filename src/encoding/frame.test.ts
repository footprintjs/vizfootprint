/**
 * THE FRAME'S FOLD — `frameDomains`: one domain per shared channel, over the
 * layers' own values. The union per scale kind, the zero policy and its one
 * owner, the basis echoed rather than decided, categories in declaration
 * order, and the shapes a frame refuses to invent a domain for (an empty
 * layer, an unreadable type, all-absent cells). The 4+ lint is a sentence, not
 * a refusal.
 */
import { describe, it, expect } from 'vitest';
import { frameDomains, frameLint, frameScaleOf, resolutionFor, zeroAnchorsChannel, zeroPolicyFor, mayTakeFirstScale, firstScaleTakenRefusal, FRAME_LAYER_LINT, ZERO_ANCHORED_KINDS, drawsZeroGuide, zeroOnAxis, zeroGuideKindRefusal, noZeroOnALogAxis, intervalAddresses, unaddressableIntervalRefusal, valueAddresses, unaddressableClause, unaddressableValueRefusal, type FrameLayer } from './frame.js';
import type { ChannelResolution } from '../def/types.js';

/** One layer, spelled the short way: `layer('a', 'line', { y: ['number', [1, 2]] })`. */
const layer = (layerId: string, chartKind: string, channels: Record<string, [FrameLayer['channels'][string]['type'], unknown[]]>): FrameLayer => ({
  layerId,
  chartKind,
  channels: Object.fromEntries(Object.entries(channels).map(([channel, [type, values]]) => [channel, { type, values }])),
});

describe('frameDomains — the union, per scale kind', () => {
  it('QUANTITATIVE: [min, max] across every layer that binds the channel', () => {
    const frame = frameDomains([layer('a', 'line', { y: ['number', [3, 9]] }), layer('b', 'point', { y: ['number', [-4, 5]] })]);
    expect(frame['y']).toEqual({ mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [-4, 9] });
  });

  it('TEMPORAL: [earliest, latest] over the dates in the cells, answered in the cells’ own spelling', () => {
    const frame = frameDomains([layer('a', 'line', { x: ['date', ['2026-03-01', '2026-01-04']] }), layer('b', 'bar', { x: ['date', ['2025-12-31', '2026-02-02']] })]);
    expect(frame['x']).toEqual({ mode: 'shared', basis: 'table', guide: 'merged', scale: 'temporal', domain: ['2025-12-31', '2026-03-01'] });
  });

  it('TEMPORAL: a Date OBJECT counts, as its own ISO spelling — a dropped Date would leave a domain that excludes drawn rows', () => {
    const dates = frameDomains([layer('a', 'line', { x: ['date', [new Date('2026-03-01T00:00:00Z'), new Date('2026-01-04T00:00:00Z')]] })]);
    expect(dates['x']).toMatchObject({ scale: 'temporal', domain: ['2026-01-04T00:00:00.000Z', '2026-03-01T00:00:00.000Z'] });
    // mixed with strings, the Date still bounds the domain — it was the earliest row the frame is drawing
    const mixed = frameDomains([layer('a', 'line', { x: ['date', [new Date('2020-01-01T00:00:00Z'), '2026-03-01']] })]);
    expect(mixed['x']).toMatchObject({ domain: ['2020-01-01T00:00:00.000Z', '2026-03-01'] });
    // an INVALID Date is an absence like any other, never an epoch-zero floor
    expect(frameDomains([layer('a', 'line', { x: ['date', [new Date('nope'), '2026-03-01']] })])['x']).toMatchObject({ domain: ['2026-03-01', '2026-03-01'] });
  });

  it('a date span is folded by INSTANT, not by text: a column that mixes spellings keeps every row inside its own axis', () => {
    const fold = (cells: unknown[]): unknown => frameDomains([layer('a', 'line', { x: ['date', cells] })])['x'];
    // as text the last of these is '2026-04-02T01:00Z'; as instants it is the 23:00 at UTC−5, which is 04:00Z the next day
    expect(fold(['2026-04-01T23:00:00-05:00', '2026-04-02T01:00:00Z', '2026-04-01T20:00:00Z'])).toMatchObject({ scale: 'temporal', domain: ['2026-04-01T20:00:00Z', '2026-04-01T23:00:00-05:00'] });
    // …and the earliest: 01:00 at UTC+5 is 20:00Z the day before, though its text sorts last
    expect(fold(['2026-04-01T00:00:00Z', '2026-04-01T01:00:00+05:00'])).toMatchObject({ domain: ['2026-04-01T01:00:00+05:00', '2026-04-01T00:00:00Z'] });
    // the answer is the cell AS WRITTEN, so where text order was already chronological the pair is what it always was
    expect(fold(['2026-03-01', '2026-01-04', '2025-12-31'])).toMatchObject({ domain: ['2025-12-31', '2026-03-01'] });
    // equal instants in two spellings: the first one read is kept, at both ends
    expect(fold(['2026-04-01T00:00:00Z', '2026-04-01'])).toMatchObject({ domain: ['2026-04-01T00:00:00Z', '2026-04-01T00:00:00Z'] });
  });

  it('agrees with the chart and the range at the edges where a lenient reader would guess', () => {
    const fold = (cells: unknown[]): unknown => frameDomains([layer('a', 'line', { x: ['date', cells] })])['x'];
    // a day that does not exist names no moment (a lenient reader rolled 30 February to 2 March, past the latest real day)
    expect(fold(['2026-02-28', '2026-02-30', '2026-03-01'])).toMatchObject({ domain: ['2026-02-28', '2026-03-01'] });
    // a month 13 is no date at all
    expect(fold(['2026-01-01', '2026-13-01'])).toMatchObject({ domain: ['2026-01-01', '2026-01-01'] });
    // years before 0001 are outside every documented spelling: no range reads them, so no axis is folded from them
    expect(fold(['-000001-01-01', '-000003-01-01', '-000002-01-01'])).toBeUndefined();
    // text a lenient reader takes for a date, in the machine's zone, names none
    expect(fold(['Jan 5 2020', '2020-01-03', '2026/01/04'])).toMatchObject({ domain: ['2020-01-03', '2020-01-03'] });
  });

  it('a string no date can be read from is an absence: it has no instant, and a chart cannot place it either', () => {
    const fold = (cells: unknown[]): unknown => frameDomains([layer('a', 'line', { x: ['date', cells] })])['x'];
    expect(fold(['soon', '2026-03-01', '', '2026-01-04'])).toMatchObject({ domain: ['2026-01-04', '2026-03-01'] });
    // it used to be compared as text, and could become an end of the axis that no chart could read
    expect(fold(['soon', 'later'])).toBeUndefined();
    expect(fold([null, 7, {}])).toBeUndefined();
  });

  it('CATEGORICAL: the union in first-seen order, walking the layers in DECLARATION order (the order they are painted in)', () => {
    const frame = frameDomains([
      layer('under', 'bar', { color: ['string', ['viral', 'viral', 'bacterial']] }),
      layer('over', 'line', { color: ['string', ['bacterial', 'fungal']] }),
    ]);
    expect(frame['color']).toEqual({ mode: 'shared', basis: 'table', guide: 'merged', scale: 'categorical', domain: ['viral', 'bacterial', 'fungal'] });
    // …and the SAME two layers declared the other way round legend in the other order — declaration order is the order
    const flipped = frameDomains([
      layer('over', 'line', { color: ['string', ['bacterial', 'fungal']] }),
      layer('under', 'bar', { color: ['string', ['viral', 'viral', 'bacterial']] }),
    ]);
    expect(flipped['color']).toMatchObject({ domain: ['bacterial', 'fungal', 'viral'] });
  });

  it('a boolean column folds as two categories, and an absent cell is not the category "null"', () => {
    const frame = frameDomains([layer('a', 'point', { shape: ['boolean', [true, null, false, undefined, true]] })]);
    expect(frame['shape']).toMatchObject({ scale: 'categorical', domain: ['true', 'false'] });
  });

  it('a channel only ONE layer binds is still the frame’s — a stack of one is a frame', () => {
    const frame = frameDomains([layer('a', 'line', { y: ['number', [1, 4]] }), layer('b', 'point', { size: ['number', [7, 7]] })]);
    expect(frame['y']).toMatchObject({ domain: [1, 4] });
    expect(frame['size']).toMatchObject({ domain: [7, 7] });
  });

  it('an absent cell contributes nothing — a null, an undefined and a non-finite number are silences, never zeros', () => {
    const frame = frameDomains([layer('a', 'bar', { y: ['number', [5, null, undefined, NaN, Infinity, 8]] })]);
    // zero rides in because a bar is zero-anchored; the absences did NOT drag the floor to 0 by being read as numbers
    expect(frame['y']).toMatchObject({ domain: [0, 8] });
    const line = frameDomains([layer('a', 'line', { y: ['number', [5, null, 8]] })]);
    expect(line['y']).toMatchObject({ domain: [5, 8] });
  });
});

describe('frameDomains — what it refuses to invent', () => {
  it('a layer that binds nothing carries no channels into the frame', () => {
    expect(frameDomains([layer('empty', 'line', {})])).toEqual({});
    // …and beside a layer that binds something, it simply adds nothing
    expect(frameDomains([layer('empty', 'line', {}), layer('a', 'line', { y: ['number', [2, 3]] })])).toEqual({
      y: { mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [2, 3] },
    });
  });

  it('no layers at all is an empty frame, not an invented one', () => {
    expect(frameDomains([])).toEqual({});
    expect(frameDomains([], { y: { mode: 'shared' } })).toEqual({});
  });

  it('a channel whose column type nothing folds from carries NO entry — no domain is more honest than [0, 1]', () => {
    expect(frameDomains([layer('a', 'line', { y: ['unknown', [1, 2, 3]] })])).toEqual({});
  });

  it('a channel every cell of which was absent carries NO entry, zero policy or not', () => {
    expect(frameDomains([layer('a', 'bar', { y: ['number', [null, undefined] as unknown[]] })])).toEqual({});
    expect(frameDomains([layer('a', 'line', { x: ['date', [null, ''] as unknown[]] })])).toEqual({});
    expect(frameDomains([layer('a', 'line', { color: ['string', [null, undefined] as unknown[]] })])).toEqual({});
  });

  it('the SCALE KIND is the first binding layer’s, and a later layer that does not read as it contributes nothing rather than bending the scale', () => {
    // a provider whose real types differ from the declared ones is what gets past the def door; the fold does not follow it
    const frame = frameDomains([layer('a', 'line', { x: ['number', [1, 5]] }), layer('b', 'line', { x: ['date', ['2026-01-01']] })]);
    expect(frame['x']).toMatchObject({ scale: 'quantitative', domain: [1, 5] });
  });

  it('a CATEGORICAL fold NAMES every cell it is given, so the two spellings of one disagreement answer differently — stated at `frameDomains`, not left to be discovered', () => {
    // string first: one category list over both layers, the number named as the category "7"
    const strFirst = frameDomains([layer('a', 'line', { c: ['string', ['x']] }), layer('b', 'line', { c: ['number', [7]] })]);
    expect(strFirst['c']).toMatchObject({ scale: 'categorical', domain: ['x', '7'] });
    // number first: a quantitative domain, and the string layer contributes nothing
    const numFirst = frameDomains([layer('a', 'line', { c: ['number', [7]] }), layer('b', 'line', { c: ['string', ['x']] })]);
    expect(numFirst['c']).toMatchObject({ scale: 'quantitative', domain: [7, 7] });
  });
});

describe('frameDomains — the resolution is obeyed, never re-decided', () => {
  it('an INDEPENDENT channel carries no domain: each layer keeps its own scale and draws its own guide', () => {
    const frame = frameDomains([layer('a', 'line', { y: ['number', [1, 2]] }), layer('b', 'point', { y: ['number', [90, 99]] })], { y: { mode: 'independent' } });
    expect(frame['y']).toEqual({ mode: 'independent', guide: 'per-layer' });
  });

  it('a channel the frame does not name is shared / union / table / merged — Wickham’s default, spelled once in `resolutionFor`', () => {
    expect(resolutionFor('y')).toEqual({ mode: 'shared', domain: 'union', basis: 'table', guide: 'merged' });
    expect(resolutionFor('y', { x: { mode: 'independent' } })).toEqual({ mode: 'shared', domain: 'union', basis: 'table', guide: 'merged' });
    // …and a DECLARED one comes back filled in, so no reader defaults anything a second time
    expect(resolutionFor('y', { y: { mode: 'shared', basis: 'rows' } })).toEqual({ mode: 'shared', domain: 'union', basis: 'rows', guide: 'merged' });
    expect(resolutionFor('y', { y: { mode: 'shared', guide: 'per-layer', zero: false } })).toEqual({ mode: 'shared', domain: 'union', basis: 'table', guide: 'per-layer', zero: false });
    // `zero` alone stays absent where it was not declared: only the MARKS can decide it (`zeroPolicyFor`)
    expect(resolutionFor('color', { color: { mode: 'independent' } })).toEqual({ mode: 'independent', guide: 'per-layer' });
  });

  it('BASIS is echoed, never decided here: the same values under `table` and under `rows` fold to the same numbers and say which read they came from', () => {
    const layers = [layer('a', 'line', { y: ['number', [1, 4]] })];
    const table = frameDomains(layers, { y: { mode: 'shared', basis: 'table' } });
    const rows = frameDomains(layers, { y: { mode: 'shared', basis: 'rows' } });
    expect(table['y']).toEqual({ mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [1, 4] });
    expect(rows['y']).toEqual({ mode: 'shared', basis: 'rows', guide: 'merged', scale: 'quantitative', domain: [1, 4] });
    // WHICH rows those were is the caller's act — the adapter reads a narrower window for `rows`, and the fold cannot tell
    const narrower = frameDomains([layer('a', 'line', { y: ['number', [2, 3]] })], { y: { mode: 'shared', basis: 'rows' } });
    expect(narrower['y']).toMatchObject({ basis: 'rows', domain: [2, 3] });
  });

  it('a per-layer guide folds ONE domain and still lets each layer draw its own axis', () => {
    const frame = frameDomains([layer('a', 'line', { y: ['number', [1, 4]] }), layer('b', 'point', { y: ['number', [0, 9]] })], { y: { mode: 'shared', guide: 'per-layer' } });
    expect(frame['y']).toEqual({ mode: 'shared', basis: 'table', guide: 'per-layer', scale: 'quantitative', domain: [0, 9] });
  });
});

describe('WHICH MARKS MAY TAKE A SCALE OF THEIR OWN has one owner too (law 9’s bar half)', () => {
  it('a BAR may take the first scale — the frame’s y, its LEFT edge — and nothing else may take one at all', () => {
    expect(mayTakeFirstScale('bar', 'y')).toBe(true);
    // left and right are Y edges: a bar's own scale on any other magnitude channel is no edge of anything
    expect(mayTakeFirstScale('bar', 'x')).toBe(false);
    expect(mayTakeFirstScale('bar', 'size')).toBe(false);
    // the promotion is the bar's alone — the other two zero-anchored marks summarise a distribution on an axis of their own
    expect(mayTakeFirstScale('histogram', 'y')).toBe(false);
    expect(mayTakeFirstScale('boxplot', 'y')).toBe(false);
    // and a position mark never asks this question: it takes EITHER edge (`SIDED_KINDS`, the renderer's)
    expect(mayTakeFirstScale('line', 'y')).toBe(false);
    expect(mayTakeFirstScale('point', 'y')).toBe(false);
    // every kind it answers for is one of the zero-anchored marks — the two lists cannot drift
    expect(ZERO_ANCHORED_KINDS).toContain('bar');
  });

  it('the SECOND scale’s refusal is one sentence, said by the def door and by the frame alike', () => {
    expect(firstScaleTakenRefusal('layer "counts"', 'bar', 'layer "rate"')).toBe(
      'layer "counts" is a bar with a y of its own, but layer "rate" already takes the first scale — a bar reads its extent from the LEFT baseline, so declare it first, or give the line the independent y',
    );
  });
});

describe('the zero policy has ONE owner', () => {
  it('the marks whose extent IS the quantity are the zero-anchored ones', () => {
    expect(ZERO_ANCHORED_KINDS).toEqual(['bar', 'histogram', 'boxplot']);
  });

  it('undeclared, the MARKS decide: a bar-like layer anchors the whole channel at zero; a line/point stack takes the data’s own union', () => {
    expect(zeroPolicyFor(['line', 'point'])).toBe(false);
    expect(zeroPolicyFor(['line', 'bar'])).toBe(true);
    expect(zeroPolicyFor(['histogram'])).toBe(true);
    expect(zeroPolicyFor(['boxplot'])).toBe(true);
    expect(zeroPolicyFor([undefined])).toBe(false);
    // one stack, one baseline: a bar under a line pulls the line's floor to zero too
    const frame = frameDomains([layer('bars', 'bar', { y: ['number', [40, 90]] }), layer('trend', 'line', { y: ['number', [55, 70]] })]);
    expect(frame['y']).toMatchObject({ domain: [0, 90] });
  });

  it('a mark’s extent is read on its MAGNITUDE channel only — a bar drags no zero onto its own colour ramp', () => {
    expect(zeroAnchorsChannel('bar', 'y')).toBe(true);
    expect(zeroAnchorsChannel('bar', 'x')).toBe(true); // a horizontal bar's extent is its x — the COLUMN decides which, never a declaration
    expect(zeroAnchorsChannel('boxplot', 'size')).toBe(true);
    expect(zeroAnchorsChannel('bar', 'color')).toBe(false);
    expect(zeroAnchorsChannel('line', 'y')).toBe(false);
    expect(zeroAnchorsChannel(undefined, 'y')).toBe(false);
    // every kind the predicate answers for is one of the zero-anchored marks — the two lists cannot drift
    for (const kind of ['bar', 'boxplot']) expect(ZERO_ANCHORED_KINDS).toContain(kind);
    // a numeric colour ramp on a bar stack takes the data's own union, not a floor at zero
    expect(frameDomains([layer('bars', 'bar', { y: ['number', [40, 90]], color: ['number', [40, 90]] })])).toMatchObject({
      y: { domain: [0, 90] },
      color: { domain: [40, 90] },
    });
  });

  it('a HISTOGRAM anchors NO bound channel: the axis its bins sit on is a POSITION, and its count axis is counted, never bound', () => {
    // ages 30..80 on one histogram layer: the frame says [30, 80], not [0, 80] with a third of the plot empty
    expect(frameDomains([layer('ages', 'histogram', { x: ['number', [30, 80]] })])['x']).toMatchObject({ domain: [30, 80] });
    expect(zeroAnchorsChannel('histogram', 'x')).toBe(false);
    // …and a BAR beside it still anchors the channel they share, because a bar's extent IS on it
    expect(frameDomains([layer('ages', 'histogram', { x: ['number', [30, 80]] }), layer('bars', 'bar', { x: ['number', [50, 60]] })])['x']).toMatchObject({ domain: [0, 80] });
    // a declared zero is still the answer for a histogram — the marks decide only what nobody declared
    expect(frameDomains([layer('ages', 'histogram', { x: ['number', [30, 80]] })], { x: { mode: 'shared', zero: true } })['x']).toMatchObject({ domain: [0, 80] });
  });

  it('a declared policy IS the answer — for both words', () => {
    expect(zeroPolicyFor(['bar'], false)).toBe(false);
    expect(zeroPolicyFor(['line'], true)).toBe(true);
    // declared true on a line stack: the floor drops to zero
    expect(frameDomains([layer('a', 'line', { y: ['number', [40, 90]] })], { y: { mode: 'shared', zero: true } })['y']).toMatchObject({ domain: [0, 90] });
    // declared false on a line stack whose values straddle zero: the union already holds it, and nothing is widened
    expect(frameDomains([layer('a', 'line', { y: ['number', [-3, 8]] })], { y: { mode: 'shared', zero: false } })['y']).toMatchObject({ domain: [-3, 8] });
    // a zero policy never NARROWS: [40, 90] with zero reaches down, never up
    expect(frameDomains([layer('a', 'line', { y: ['number', [-90, -40]] })], { y: { mode: 'shared', zero: true } })['y']).toMatchObject({ domain: [-90, 0] });
  });

  it('the zero policy is quantitative only — a category order and a date range have no zero to reach for', () => {
    const frame = frameDomains([layer('a', 'bar', { x: ['date', ['2026-01-01']] , color: ['string', ['viral']] })]);
    expect(frame['x']).toMatchObject({ scale: 'temporal', domain: ['2026-01-01', '2026-01-01'] });
    expect(frame['color']).toMatchObject({ scale: 'categorical', domain: ['viral'] });
  });
});

describe('the layer-count lint is a sentence, never a refusal', () => {
  it('four layers on one frame draws; the fifth earns the lint, naming what to move', () => {
    const kinds = (n: number): FrameLayer[] => Array.from({ length: n }, (_, i) => layer(`l${i}`, 'line', { y: ['number', [i, i + 1]] }));
    expect(FRAME_LAYER_LINT).toBe(4);
    expect(frameLint(kinds(4))).toEqual([]);
    expect(frameLint(kinds(6))).toEqual(['6 layers on one frame — past 4 a reader cannot tell the marks apart; consider a frame of its own for "l4", "l5"']);
    // and the fold still ANSWERS for six: a lint says a picture is hard to read, never that it may not exist
    expect(frameDomains(kinds(6))['y']).toMatchObject({ domain: [0, 6] });
  });

  it('counts layers off their IDS alone — a caller with only the def has no values to fold and needs none', () => {
    expect(frameLint([{ layerId: 'a' }, { layerId: 'b' }])).toEqual([]);
    expect(frameLint(Array.from({ length: 5 }, (_, i) => ({ layerId: `l${i}` })))).toEqual([
      '5 layers on one frame — past 4 a reader cannot tell the marks apart; consider a frame of its own for "l4"',
    ]);
  });
});

describe('frameScaleOf — the type each scale kind folds from', () => {
  it('number → quantitative, date → temporal, string/boolean → categorical, unknown → nothing', () => {
    expect(frameScaleOf('number')).toBe('quantitative');
    expect(frameScaleOf('date')).toBe('temporal');
    expect(frameScaleOf('string')).toBe('categorical');
    expect(frameScaleOf('boolean')).toBe('categorical');
    expect(frameScaleOf('unknown')).toBeUndefined();
  });

  it('the declaration type is inert data — a resolution round-trips through JSON unchanged', () => {
    const declared: Readonly<Record<string, ChannelResolution>> = { y: { mode: 'shared', domain: 'union', basis: 'rows', guide: 'merged', zero: true }, color: { mode: 'independent', guide: 'per-layer' } };
    expect(JSON.parse(JSON.stringify(declared))).toEqual(declared);
  });
});

describe('the LOGARITHMIC axis — the fold honours the transform, excludes what it cannot place, and counts it', () => {
  const log = { y: { mode: 'shared', transform: 'log' } } as unknown as Readonly<Record<string, ChannelResolution>>;

  it('a POSITIVE column folds its own union, and the transform rides along so a renderer knows which scale to build', () => {
    expect(frameDomains([layer('a', 'point', { y: ['number', [1, 1000]] })], log)['y']).toEqual({
      mode: 'shared',
      basis: 'table',
      guide: 'merged',
      transform: 'log',
      scale: 'quantitative',
      domain: [1, 1000],
    });
    // no transform declared: byte-identical to the fold that existed before, with no key at all
    expect(frameDomains([layer('a', 'point', { y: ['number', [1, 1000]] })])['y']).toEqual({ mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [1, 1000] });
  });

  it('a ZERO is EXCLUDED and COUNTED — the domain is the union over the positive cells', () => {
    expect(frameDomains([layer('a', 'point', { y: ['number', [0, 2, 8]] })], log)['y']).toEqual({
      mode: 'shared',
      basis: 'table',
      guide: 'merged',
      transform: 'log',
      scale: 'quantitative',
      domain: [2, 8],
      excluded: 1,
    });
  });

  it('a NEGATIVE is excluded the same way, and the two counts add up to one number the reader can check', () => {
    expect(frameDomains([layer('a', 'point', { y: ['number', [-5, 0, -1, 4, 40]] })], log)['y']).toMatchObject({ domain: [4, 40], excluded: 3 });
    // an ABSENT cell is not an exclusion: it was never a value the transform was asked to place
    expect(frameDomains([layer('a', 'point', { y: ['number', [null, undefined, NaN, 4, 40]] })], log)['y']).toEqual({
      mode: 'shared',
      basis: 'table',
      guide: 'merged',
      transform: 'log',
      scale: 'quantitative',
      domain: [4, 40],
    });
  });

  it('a column with NOTHING positive folds NO domain — an invented one would be a drawn lie — and the declared curve still reaches the picture', () => {
    // no span, and none invented; the entry carries the declaration (`UnfoldedDomain`), where it used to be no entry at all
    const y = frameDomains([layer('a', 'point', { y: ['number', [0, -3, -9]] })], log)['y'];
    expect(y).toEqual({ mode: 'shared', basis: 'table', guide: 'merged', transform: 'log', unfolded: true, scaleKind: 'quantitative' });
    expect(y).not.toHaveProperty('domain');
    expect(y).not.toHaveProperty('scale');
    // the same column drawn LINEARLY still folds: the exclusion is the transform's, not the data's
    expect(frameDomains([layer('a', 'point', { y: ['number', [0, -3, -9]] })])['y']).toMatchObject({ domain: [-9, 0] });
  });

  it('the union is logarithmic ACROSS the layers — one axis, folded over every layer that binds it', () => {
    const two = frameDomains([layer('a', 'point', { y: ['number', [10, 0, 5]] }), layer('b', 'line', { y: ['number', [-1, 5000]] })], log);
    expect(two['y']).toMatchObject({ domain: [5, 5000] });
  });

  it('a logarithmic axis is NEVER anchored at zero — one predicate, asked once', () => {
    expect(zeroPolicyFor(['bar'], undefined, 'log')).toBe(false);
    expect(zeroPolicyFor(['line'], true, 'log')).toBe(false);
    expect(zeroPolicyFor(['bar'], undefined, 'linear')).toBe(true);
    // the def door refuses `zero: true` beside `transform: 'log'`, so the fold only ever meets it through a bug —
    // and even then the floor is the data's own smallest positive value, never a 0 the scale cannot place
    const pair = { y: { mode: 'shared', transform: 'log', zero: true } } as unknown as Readonly<Record<string, ChannelResolution>>;
    expect(frameDomains([layer('a', 'point', { y: ['number', [3, 90]] })], pair)['y']).toMatchObject({ domain: [3, 90] });
  });

  it('an INDEPENDENT channel carries the transform too — each layer builds its own logarithmic scale', () => {
    const independent = { color: { mode: 'independent', transform: 'log' } } as unknown as Readonly<Record<string, ChannelResolution>>;
    expect(frameDomains([layer('a', 'point', { color: ['number', [1, 9]] })], independent)['color']).toEqual({ mode: 'independent', guide: 'per-layer', transform: 'log' });
    expect(resolutionFor('color', independent)).toEqual({ mode: 'independent', guide: 'per-layer', transform: 'log' });
  });

  it('a LAYERLESS resolution — the arm with no mode — folds as shared, which is what one layer means', () => {
    const axis = { y: { transform: 'log' } } as Readonly<Record<string, ChannelResolution>>;
    expect(resolutionFor('y', axis)).toEqual({ mode: 'shared', domain: 'union', basis: 'table', guide: 'merged', transform: 'log' });
    expect(frameDomains([layer('a', 'point', { y: ['number', [0, 1, 100]] })], axis)['y']).toMatchObject({ transform: 'log', domain: [1, 100], excluded: 1 });
  });
});

/**
 * LAW 12 ON THE FOLD SIDE — the fold ECHOES the ask and decides nothing, plus
 * the two predicates and the two sentence owners that law 12 keeps here.
 *
 * WHY the fold does not decide: the domain it holds is not always the domain
 * DRAWN — a chart with no frame draws its own padded extent — so the verdict
 * lives with the chart (`zeroGuideFor`, `vizfootprint-ui/primitives/zeroGuide.ts`).
 * What the fold owes is the key on the record, so a saved picture can name its
 * own furniture.
 */
describe('zero is a place on the axis (law 12) — the fold echoes the ask, and decides nothing', () => {
  it('rides onto a SHARED channel beside the domain, and is absent unless declared', () => {
    const asked = { y: { mode: 'shared', zeroGuide: true } } as unknown as Readonly<Record<string, ChannelResolution>>;
    expect(frameDomains([layer('a', 'point', { y: ['number', [-4, 9]] })], asked)['y']).toEqual({
      mode: 'shared',
      basis: 'table',
      guide: 'merged',
      zeroGuide: true,
      scale: 'quantitative',
      domain: [-4, 9],
    });
    // BYTE IDENTITY: no key at all where nothing asked, so a fold before law 12 and one after are one object
    expect(frameDomains([layer('a', 'point', { y: ['number', [-4, 9]] })])['y']).toEqual({ mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [-4, 9] });
    // …and `false` is carried as itself: a def that said "no guide" out loud is not the same record as one that said nothing
    const refusedByHand = { y: { mode: 'shared', zeroGuide: false } } as unknown as Readonly<Record<string, ChannelResolution>>;
    expect(frameDomains([layer('a', 'point', { y: ['number', [-4, 9]] })], refusedByHand)['y']).toMatchObject({ zeroGuide: false });
  });

  it('the fold NEVER decides it — a domain that excludes zero still carries the ask, because the chart holds the numbers it drew on', () => {
    const asked = { y: { mode: 'shared', zeroGuide: true } } as unknown as Readonly<Record<string, ChannelResolution>>;
    expect(frameDomains([layer('a', 'point', { y: ['number', [12, 48]] })], asked)['y']).toMatchObject({ zeroGuide: true, domain: [12, 48] });
  });

  it('rides on an INDEPENDENT channel and on the LAYERLESS arm too — a per-layer scale is an axis, and so is a plain chart’s', () => {
    const independent = { y: { mode: 'independent', zeroGuide: true } } as unknown as Readonly<Record<string, ChannelResolution>>;
    expect(frameDomains([layer('a', 'point', { y: ['number', [-1, 1]] })], independent)['y']).toEqual({ mode: 'independent', guide: 'per-layer', zeroGuide: true });
    expect(resolutionFor('y', independent)).toEqual({ mode: 'independent', guide: 'per-layer', zeroGuide: true });
    const axis = { y: { zeroGuide: true, transform: 'linear' } } as Readonly<Record<string, ChannelResolution>>;
    expect(resolutionFor('y', axis)).toEqual({ mode: 'shared', domain: 'union', basis: 'table', guide: 'merged', transform: 'linear', zeroGuide: true });
    // an undeclared channel takes the Wickham default and carries neither axis key
    expect(resolutionFor('x', axis)).toEqual({ mode: 'shared', domain: 'union', basis: 'table', guide: 'merged' });
  });

  it('WHICH MARKS draw one, and on which channel — the one owner both twins of law 12 ask', () => {
    expect([drawsZeroGuide('point', 'x'), drawsZeroGuide('scatter', 'y'), drawsZeroGuide('line', 'y')]).toEqual([true, true, true]);
    // a line's x is a run of dates or a band of categories: neither has a zero a sign is read from
    expect(drawsZeroGuide('line', 'x')).toBe(false);
    // the zero-anchored marks read their extent from a baseline that IS zero, so a guide over it says nothing new —
    // which is why every kind named by ZERO_ANCHORED_KINDS draws none
    for (const kind of ZERO_ANCHORED_KINDS) expect(drawsZeroGuide(kind, 'y'), kind).toBe(false);
    // …and a kind nothing knows about answers no rather than reaching Object.prototype
    expect([drawsZeroGuide('__proto__', 'y'), drawsZeroGuide('toString', 'x')]).toEqual([false, false]);
  });

  it('IS ZERO A PLACE ON THIS AXIS: the domain is a CLOSED interval, so zero at an END is inside it', () => {
    expect(zeroOnAxis(-180, 180)).toBe(true);
    expect(zeroOnAxis(12, 48)).toBe(false);
    expect(zeroOnAxis(-48, -12)).toBe(false);
    // THE END CASE, decided and pinned: an end AT zero is IN. The other reading would make the two zero keys
    // contradict each other — `zero: true` extends an all-positive domain to [0, hi] precisely so the axis
    // REACHES zero, and a guide that then refused the end it was handed would refuse its own sibling's work
    expect([zeroOnAxis(0, 226), zeroOnAxis(-226, 0)]).toEqual([true, true]);
    expect(zeroOnAxis(0, 0)).toBe(true);
    // order-insensitive: a hand-folded domain may arrive either way round
    expect([zeroOnAxis(180, -180), zeroOnAxis(48, 12)]).toEqual([true, false]);
    // and it agrees with the fold's own zero policy by construction: a domain the policy extended reaches zero
    const anchored = frameDomains([layer('a', 'bar', { y: ['number', [12, 48]] })])['y'] as { readonly domain: readonly [number, number] };
    expect(zeroOnAxis(anchored.domain[0], anchored.domain[1])).toBe(true);
  });

  it('THE WORDS: one owner each — the kind refusal the def door and the frame both say, and the logarithm’s clause all three say', () => {
    expect(zeroGuideKindRefusal('view "dist"', 'histogram', 'y')).toBe(
      'view "dist" is a histogram, and a histogram draws no zero guide on y — a point draws one on x and y, a line on y; declare it there, or drop "zeroGuide"',
    );
    expect(noZeroOnALogAxis('zero')).toBe('a logarithmic axis has no zero — drop "zero", or draw this channel linearly');
    expect(noZeroOnALogAxis('zeroGuide')).toBe('a logarithmic axis has no zero — drop "zeroGuide", or draw this channel linearly');
  });
});

/**
 * LAW 14 ON THE FOLD SIDE — the fold ECHOES the declared extent and folds
 * nothing. It sits BESIDE `domain` and never replaces it: `domain` is what this
 * data reaches, `bounds` is what the quantity can reach, and a reader holding
 * both can see a table covering a third of its own axis. Which of the two the
 * PICTURE is drawn on is the chart's answer (`spanOf`,
 * `vizfootprint-ui/contract/renderers.tsx`), where the pixels are.
 */
describe('what the quantity can be (law 14) — the fold echoes the declared extent, beside the fold', () => {
  it('rides onto a SHARED channel beside the domain, and is absent unless declared', () => {
    const declared = { y: { mode: 'shared', bounds: [-180, 180] } } as unknown as Readonly<Record<string, ChannelResolution>>;
    expect(frameDomains([layer('a', 'point', { y: ['number', [-172, 107]] })], declared)['y']).toEqual({
      mode: 'shared',
      basis: 'table',
      guide: 'merged',
      bounds: [-180, 180],
      scale: 'quantitative',
      domain: [-172, 107],
    });
    // BYTE IDENTITY: no key at all where nothing declared one, so a fold before law 14 and one after are one object
    expect(frameDomains([layer('a', 'point', { y: ['number', [-172, 107]] })])['y']).toEqual({ mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [-172, 107] });
  });

  it('it is ECHOED and never folded — the rows never widen it, narrow it, or move it', () => {
    const declared = { y: { mode: 'shared', bounds: [0, 100] } } as unknown as Readonly<Record<string, ChannelResolution>>;
    // rows that run right past it: the pair on the record is still the declared one, to the byte
    expect(frameDomains([layer('a', 'point', { y: ['number', [-40, 140]] })], declared)['y']).toMatchObject({ bounds: [0, 100], domain: [-40, 140] });
    // …and rows that barely touch it do not shrink it either
    expect(frameDomains([layer('a', 'point', { y: ['number', [49, 51]] })], declared)['y']).toMatchObject({ bounds: [0, 100], domain: [49, 51] });
  });

  it('`resolutionFor` carries it on the shared arm and on the LAYERLESS arm, and an undeclared channel carries none', () => {
    const shared = { y: { mode: 'shared', bounds: [0, 1] } } as unknown as Readonly<Record<string, ChannelResolution>>;
    expect(resolutionFor('y', shared)).toEqual({ mode: 'shared', domain: 'union', basis: 'table', guide: 'merged', bounds: [0, 1] });
    // the layerless arm — the plain Ramachandran scatter, which is the figure that asked
    const axis = { x: { bounds: [-180, 180], zeroGuide: true } } as Readonly<Record<string, ChannelResolution>>;
    expect(resolutionFor('x', axis)).toEqual({ mode: 'shared', domain: 'union', basis: 'table', guide: 'merged', zeroGuide: true, bounds: [-180, 180] });
    expect(resolutionFor('y', axis)).toEqual({ mode: 'shared', domain: 'union', basis: 'table', guide: 'merged' });
  });

  it('a channel with nothing foldable keeps its DECLARED bounds, and no span: the axis can be drawn as declared over no data', () => {
    const declared = { y: { mode: 'shared', bounds: [0, 100] } } as unknown as Readonly<Record<string, ChannelResolution>>;
    expect(frameDomains([layer('a', 'point', { y: ['number', []] })], declared)).toEqual({ y: { mode: 'shared', basis: 'table', guide: 'merged', bounds: [0, 100], unfolded: true, scaleKind: 'quantitative' } });
  });

  it('…and one that declared NOTHING a picture answers to still gets no entry, as it always did', () => {
    expect(frameDomains([layer('a', 'point', { y: ['number', []] })])).toEqual({});
    const words = { y: { mode: 'shared', basis: 'rows', guide: 'per-layer', zero: true, domain: 'union' } } as unknown as Readonly<Record<string, ChannelResolution>>;
    expect(frameDomains([layer('a', 'point', { y: ['number', []] })], words)).toEqual({});
    // a column whose type is unknown, with only a zero line declared: nothing says what the column is, so no entry
    const line = { y: { mode: 'shared', zeroGuide: true } } as unknown as Readonly<Record<string, ChannelResolution>>;
    expect(frameDomains([layer('a', 'point', { y: ['unknown', [1, 2]] })], line)).toEqual({});
  });

  it('a column of unknown type still carries declared bounds or a declared logarithm: either says it is a number', () => {
    const fold = (resolution: object): unknown => frameDomains([layer('a', 'point', { y: ['unknown', []] })], { y: { mode: 'shared', ...resolution } } as unknown as Readonly<Record<string, ChannelResolution>>)['y'];
    expect(fold({ bounds: [0, 100], zeroGuide: true })).toEqual({ mode: 'shared', basis: 'table', guide: 'merged', zeroGuide: true, bounds: [0, 100], unfolded: true, scaleKind: 'quantitative' });
    expect(fold({ transform: 'log' })).toEqual({ mode: 'shared', basis: 'table', guide: 'merged', transform: 'log', unfolded: true, scaleKind: 'quantitative' });
    // a declared LINEAR curve says nothing about the column
    expect(fold({ transform: 'linear' })).toBeUndefined();
  });

  it('a declared `zero` is echoed exactly where the fold could not apply it: on a channel folded as a category or a date', () => {
    const fold = (type: 'number' | 'date' | 'string', cells: unknown[], zero: boolean): unknown => frameDomains([layer('a', 'line', { y: [type, cells] })], { y: { mode: 'shared', zero } } as unknown as Readonly<Record<string, ChannelResolution>>)['y'];
    expect(fold('string', ['a', 'b'], true)).toEqual({ mode: 'shared', basis: 'table', guide: 'merged', zero: true, scale: 'categorical', domain: ['a', 'b'] });
    expect(fold('date', ['2026-01-01', '2026-01-02'], false)).toMatchObject({ zero: false, scale: 'temporal' });
    // on a number axis it is APPLIED to the span and not echoed: the answer is what it always was
    expect(fold('number', [5, 9], true)).toEqual({ mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [0, 9] });
    expect(fold('number', [5, 9], false)).toEqual({ mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [5, 9] });
    // …and where none was declared there is no key at all
    expect(frameDomains([layer('a', 'line', { y: ['string', ['a']] })])['y']).not.toHaveProperty('zero');
  });

  it('each declared key alone keeps the entry, on any kind of column, with the kind the column would have folded as', () => {
    const one = (resolution: object, type: 'number' | 'date' | 'string'): unknown => frameDomains([layer('a', 'point', { y: [type, []] })], { y: { mode: 'shared', ...resolution } } as unknown as Readonly<Record<string, ChannelResolution>>)['y'];
    expect(one({ zeroGuide: true }, 'number')).toEqual({ mode: 'shared', basis: 'table', guide: 'merged', zeroGuide: true, unfolded: true, scaleKind: 'quantitative' });
    expect(one({ transform: 'linear' }, 'date')).toEqual({ mode: 'shared', basis: 'table', guide: 'merged', transform: 'linear', unfolded: true, scaleKind: 'temporal' });
    expect(one({ zeroGuide: false, basis: 'rows' }, 'string')).toEqual({ mode: 'shared', basis: 'rows', guide: 'merged', zeroGuide: false, unfolded: true, scaleKind: 'categorical' });
  });
});

/**
 * LAW 13 AT THE VALUE — `intervalAddresses` / `unaddressableIntervalRefusal`:
 * whether a clause a gesture actually DELIVERED can address the axis it names.
 * `drawsIntervalBrush` judges a DECLARATION and a declaration carries no
 * values, so this is the layer it could not reach — the one a line over a
 * residue-number axis fell through while it emitted `["107", "241"]`.
 */
describe('intervalAddresses — an interval addresses the axis it was drawn on', () => {
  it('a QUANTITATIVE axis is addressed by numbers and by nothing else', () => {
    expect(intervalAddresses('quantitative', [107, 241])).toBe(true);
    // THE DEFECT, in one assertion: the date-shaped strings a line used to emit for a numeric axis
    expect(intervalAddresses('quantitative', ['107', '241'])).toBe(false);
    expect(intervalAddresses('quantitative', ['2026-01-01', '2026-12-31'])).toBe(false);
  });

  it('a CATEGORICAL axis is addressed by strings, a TEMPORAL one by either spelling of a date the library carries', () => {
    expect(intervalAddresses('categorical', ['a', 'z'])).toBe(true);
    expect(intervalAddresses('categorical', [1, 9])).toBe(false);
    // ISO strings (what a fold emits) AND epochs — a temporal axis refuses neither, because it can answer both
    expect(intervalAddresses('temporal', ['2026-01-01', '2026-12-31'])).toBe(true);
    expect(intervalAddresses('temporal', [1767225600000, 1798761600000])).toBe(true);
  });

  it('AN OPEN SIDE names no kind, and a CLEARED interval addresses everything', () => {
    expect(intervalAddresses('quantitative', [null, 241])).toBe(true);
    expect(intervalAddresses('quantitative', [107, null])).toBe(true);
    expect(intervalAddresses('quantitative', [null, null])).toBe(true);
    expect(intervalAddresses('quantitative', null)).toBe(true);
    // …and an open side beside a bound of the WRONG kind is still refused: the bound is the evidence
    expect(intervalAddresses('quantitative', [null, '241'])).toBe(false);
  });

  it('an end that leaves its value out is judged by the value it holds', () => {
    expect(intervalAddresses('quantitative', [107, { exclusive: 241 }])).toBe(true);
    expect(intervalAddresses('quantitative', [{ exclusive: 107 }, null])).toBe(true);
    expect(intervalAddresses('quantitative', [107, { exclusive: '241' }])).toBe(false);
    expect(intervalAddresses('temporal', ['2026-01-01', { exclusive: '2026-02-01' }])).toBe(true);
    expect(unaddressableIntervalRefusal('view "surface"', 'resnum', 'quantitative', [{ exclusive: '107' }, '241'])).toBe(
      'view "surface" delivered the interval [{"exclusive":"107"},"241"] on "resnum", whose scale is quantitative — numeric bounds address that axis, so no row can answer the clause; an interval addresses the axis it was drawn on',
    );
  });

  it('REFUSED ON EVIDENCE, NEVER ON IGNORANCE: a scale nothing could be folded from judges nothing', () => {
    // `frameScaleOf('unknown')` is the one producer of this input — a provider that typed nothing
    expect(frameScaleOf('unknown')).toBeUndefined();
    expect(intervalAddresses(undefined, ['107', '241'])).toBe(true);
    expect(intervalAddresses(undefined, [107, 241])).toBe(true);
  });

  it('a shape that is not a pair at all is another door’s business, never this one’s', () => {
    expect(intervalAddresses('quantitative', 'nonsense')).toBe(true);
    expect(intervalAddresses('quantitative', undefined)).toBe(true);
  });

  it('the refusal QUOTES the bounds, and reads with an address in front of it or exactly as it stands', () => {
    // the door's form — a subject with an address, the `intervalGestureRefusal` arrangement
    expect(unaddressableIntervalRefusal('view "surface"', 'resnum', 'quantitative', ['107', '241'])).toBe(
      'view "surface" delivered the interval ["107","241"] on "resnum", whose scale is quantitative — numeric bounds address that axis, so no row can answer the clause; an interval addresses the axis it was drawn on',
    );
    // …and the renderer's form, with no address to give
    expect(unaddressableIntervalRefusal('a line', 'shelf', 'categorical', [1, 9])).toBe(
      'a line delivered the interval [1,9] on "shelf", whose scale is categorical — string bounds address that axis, so no row can answer the clause; an interval addresses the axis it was drawn on',
    );
    expect(unaddressableIntervalRefusal('a line', 'day', 'temporal', [true, false])).toContain('ISO-string (or epoch) bounds address that axis');
  });
});

/**
 * LAW 13 AT THE VALUE, THE POINT/MATCH HALF — `valueAddresses` /
 * `unaddressableClause` / `unaddressableValueRefusal`. `intervalAddresses`
 * above shipped for the interval a drag over a RUN lands; this is the same law
 * one gesture over, for the set a drag over a BAND lands and the point a press
 * on one lands.
 *
 * THE DEFECT IT WAS WRITTEN FOR, measured: a band drawn over a column of
 * numbers emitted `matchEmission(field, ["1","2"])`, the session took it, the
 * commit went on the record (4 → 5, the refusal ledger unchanged at 3) and the
 * clause matched NOTHING (185 marks in force → 0). A landed clause that kept
 * nothing is worse than a refusal and worse than the dead gesture before it,
 * because the record now claims the question was answered.
 */
describe('valueAddresses — a selection addresses the column it was drawn on', () => {
  it('a QUANTITATIVE column is addressed by numbers and by nothing else — THE DEFECT, in one assertion', () => {
    expect(valueAddresses('quantitative', 63)).toBe(true);
    expect(valueAddresses('quantitative', '63')).toBe(false);
    expect(valueAddresses('quantitative', true)).toBe(false);
  });

  it('a TEMPORAL column keeps the DELIBERATE cross-type read — either spelling of a date the library carries', () => {
    expect(valueAddresses('temporal', '2026-01-01')).toBe(true);
    expect(valueAddresses('temporal', 1767225600000)).toBe(true);
    expect(valueAddresses('temporal', true)).toBe(false);
  });

  it('a CATEGORICAL column is NOT JUDGED, and that is evidence rather than timidity: its own fold NAMES every cell it meets, so a column reported as text may honestly hold numbers', () => {
    // `frameDomains`'s own note: "a number on a category channel becomes the category \"7\"" — so a
    // string column can hold 7, and a clause of 7 on it keeps rows. The chart tier lands exactly that.
    expect(frameDomains([layer('a', 'bar', { x: ['string', [1, 'b']] })])['x']).toEqual({ mode: 'shared', basis: 'table', guide: 'merged', scale: 'categorical', domain: ['1', 'b'] });
    expect(valueAddresses('categorical', 1)).toBe(true);
    expect(valueAddresses('categorical', 'b')).toBe(true);
    expect(valueAddresses('categorical', true)).toBe(true);
  });

  it('REFUSED ON EVIDENCE, NEVER ON IGNORANCE: an unfoldable scale, the clause tier\'s own two absences, and anything no `typeof` can place', () => {
    expect(frameScaleOf('unknown')).toBeUndefined();
    expect(valueAddresses(undefined, '63')).toBe(true);
    // `null` is a real IS NULL and `undefined` CLEARS — the clause tier's vocabulary, never a quantity
    expect(valueAddresses('quantitative', null)).toBe(true);
    expect(valueAddresses('quantitative', undefined)).toBe(true);
    // a Date addresses a date column (`instantOf` reads one), and nothing here can say what else an object is
    expect(valueAddresses('temporal', new Date('2026-01-01'))).toBe(true);
    expect(valueAddresses('quantitative', { n: 1 })).toBe(true);
    expect(valueAddresses('quantitative', () => 1)).toBe(true);
    expect(valueAddresses('quantitative', Symbol('x'))).toBe(true);
  });
});

describe('unaddressableClause — ONE fan-out over the three single-column kinds, with the evidence riding back', () => {
  it('a POINT hands back the value its column cannot answer', () => {
    expect(unaddressableClause('point', '63', 'quantitative')).toEqual({ delivered: '63' });
    expect(unaddressableClause('point', 63, 'quantitative')).toBeNull();
  });

  it('a MATCH is judged STRICTLY — every member must address the column, `intervalAddresses`\'s own `every` read across a list', () => {
    expect(unaddressableClause('match', { values: ['1', '2'] }, 'quantitative')).toEqual({ delivered: ['1', '2'] });
    expect(unaddressableClause('match', { values: [1, 2] }, 'quantitative')).toBeNull();
    // a set that silently lost half its members is the same lie in a smaller costume, and a commit has
    // nowhere to record the loss
    expect(unaddressableClause('match', { values: [1, '2'] }, 'quantitative')).toEqual({ delivered: [1, '2'] });
    // polarity rides the value and changes nothing about which quantity addresses the column
    expect(unaddressableClause('match', { values: ['1'], exclude: true }, 'quantitative')).toEqual({ delivered: ['1'] });
  });

  it('a CLEARED clause, an EMPTY list and a body this version cannot read are other doors\' business', () => {
    expect(unaddressableClause('match', null, 'quantitative')).toBeNull();
    // keep matches nothing and exclude excludes nothing, both by the match evaluator's own rule
    expect(unaddressableClause('match', { values: [] }, 'quantitative')).toBeNull();
    expect(unaddressableClause('match', { nope: 1 }, 'quantitative')).toBeNull();
    expect(unaddressableClause('match', 'nonsense', 'quantitative')).toBeNull();
    expect(unaddressableClause('point', null, 'quantitative')).toBeNull();
  });

  it('the INTERVAL arm is `intervalAddresses` verbatim — the law grew a tier, the tier it had did not move', () => {
    expect(unaddressableClause('interval', ['107', '241'], 'quantitative')).toEqual({ delivered: ['107', '241'] });
    expect(unaddressableClause('interval', [107, 241], 'quantitative')).toBeNull();
    expect(unaddressableClause('interval', ['2026-01-01', '2026-12-31'], 'temporal')).toBeNull();
    // a band has no BETWEEN, which is a different ground entirely from the value tier's
    expect(unaddressableClause('interval', [1, 9], 'categorical')).toEqual({ delivered: [1, 9] });
  });
});

describe('unaddressableValueRefusal — one sentence for three kinds, quoting what was handed over', () => {
  it('the door\'s form for a MATCH, with an address in front of it', () => {
    expect(unaddressableValueRefusal('view "conservation"', 'resnum', 'match', 'quantitative', ['1', '2'])).toBe(
      'view "conservation" delivered the match ["1","2"] on "resnum", whose scale is quantitative — numeric values address that column, so no row can answer the clause; a selection addresses the column it was drawn on',
    );
  });

  it('the renderer\'s form for a POINT, with no address to give', () => {
    expect(unaddressableValueRefusal('a bar', 'resnum', 'point', 'quantitative', '63')).toBe(
      'a bar delivered the point "63" on "resnum", whose scale is quantitative — numeric values address that column, so no row can answer the clause; a selection addresses the column it was drawn on',
    );
    expect(unaddressableValueRefusal('a bar', 'day', 'point', 'temporal', true)).toContain('ISO-string (or epoch) values address that column');
  });

  it('and the INTERVAL arm is the SHIPPED sentence, byte for byte', () => {
    expect(unaddressableValueRefusal('view "surface"', 'resnum', 'interval', 'quantitative', ['107', '241'])).toBe(
      unaddressableIntervalRefusal('view "surface"', 'resnum', 'quantitative', ['107', '241']),
    );
  });
});
