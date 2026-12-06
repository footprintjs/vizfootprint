/**
 * LAW 4 AS A VALUE CAN SAY IT: each field of `facts` missing or mistyped is
 * named in words, one sentence per field, and whole facts say nothing.
 *
 * | facts                                   | the frame today                    | the check says                                  |
 * |-----------------------------------------|------------------------------------|-------------------------------------------------|
 * | whole (with or without an extent)       | drawn                              | nothing                                         |
 * | not an object                           | the layer's facts threw            | facts gave no object                            |
 * | each field missing or of another type   | refused, or a wrong hello or axis  | the field, by name, and what it should be       |
 * | an extent that is not a list of marks / a mark with a value no axis reads | the mark moves no axis, unsaid | the mark, by index and axis |
 */
import { describe, expect, it } from 'vitest';
import type { LayerFacts } from '../types.js';
import { capabilitiesOf, factsAsData, factsProblems } from './facts.js';

const WHOLE: LayerFacts = {
  channels: { x: 'x', y: 'y' }, x: 'column', countY: false, pad: { l: 30, r: 10, t: 10, b: 30 },
  brush: false, point: true, highlight: false, emissionKinds: ['point'],
  ySide: 'either', brushScales: ['quantitative'], zeroGuideChannels: ['y'], legendInBox: false, dateText: false,
  refusals: { logY: (subject) => `${subject} has no logarithm.` },
};

describe('whole facts say nothing', () => {
  it.each([
    { name: 'a column x', facts: WHOLE },
    { name: 'a band x', facts: { ...WHOLE, x: 'band' } },
    { name: 'a run x', facts: { ...WHOLE, x: { run: 'its x is a run.' } } },
    { name: 'an extent of numbers, text and one axis', facts: { ...WHOLE, extent: [{ x: [1, 'East'], y: ['2024-01-01'] }, { y: [0] }] } },
  ])('$name', ({ facts }) => {
    expect(factsProblems(facts)).toEqual([]);
  });
});

describe('each wrong field is named', () => {
  it.each([
    { name: 'not an object', facts: null, says: 'facts gave no object' },
    { name: 'no channels', facts: { ...WHOLE, channels: undefined }, says: 'facts.channels does not name a channel for x and for y' },
    { name: 'an empty y channel', facts: { ...WHOLE, channels: { x: 'x', y: '' } }, says: 'facts.channels does not name a channel for x and for y' },
    { name: 'no x channel', facts: { ...WHOLE, channels: { y: 'y' } }, says: 'facts.channels does not name a channel for x and for y' },
    { name: 'an x of its own', facts: { ...WHOLE, x: 'grid' }, says: 'facts.x is not "band", "column" or { run: a sentence }' },
    { name: 'a run with no sentence', facts: { ...WHOLE, x: { run: '' } }, says: 'facts.x is not "band", "column" or { run: a sentence }' },
    { name: 'a flag as text', facts: { ...WHOLE, countY: 'no' }, says: 'facts.countY is not true or false' },
    { name: 'no pad', facts: { ...WHOLE, pad: undefined }, says: 'facts.pad is not four margins (l, r, t, b) of zero or more' },
    { name: 'a pad edge as text', facts: { ...WHOLE, pad: { ...WHOLE.pad, l: '30' } }, says: 'facts.pad is not four margins (l, r, t, b) of zero or more' },
    { name: 'an endless pad', facts: { ...WHOLE, pad: { ...WHOLE.pad, r: Infinity } }, says: 'facts.pad is not four margins (l, r, t, b) of zero or more' },
    { name: 'a pad below zero', facts: { ...WHOLE, pad: { ...WHOLE.pad, b: -1 } }, says: 'facts.pad is not four margins (l, r, t, b) of zero or more' },
    { name: 'emission kinds not a list', facts: { ...WHOLE, emissionKinds: 'point' }, says: 'facts.emissionKinds holds a kind the protocol does not declare' },
    { name: 'an emission kind as a number', facts: { ...WHOLE, emissionKinds: [1] }, says: 'facts.emissionKinds holds a kind the protocol does not declare' },
    { name: 'a side of its own', facts: { ...WHOLE, ySide: 'right' }, says: 'facts.ySide is not "either", "first" or "none"' },
    { name: 'a side as a number', facts: { ...WHOLE, ySide: 1 }, says: 'facts.ySide is not "either", "first" or "none"' },
    { name: 'a brush scale of its own', facts: { ...WHOLE, brushScales: ['ordinal'] }, says: 'facts.brushScales holds a scale that is not "quantitative", "temporal" or "categorical"' },
    { name: 'a brush scale as a number', facts: { ...WHOLE, brushScales: [0] }, says: 'facts.brushScales holds a scale that is not "quantitative", "temporal" or "categorical"' },
    { name: 'a zero guide channel as a number', facts: { ...WHOLE, zeroGuideChannels: [0] }, says: 'facts.zeroGuideChannels is not a list of channels' },
    { name: 'no refusals', facts: { ...WHOLE, refusals: undefined }, says: 'facts.refusals is not an object of sentence functions' },
    { name: 'a refusal as text', facts: { ...WHOLE, refusals: { onBand: 'no band' } }, says: 'facts.refusals is not an object of sentence functions' },
    { name: 'an extent that is not a list', facts: { ...WHOLE, extent: { x: [1] } }, says: 'facts.extent is not a list of marks' },
    { name: 'an extent mark that is not an object', facts: { ...WHOLE, extent: [3] }, says: 'facts.extent[0] is not a mark' },
    { name: 'an extent axis that is not a list', facts: { ...WHOLE, extent: [{ y: 4 }] }, says: 'facts.extent[0].y holds a value no axis reads (a finite number or text)' },
    { name: 'an extent value that is endless', facts: { ...WHOLE, extent: [{ x: [1] }, { x: [-Infinity] }] }, says: 'facts.extent[1].x holds a value no axis reads (a finite number or text)' },
    { name: 'an extent value that is empty text', facts: { ...WHOLE, extent: [{ x: [''] }] }, says: 'facts.extent[0].x holds a value no axis reads (a finite number or text)' },
  ])('$name', ({ facts, says }) => {
    expect(factsProblems(facts)).toEqual([says]);
  });
});

describe('two answers compared', () => {
  it('capabilities are the four answers the hello reads, emission kinds in any order', () => {
    expect(capabilitiesOf({ ...WHOLE, emissionKinds: ['point', 'interval'] })).toBe(capabilitiesOf({ ...WHOLE, emissionKinds: ['interval', 'point'] }));
    expect(capabilitiesOf({ ...WHOLE, pad: { l: 0, r: 0, t: 0, b: 0 } })).toBe(capabilitiesOf(WHOLE));
    expect(capabilitiesOf({ ...WHOLE, highlight: true })).not.toBe(capabilitiesOf(WHOLE));
  });

  it('facts as data compare the sentence functions by which are present', () => {
    expect(factsAsData({ ...WHOLE, refusals: { logY: () => 'another sentence' } })).toBe(factsAsData(WHOLE));
    expect(factsAsData({ ...WHOLE, refusals: {} })).not.toBe(factsAsData(WHOLE));
  });
});
