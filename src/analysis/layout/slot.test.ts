import { describe, expect, it } from 'vitest';
import { LayoutError } from './contract.js';
import { placesOf, turnOver, type NetworkLayout } from './slot.js';

const TWO = { nodes: [{ width: 10, height: 10 }, { width: 10, height: 10 }], edges: [], directed: false, options: {} };
const answering = (answer: unknown): NetworkLayout => ({ name: 'shelf', place: () => answer as never });
const refusal = (answer: unknown): string => {
  try {
    placesOf(answering(answer), TWO);
  } catch (error) {
    expect(error).toBeInstanceOf(LayoutError);
    return (error as Error).message;
  }
  return 'accepted';
};

describe('the one caller of a layout', () => {
  it('hands the places on as copies, and null for a node with none', () => {
    const answer = [[1, 2], null];
    const places = placesOf(answering(answer), TWO);
    expect(places).toEqual([[1, 2], null]);
    expect(places[0]).not.toBe(answer[0]);
  });

  it('refuses a wrong count, a number that is not finite, and anything that is not a place, by the layout’s name', () => {
    expect(refusal([[1, 2]])).toBe('the layout "shelf" must answer one place per node; nodes: 2, places answered: 1');
    expect(refusal([[1, 2], null, [3, 4]])).toContain('nodes: 2, places answered: 3');
    const bad = (place: unknown) => refusal([[1, 2], place]);
    const at = (what: string) => `the layout "shelf" must place a node at [x, y], two finite numbers, or answer null; it answered ${what} for node 1`;
    expect(bad([1, NaN])).toBe(at('[1, NaN]'));
    expect(bad([Infinity, 1])).toBe(at('[Infinity, 1]'));
    expect(bad(['1', 2])).toBe(at('[the text "1", 2]'));
    expect(bad([1])).toBe(at('[1]'));
    expect(bad([1, 2, 3])).toBe(at('[1, 2, 3]'));
    expect(bad([1, 2, 3, 4, 5])).toBe(at('a list of 5'));
    expect(bad({ x: 1, y: 2 })).toBe(at('an object'));
    expect(bad('left')).toBe(at('the text "left"'));
    expect(bad(undefined)).toBe(at('undefined'));
    expect(refusal(new Array(2))).toContain('it answered undefined for node 0');
    // a number that was never set is no number, though a loop over the place passes it by
    const [half, whole] = [new Array(2), new Array(2)];
    half[1] = 5;
    expect(bad(half)).toBe(at('[undefined, 5]'));
    expect(bad(whole)).toBe(at('[undefined, undefined]'));
  });

  it('refuses an answer that is no list, a promise included', () => {
    expect(refusal(null)).toBe('the layout "shelf" must answer a list with one place per node, and answered null');
    expect(refusal('[[1,2],[3,4]]')).toContain('answered the text "[[1,2],[3,4]]"');
    expect(refusal(Promise.resolve([]))).toContain('answered an object');
  });

  it('names a layout that throws, and leaves a layout’s own refusal as it is', () => {
    const throwing = (error: unknown): NetworkLayout => ({ name: 'shelf', place: () => { throw error; } });
    expect(() => placesOf(throwing(new TypeError('no shelf left')), TWO)).toThrow(new LayoutError('the layout "shelf" stopped: no shelf left'));
    expect(() => placesOf(throwing('full'), TWO)).toThrow(new LayoutError('the layout "shelf" stopped: full'));
    expect(() => placesOf(throwing(new LayoutError('too many nodes')), TWO)).toThrow(new LayoutError('too many nodes'));
  });
});

it('turning a y over twice gives it back, and never makes a -0', () => {
  for (const y of [0, -0, 1, -1.5, 1e300]) expect(turnOver(turnOver(y))).toBe(y);
  expect(turnOver(0)).toBe(0);
  expect(turnOver(48)).toBe(-48);
});
