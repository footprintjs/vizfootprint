import { expect, it } from 'vitest';
import { fields, graduates, graduateSource, years } from './graduates.mjs';

// The total columns of the published table, separate from its male/female cells.
const published = {
  education: [1439, 1881, 2325, 2017, 2568],
  arts: [3213, 2825, 2439, 3102, 3253],
  social: [4760, 4541, 4324, 5419, 5623],
  business: [21224, 21699, 22174, 23687, 25543],
  science: [1288, 1487, 1687, 1821, 2027],
  ict: [3215, 4184, 5154, 4905, 6124],
  engineering: [12839, 13588, 14339, 15910, 17017],
  agriculture: [163, 328, 495, 428, 523],
  health: [3902, 4090, 4280, 4406, 5125],
  services: [277, 790, 1305, 825, 1238],
};

it('keeps each field attached to the published year totals', () => {
  expect(new URL(graduateSource).searchParams.get('df[id]')).toBe('DF_HE_GRADUATES');
  expect(years).toEqual([2020, 2021, 2022, 2023, 2024]);
  expect(fields.map(field => field.id)).toEqual(Object.keys(published));
  for (const { id } of fields) {
    expect(years.map(year => graduates(year, id).total)).toEqual(published[id]);
  }
  expect(graduates(2024, 'business')).toEqual({ male: 13713, female: 11830, total: 25543 });
});

it.each([
  [2020, 27620, 24700, 52320],
  [2021, 31317, 24096, 55413],
  [2022, 30894, 27628, 58522],
  [2023, 30324, 32196, 62520],
  [2024, 32678, 36363, 69041],
])('matches all three national counts for %i', (year, male, female, total) => {
  expect(graduates(year)).toEqual({ male, female, total });
  expect(graduates(year, 'all')).toEqual({ male, female, total });
});

it('refuses unsupported years and fields instead of displaying a fabricated count', () => {
  for (const year of [2019, 2025, '2024', NaN]) expect(() => graduates(year)).toThrow(RangeError);
  for (const field of ['other', 'constructor', null]) expect(() => graduates(2024, field)).toThrow(RangeError);
});
