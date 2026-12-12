import { expect, it } from 'vitest';
import { institutions, mapSource } from './institutions.mjs';

it('reconciles all 96 distinct Ministry listings and the seven ranked emirate counts', () => {
  expect(mapSource).toBe('https://www.mohesr.gov.ae/EN/OpenData/Pages/Geospatial-Dashboard.aspx');
  const entries = Object.entries(institutions);
  expect(entries.map(([area, list]) => [area, list.length])).toEqual([
    ['Dubai', 51], ['Abu Dhabi', 22], ['Sharjah', 11], ['Ras Al Khaimah', 4],
    ['Ajman', 3], ['Umm Al Quwain', 1], ['Fujairah', 1], ['Not specified', 3],
  ]);
  const names = Object.values(institutions).flat();
  expect(names).toHaveLength(96);
  expect(names.every(name => name.length > 0 && name === name.trim())).toBe(true);
  expect(new Set(names.map(name => name.normalize('NFC').toLowerCase())).size).toBe(96);
});

it('keeps 93 located entries and never guesses an emirate from the institution name', () => {
  const { 'Not specified': unplaced, ...mapped } = institutions;
  expect(Object.values(mapped).flat()).toHaveLength(93);
  expect(unplaced).toEqual(['Batterjee Medical College - Dubai', 'Hamdan Bin Zayed College', 'Russian University']);
  expect(mapped.Dubai).not.toContain('Batterjee Medical College - Dubai');
  expect(mapped.Dubai).toContain('American University of Beirut');
});
