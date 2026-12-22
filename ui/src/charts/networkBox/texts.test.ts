import { describe, expect, it } from 'vitest';
import { boxName, boxTexts } from './texts.js';

const FSI = '\u2068', PDI = '\u2069';

describe('what a box says', () => {
  it('takes one text from each cell', () => {
    expect(boxTexts({ key: 'oven', label: 'Oven', subtitle: 'stone', status: 'stopped', tone: 'bad', badge: 'new' }))
      .toEqual({ name: 'Oven', subtitle: 'stone', status: 'stopped', tone: 'bad', badge: 'new' });
  });

  it('leaves out what a blank cell would say', () => {
    for (const blank of [undefined, null, '', '  \n', '\u200B', '\u2068\u2069 ']) expect(boxTexts({ key: 'oven', label: blank, subtitle: blank, status: blank, tone: blank, badge: blank })).toEqual({ name: 'oven' });
  });

  it('writes a 0, a false and an amount, and leaves the digits of a name alone', () => {
    expect(boxTexts({ key: 1, subtitle: 1234.5, status: false, badge: 0 })).toEqual({ name: '1', subtitle: '1,234.5', status: 'false', badge: '0' });
    expect(boxTexts({ key: 1, label: 2019 }).name).toBe('2019');
    expect(boxTexts({ key: 20190 }).name).toBe('20190');
  });

  it('writes a date by its day or its moment, and a cell of any other kind as the table does', () => {
    const day = new Date('2026-03-01'), moment = new Date('2026-03-01T06:30:00Z');
    expect(boxTexts({ key: day, status: moment, badge: day })).toEqual({ name: '2026-03-01', status: '2026-03-01T06:30:00.000Z', badge: '2026-03-01' });
    expect(boxTexts({ key: 'a', status: new Date(Number.NaN), badge: ['x'] })).toEqual({ name: 'a', status: 'Invalid Date', badge: '["x"]' });
  });

  it('names a box whose key is blank too, so it can be told from nothing', () => {
    expect(boxTexts({ key: '' }).name).toBe('""');
    expect(boxTexts({ key: ' ', label: '' }).name).toBe('" "');
  });

  it('knows three tones, written as they are, and is neutral for any other', () => {
    for (const tone of ['good', 'warning', 'bad']) expect(boxTexts({ key: 1, status: 'open', tone })).toMatchObject({ status: 'open', tone });
    for (const tone of ['Good', ' bad', 'constructor', 1, null, 0]) expect(boxTexts({ key: 1, status: 'open', tone })).toEqual({ name: '1', status: 'open' });
  });

  it('says the word of a tone with no status beside it', () => {
    expect(boxTexts({ key: 1, status: '', tone: 'warning' })).toEqual({ name: '1', status: 'warning', tone: 'warning' });
    expect(boxTexts({ key: 1, tone: 'unknown' })).toEqual({ name: '1' });
  });
});

describe('the name of a box', () => {
  it('says everything, whole, and the tone in a word', () => {
    expect(boxName({ name: 'Oven', subtitle: 'stone', status: 'stopped', tone: 'bad', badge: '0' })).toBe('Oven · stone · stopped (bad) · 0');
    expect(boxName({ name: 'Oven', status: 'open' })).toBe('Oven · open');
    expect(boxName({ name: 'Oven' })).toBe('Oven');
  });

  it('says a tone once when the status is the same word', () => {
    expect(boxName({ name: 'Oven', status: 'good', tone: 'good' })).toBe('Oven · good');
  });

  it('keeps the direction of each part to itself', () => {
    expect(boxName({ name: 'مخبز', subtitle: 'فرن', status: 'مغلق', tone: 'bad', badge: 'جديد' }))
      .toBe(`${FSI}مخبز${PDI} · ${FSI}فرن${PDI} · ${FSI}مغلق${PDI} (bad) · ${FSI}جديد${PDI}`);
  });
});
