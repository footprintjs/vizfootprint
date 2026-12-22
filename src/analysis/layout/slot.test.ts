import { describe, expect, it } from 'vitest';
import { LayoutError } from './contract.js';
import { placesOf, turnOver, type NetworkLayout } from './slot.js';

const TWO = { nodes: [{ width: 10, height: 10 }, { width: 10, height: 10 }], edges: [], directed: false };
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
    const answer = [{ x: 1, y: 2, width: 10 }, null]; // a place may say more, and only `x` and `y` are read
    const places = placesOf(answering(answer), TWO);
    expect(places).toEqual([{ x: 1, y: 2 }, null]);
    expect(places[0]).not.toBe(answer[0]);
  });

  it('counts the nodes before a layout uses up the list it was handed', () => {
    const queue: NetworkLayout = { name: 'queue', place: ({ nodes }) => { const places = []; while ((nodes as unknown[]).pop() !== undefined) places.push({ x: places.length, y: 0 }); return places; } };
    expect(placesOf(queue, { ...TWO, nodes: [...TWO.nodes] })).toEqual([{ x: 0, y: 0 }, { x: 1, y: 0 }]);
  });

  it('refuses a wrong count, a number that is not finite, and anything that is not a place, by the layout’s name', () => {
    const here = { x: 1, y: 2 };
    expect(refusal([here])).toBe('the layout "shelf" must answer one place per node; nodes: 2, places answered: 1');
    expect(refusal([here, null, here])).toContain('nodes: 2, places answered: 3');
    const bad = (place: unknown) => refusal([here, place]);
    const at = (what: string) => `the layout "shelf" must place a node at { x, y }, two finite numbers, or answer null; it answered ${what} for node 1`;
    expect(bad({ x: 1, y: NaN })).toBe(at('{ x: 1, y: NaN }'));
    expect(bad({ x: Infinity, y: 1 })).toBe(at('{ x: Infinity, y: 1 }'));
    expect(bad({ x: '1', y: 2 })).toBe(at('{ x: the text "1", y: 2 }'));
    expect(bad({ x: 1 })).toBe(at('{ x: 1, y: undefined }'));
    expect(bad({ y: null })).toBe(at('{ x: undefined, y: null }'));
    expect(bad([1, 2])).toBe(at('a list of 2'));
    expect(bad({ left: 1, top: 2 })).toBe(at('an object'));
    expect(bad('left')).toBe(at('the text "left"'));
    expect(bad(undefined)).toBe(at('undefined'));
    expect(refusal(new Array(2))).toContain('it answered undefined for node 0'); // a place that was never set is no place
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
