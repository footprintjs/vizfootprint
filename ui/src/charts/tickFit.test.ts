import { describe, it, expect } from 'vitest';
import { fitTick, fitsBand, slantsLabels, TICK_CHAR_PX } from './tickFit.js';

describe('tickFit', () => {
  it('an axis whose labels all fit their bands keeps them flat and whole', () => {
    expect(slantsLabels(['Party', 'Work'], 5 * TICK_CHAR_PX)).toBe(false);
    expect(slantsLabels([], 0)).toBe(false);
    expect(fitsBand('Party', 5 * TICK_CHAR_PX)).toBe(true);
    expect(fitTick('Party', false, 16)).toEqual({ rotate: false, text: 'Party', clipped: false });
  });
  it('one label wider than its band slants the whole axis, the short ones too', () => {
    expect(slantsLabels(['Party', 'Formal'], 5 * TICK_CHAR_PX)).toBe(true);
    expect(fitTick('Party', true, 56)).toEqual({ rotate: true, text: 'Party', clipped: false });
  });
  it('a slanted label is whole when the room holds it', () => {
    // 12 chars = 72px; 56px of room on a 40° slant holds ~87px → 14 chars
    expect(fitTick('Salmonellosi', true, 56)).toEqual({ rotate: true, text: 'Salmonellosi', clipped: false });
  });
  it('a long slanted label is clipped to the room with an ellipsis', () => {
    const fit = fitTick('Carbapenemase-producing Enterobacterales', true, 56);
    expect(fit.rotate).toBe(true);
    expect(fit.clipped).toBe(true);
    expect(fit.text.endsWith('…')).toBe(true);
    expect(fit.text.length).toBeLessThanOrEqual(14);
  });
  it('no room at all still leaves one character', () => {
    expect(fitTick('Pertussis', true, 0).text).toBe('P…');
  });

  it('the left edge bounds the slant too — the leftmost tick clips harder than one with room to its left', () => {
    const label = 'Carbapenemase-producing Enterobacterales';
    const withRoom = fitTick(label, true, 56, Infinity);
    const nearEdge = fitTick(label, true, 56, 20); // 20px to the left edge → ~26px along the slant → 4 chars
    expect(nearEdge.rotate).toBe(true);
    expect(nearEdge.text.length).toBeLessThan(withRoom.text.length);
    expect(nearEdge.text).toBe('Car…');
  });
  it('fitsBand measures values at their own character width', () => {
    expect(fitsBand('88344', 30)).toBe(true); // 5 × 6 = 30 at tick size
    expect(fitsBand('88344', 30, 6.6)).toBe(false); // 33 at value size
  });
});
