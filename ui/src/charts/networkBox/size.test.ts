import { describe, expect, it } from 'vitest';
import { BOX, boxSize, type BoxChannels } from './size.js';

const EVERY: readonly BoxChannels[] = [undefined, 'what'].flatMap((subtitle) => [undefined, 'state'].flatMap((status) => [undefined, 'health'].map((tone) => ({ subtitle, status, tone }))));

describe('the size of a box', () => {
  it('grows with the channels that are bound', () => {
    expect(boxSize({})).toEqual({ width: 168, height: 36, textScale: 1, rows: { name: expect.closeTo(22.2) } });
    expect(boxSize({ status: 'state' })).toMatchObject({ width: 168, height: 53 });
    expect(boxSize({ subtitle: 'what' })).toMatchObject({ width: 168, height: 62 });
    expect(boxSize({ subtitle: 'what', status: 'state' })).toMatchObject({ width: 168, height: 79 });
  });

  it('keeps a row for a tone that stands alone, and one row for a tone beside a status', () => {
    expect(boxSize({ tone: 'health' })).toEqual(boxSize({ status: 'state' }));
    expect(boxSize({ status: 'state', tone: 'health' })).toEqual(boxSize({ status: 'state' }));
  });

  it('reads the encodings of a layer as they are, and nothing but the channels it knows', () => {
    const encodings: Readonly<Record<string, string>> = { key: 'item', label: 'title', subtitle: 'what', badge: 'open' };
    expect(boxSize(encodings)).toEqual(boxSize({ subtitle: 'what' }));
  });

  it('takes the width the host sets as it is, at any text scale', () => {
    expect(boxSize({}, { width: 240 }).width).toBe(240);
    expect(boxSize({}, { width: 240, textScale: 2 }).width).toBe(240);
    expect(boxSize({}, { width: 240.2 }).width).toBe(241);
    expect(boxSize({ subtitle: 'what' }, { width: 240 }).height).toBe(62);
  });

  it('gives the default for a width that is none, and room for a few letters at least', () => {
    for (const width of [undefined, 0, -20, Number.NaN, Infinity]) expect(boxSize({}, { width }).width).toBe(168);
    expect(boxSize({}, { width: 10 }).width).toBe(80);
    expect(boxSize({}, { width: 90, textScale: 2 }).width).toBe(160);
  });

  it('takes a text scale that is none as 1', () => {
    for (const textScale of [0, -1, Number.NaN, Infinity]) expect(boxSize({ status: 'state' }, { textScale })).toEqual(boxSize({ status: 'state' }));
  });

  it('rounds up, so the last row keeps its room', () => {
    expect(boxSize({}, { textScale: 1.12 })).toMatchObject({ width: 189, height: 41 }); // 188.16 and 40.32
  });

  it('for every mix of channels and every text scale: the rows stand under each other inside the box', () => {
    for (const bound of EVERY) {
      for (const textScale of [0.5, 0.8, 1, 1.1, 1.25, 1.5, 2, 3]) {
        const { width, height, rows } = boxSize(bound, { textScale });
        const written = [
          { y: rows.name, font: BOX.name.font },
          ...[...(rows.subtitle ?? []), ...(rows.status === undefined ? [] : [rows.status])].map((y) => ({ y, font: BOX.small.font })),
        ];
        expect(written).toHaveLength(1 + (bound.subtitle ? 2 : 0) + (bound.status || bound.tone ? 1 : 0));
        let above = BOX.padY * 0.5 * textScale;
        for (const { y, font } of written) {
          expect(y - font * textScale).toBeGreaterThanOrEqual(above - 1e-9); // a letter reaches at most one font height above its line
          above = y + font * 0.1 * textScale;
        }
        expect(height).toBeGreaterThanOrEqual(above + BOX.padY * 0.5 * textScale);
        expect([width, height].every(Number.isInteger)).toBe(true);
      }
    }
  });
});
