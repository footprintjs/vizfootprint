import { expect, it } from 'vitest';
import { groupBy } from '../../calculations/index.js';
import { buildDashboard } from '../../def/buildDashboard.js';
import { extension, source } from './joinCase.fixture.mjs';
import { joinProfile } from './joinProfile.js';
import { fixedInlineProfile, verifyInlineRows } from './profile.js';

function withEdgeCells(def) {
  const { rows, columns } = def.data.cases;
  for (const field of ['2', '10']) columns[field] = { role: 'dimension' };
  for (const row of rows) {
    row['2'] = 'e\u0301';
    row['10'] = '雪\u0000\ud800';
  }
  return def;
}

it('writes the released fixed-profile digests for numeric column names and escaped Unicode cells', async () => {
  const def = withEdgeCells(source());
  const profile = fixedInlineProfile(def);
  expect([await profile.identity(), await verifyInlineRows(profile, buildDashboard(def).createSession())])
    .toMatchInlineSnapshot(`
      [
        "93d45a18abf84e62eeb3424e8a2bc2a44d52734a4692be2a3ecae25808c7a230",
        "6ba3061bbcd0f12bd28e5e84782a99ace10d1438d217023dd3abdf62c40077ec",
      ]
    `);
});

it('writes the released joined definition and nested per-table row digests', async () => {
  const def = withEdgeCells(extension().definition);
  const joined = joinProfile(def);
  expect(joined.prefix).toBe(joinProfile(withEdgeCells(source())).prefix);
  expect([await joined.proof.identity(), await joined.proof.rowDigest(buildDashboard(def, { analyses: [groupBy] }).createSession())])
    .toMatchInlineSnapshot(`
      [
        "7995eb266f83ed40ea4cf99130afa3c42558938c6d745f4d8fd0dca027b6adb9",
        "909dbf051024c4bdc349a8984a05273783b30116a1ceb1744f972069beace704",
      ]
    `);
});

it('refuses signed zero and over-depth input before making a profile identity', () => {
  const def = source();
  def.data.cases.rows[0].category = -0;
  expect(() => fixedInlineProfile(def)).toThrow('column history proof unavailable');
  def.data.cases.rows[0].category = 0;
  expect(fixedInlineProfile(def).rows[0].category).toBe(0);

  const nested = n => Array.from({length:n}).reduce(value => [value], 'leaf');
  def.actors.incidents.does = nested(13);
  expect(fixedInlineProfile(def).shape).toContain('leaf');
  def.actors.incidents.does = nested(14);
  expect(() => fixedInlineProfile(def)).toThrow('column history proof unavailable');
});
