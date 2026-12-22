import { describe, expect, it, vi } from 'vitest';
import * as geometry from '../../interaction/geometry/index.js';
import { hitTest } from './hit.js';
import { networkOfPairs } from './network.fixture.js';
import { networkPicture } from './picture.js';

const at = (x: number, y: number) => ({ x, y });
/** Two rows of circles: 0 to 1 along y = 0, 2 to 3 along y = 10. */
const rows = networkPicture(networkOfPairs(4, [[0, 1], [2, 3]]), [{ x: 0, y: 0, r: 4 }, { x: 200, y: 0, r: 4 }, { x: 0, y: 10, r: 4 }, { x: 200, y: 10, r: 4 }]);

describe('what is under a point', () => {
  it('is nothing on an empty picture', () => {
    expect(hitTest([], [])(at(0, 0), 14)).toBeUndefined();
  });

  it('is the nearest line within reach, and a finger reaches farther than a mouse', () => {
    expect(rows.markAt(at(100, 4), 6)).toEqual({ edge: 0 });
    expect(rows.markAt(at(100, 6), 6)).toEqual({ edge: 1 });
    expect(rows.markAt(at(100, 22), 6)).toBeUndefined();
    expect(rows.markAt(at(100, 22), 14)).toEqual({ edge: 1 });
    expect(rows.markAt(at(100, 22), 6)).toBeUndefined(); // the longer reach is not remembered
    expect(rows.markAt(at(100, 24), 14)).toEqual({ edge: 1 });
    expect(rows.markAt(at(100, 24.1), 14)).toBeUndefined();
  });

  it('is the line drawn last when two are as near', () => {
    expect(rows.markAt(at(100, 5), 6)).toEqual({ edge: 1 });
    // Two lines on one spot: the short one covers part of the long one.
    const inLine = networkPicture(networkOfPairs(3, [[0, 2], [0, 1]]), [{ x: 0, y: 0, r: 4 }, { x: 70.1, y: 33.3, r: 4 }, { x: 210.3, y: 99.9, r: 4 }]);
    for (let share = 0.05; share < 0.3; share += 0.01) for (const off of [0, 1, -3]) {
      expect(inLine.markAt(at(210.3 * share - off, 99.9 * share + off), 6), `${share}, ${off}`).toEqual({ edge: 1 });
    }
    expect(inLine.markAt(at(140, 66.5), 6)).toEqual({ edge: 0 });
  });

  it('is a node before any line, by its own shape, and the one on top of the others', () => {
    const picture = networkPicture(networkOfPairs(4, [[0, 1]]), [{ x: 0, y: 0, r: 4 }, { x: 200, y: 0, r: 4 }, { x: 100, y: 0, r: 20 }, { x: 110, y: 0, width: 20, height: 10 }]);
    expect(picture.markAt(at(85, 0), 6)).toEqual({ node: 2 });
    expect(picture.markAt(at(110, 0), 6)).toEqual({ node: 3 });
    expect(picture.markAt(at(85, 17), 14)).toBeUndefined(); // in the circle's box, not in the circle
    expect(picture.markAt(at(85, 14), 14)).toEqual({ edge: 0 });
  });

  it('builds an index at the first question only, and again only for a longer reach', () => {
    const built = vi.spyOn(geometry, 'createGeometryIndex');
    const picture = networkPicture(networkOfPairs(2, [[0, 1]]), [{ x: 0, y: 0, r: 4 }, { x: 200, y: 0, r: 4 }]);
    expect(built).toHaveBeenCalledTimes(0);
    picture.markAt(at(0, 0), 6); // on a node: the lines are not asked
    expect(built).toHaveBeenCalledTimes(0);
    for (const reach of [6, 6, 3]) picture.markAt(at(100, 1), reach);
    expect(built).toHaveBeenCalledTimes(1);
    for (const reach of [14, 6, 14]) picture.markAt(at(100, 1), reach);
    expect(built).toHaveBeenCalledTimes(2);
    built.mockRestore();
  });

  it('is nothing at a point that is not on any plot, and an endless reach is the farthest there is', () => {
    const picture = networkPicture(networkOfPairs(2, [[0, 1]]), [{ x: 0, y: 0, r: 4 }, { x: 200, y: 0, r: 4 }]);
    for (const bad of [NaN, Infinity, -Infinity, 1e9 + 1, -2e9]) for (const point of [at(bad, 0), at(0, bad)]) expect(picture.markAt(point, 6)).toBeUndefined();
    for (const reach of [Infinity, 1e300, 1e9]) expect(picture.markAt(at(100, 5000), reach)).toEqual({ edge: 0 });
    expect(picture.markAt(at(100, 5000), 14)).toBeUndefined();
    expect(picture.markAt(at(1e9, 1e9), 6)).toBeUndefined();
  });

  it('refuses a reach that is no distance', () => {
    for (const reach of [NaN, -1]) for (const point of [at(100, 0), at(0, 0)]) expect(() => rows.markAt(point, reach)).toThrow('The reach is a distance');
  });
});
