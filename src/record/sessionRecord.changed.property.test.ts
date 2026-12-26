/** A RECORD OF A LOG THAT IS READ WITH A DEFINITION THAT HAS CHANGED SINCE: it lacks a chart, a column or a table that the steps are about. Held against random sessions as in `./sessionRecord.property.test.ts`. */
import { describe, expect, it } from 'vitest';
import { across } from './across.coverage.helpers.js';
import { agreesWithWhy, holdsWhatIsShown, isEnough, isTheSameSaved } from './checks.coverage.helpers.js';
import { usesWhatItNames } from './named.coverage.helpers.js';
import { saysWhatIsSo } from './said.coverage.helpers.js';
import { lessOf, openedWith } from './sessions.coverage.helpers.js';

describe.each([
  ['a chart', (steps: number) => ({ chart: ['map', 'sheet', 'net', 'list'][steps % 4]! })],
  ['a column', () => ({ column: 'shelf' as const })],
  ['the table that code fills', () => ({ table: 'made' as const })],
] as const)('a session that was opened with a definition without %s', (_, missing) => {
  it.each([
    ['is in the record as it is shown', holdsWhatIsShown, 800],
    ['has calculations that used the picks that `why` names, or a sentence says that nobody can tell', agreesWithWhy, 200],
    ['has other steps that used what they name', usesWhatItNames, 200],
    ['has the same record from the saved text and after it was opened', isTheSameSaved, 800],
    ['gives the same answers from the steps on the way back alone', isEnough, 150],
    ['has only sentences that are so, and one wherever something has to be said', saysWhatIsSo, 300],
  ] as const)('%s', async (_, check, atLeast) => {
    const { looked, wrong } = await across(1100, 1160, async (one) => {
      const other = await openedWith(one, 'rows', lessOf(one.def, missing(one.session.log.records.length)));
      return other === undefined ? { looked: 0, wrong: [] } : check(other);
    });
    expect(wrong).toEqual([]);
    expect(looked).toBeGreaterThan(atLeast);
  });
});
