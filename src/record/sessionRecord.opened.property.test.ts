/**
 * A RECORD OF A LOG THAT WAS SAVED AND OPENED, held against random sessions as in `./sessionRecord.property.test.ts`: as it was, with
 * steps that no session counts, and as an older version saved it. For a page that has changed since, see `./sessionRecord.changed.property.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { across } from './across.coverage.helpers.js';
import { agreesWithWhy, holdsWhatIsShown, isEnough, isTheSameSaved, usesWhatWasAsked } from './checks.coverage.helpers.js';
import { usesWhatItNames } from './named.coverage.helpers.js';
import { saysWhatIsSo } from './said.coverage.helpers.js';
import { asOlder } from './sessions.coverage.helpers.js';

describe('a session that was opened and goes on', () => {
  it.each([5, 12, 20])('is in the record as it is shown, but for what it says itself that it lost: opened after %i steps', async (openedAt) => {
    for (const check of [holdsWhatIsShown, usesWhatWasAsked, agreesWithWhy, usesWhatItNames, saysWhatIsSo]) {
      const { looked, wrong } = await across(600, 650, check, { openedAt });
      expect(wrong).toEqual([]);
      expect(looked).toBeGreaterThan(30);
    }
  });
});

describe('a session that was opened from a log with picks and clears that no session counts, and goes on', () => {
  it.each([
    ['is in the record as it is shown', holdsWhatIsShown, 1000],
    ['has calculations that used the picks that the engines were asked with', usesWhatWasAsked, 60],
    ['has calculations that used the picks that `why` names', agreesWithWhy, 300],
    ['has other steps that used what they name', usesWhatItNames, 60],
    ['has the same record from the saved text and after it was opened', isTheSameSaved, 1000],
    ['has only sentences that are so', saysWhatIsSo, 300],
  ] as const)('%s', async (_, check, atLeast) => {
    const { looked, wrong } = await across(900, 975, check, { openedAt: 15, uncounted: true });
    expect(wrong).toEqual([]);
    expect(looked).toBeGreaterThan(atLeast);
  });
});

describe('a session as a version before 11.8.0 saved it', () => {
  it.each([
    ['is in the record as it is shown, but for the columns that older code made', holdsWhatIsShown, 1000],
    ['has calculations that used the picks that the engines were asked with, and a sentence where a column may be a later one', usesWhatWasAsked, 60],
    ['has calculations that used the picks that `why` names', agreesWithWhy, 300],
    ['has other steps that used what they name, or a sentence where older code may have made it', usesWhatItNames, 100],
    ['has the same record from the saved text and after it was opened', isTheSameSaved, 1000],
    ['gives the same answers from the steps on the way back alone, where nothing on it is marked', isEnough, 100],
    ['has only sentences that are so', saysWhatIsSo, 300],
  ] as const)('%s', async (_, check, atLeast) => {
    const { looked, wrong } = await across(700, 780, async (one) => check(await asOlder(one)));
    expect(wrong).toEqual([]);
    expect(looked).toBeGreaterThan(atLeast);
  });
});
