/**
 * A RECORD HELD AGAINST SESSIONS THAT NOBODY WROTE BY HAND: random dashboards with random steps of every kind on several paths
 * (`./sessions.coverage.helpers.ts`), and the checks of `./checks.coverage.helpers.ts`, `./named.coverage.helpers.ts` and
 * `./said.coverage.helpers.ts`. The oracle is never the record's own rule: it is the library's fold of the log, the open session, the
 * engines that were asked, `why`, and the answer of a calculation that is made a second time.
 *
 * Beside it: logs that were saved and opened (`./sessionRecord.opened.property.test.ts`), logs that are read with a definition that has
 * changed since (`./sessionRecord.changed.property.test.ts`), and whether these checks find a record that is wrong
 * (`./sessionRecord.wrong.property.test.ts`).
 */
import { describe, expect, it } from 'vitest';
import { BUILTIN_ANALYSES } from '../def/builtin/names.js';
import { across } from './across.coverage.helpers.js';
import { agreesWithWhy, holdsWhatIsShown, isEnough, isTheSameSaved, usesWhatWasAsked } from './checks.coverage.helpers.js';
import { usesWhatItNames } from './named.coverage.helpers.js';
import { saysWhatIsSo } from './said.coverage.helpers.js';

const ALL_TWELVE = [...BUILTIN_ANALYSES].sort();

describe.each([
  ['its rows', 'rows'],
  ['the name of every column', 'columns'],
  ['the names of some columns', 'some'],
] as const)('a random session, where the definition holds of a table %s', (_, told) => {
  it('is in the record as the log folds and as the session shows it, after every step of every path', async () => {
    const { looked, wrong, kinds } = await across(0, 80, holdsWhatIsShown, { told });
    expect(wrong).toEqual([]);
    expect(kinds).toEqual(ALL_TWELVE);
    expect(looked).toBeGreaterThan(1000);
  });

  it('has calculations and walks that used exactly the picks that the engines were asked with, over the columns and tables that they were asked for', async () => {
    const { looked, wrong, kinds } = await across(100, 220, usesWhatWasAsked, { told });
    expect(wrong).toEqual([]);
    expect(kinds).toEqual(ALL_TWELVE);
    expect(looked).toBeGreaterThan(100);
  });

  it('has calculations that used the picks that `why` names', async () => {
    const { looked, wrong, kinds } = await across(300, 380, agreesWithWhy, { told });
    expect(wrong).toEqual([]);
    expect(kinds).toEqual(ALL_TWELVE);
    expect(looked).toBeGreaterThan(400);
  });

  it('has picks, axes, links, charts, words and notes that used what they name, and nothing else', async () => {
    const { looked, wrong } = await across(1000, 1080, usesWhatItNames, { told });
    expect(wrong).toEqual([]);
    expect(looked).toBeGreaterThan(100);
  });

  it('has the same record before it is saved, from the saved text, and after it was opened', async () => {
    const { looked, wrong, kinds } = await across(400, 440, isTheSameSaved, { told });
    expect(wrong).toEqual([]);
    expect(kinds).toEqual(ALL_TWELVE);
    expect(looked).toBeGreaterThan(500);
  });

  it('gives the same answers from the steps on the way back alone', async () => {
    const { looked, wrong, kinds } = await across(500, 540, isEnough, { told });
    expect(wrong).toEqual([]);
    expect(kinds).toEqual(ALL_TWELVE);
    expect(looked).toBeGreaterThan(100);
  });

  it('has only sentences that are so, and one wherever something has to be said', async () => {
    const { looked, wrong } = await across(800, 880, saysWhatIsSo, { told });
    expect(wrong).toEqual([]);
    expect(looked).toBeGreaterThan(200);
  });
});
