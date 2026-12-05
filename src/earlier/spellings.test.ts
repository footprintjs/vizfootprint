/**
 * Case                                  | 4.0.1 and after the move
 * hash, inline, revision, answer, offer | only the reader of that spelling recognises it
 * uppercase, length, padding, junk      | each reader applies its own original bounds
 * current names, opaque or absent value | no reader identifies an earlier spelling
 */
import { describe, expect, it } from 'vitest';
import { isEarlierAnswerName } from '../agent/answerName.js';
import { isEarlierRevision } from '../def/revision.js';
import { isEarlierOfferStamp } from '../session/offers.js';
import { compareSourceVersions } from '../source/index.js';

const cases = [
  ['hash:1234abef', 'source'], ['hash:DEadBEEF', 'source'], ['hash:deadbee', undefined],
  ['hash:deadbeef0', undefined], ['hash:deadbeef\n', undefined],
  ['inline:0-deadbeef', 'source'], ['inline:12345678901234567-deadbeef', 'source'],
  ['inline:00-deadbeef', undefined], ['inline:1-DEADBEEF', undefined],
  ['a-1-deadbeef', 'answer'], ['a-9999999999999999-deadbeef', 'answer'],
  ['a-10000000000000000-deadbeef', undefined], ['a-0-deadbeef', undefined],
  ['a-01-deadbeef', undefined], ['a-1-DEADBEEF', undefined],
  ['r-deadbeef', 'revision'], ['r-DEADBEEF', undefined], ['r-deadbeef0', undefined],
  ['r-deadbeef-0000-0000-0000-123456789abc', undefined],
  ['o-deadbeef', 'offer'], ['o-DEADBEEF', undefined], ['o-deadbeef\n', undefined],
  ['o-root', undefined], ['o-s1', undefined], ['o-id:"o-deadbeef"', undefined],
  ['r-sha256:' + 'a'.repeat(64), undefined], ['a-sha256:' + 'a'.repeat(64), undefined],
  ['inline-sha256:' + 'a'.repeat(64), undefined], ['data-sha256:' + 'a'.repeat(64), undefined],
  ['"hash:deadbeef"', undefined], [null, undefined], [undefined, undefined],
] as const;

describe('the same input at the four readers of 3.x spellings', () => {
  it.each(cases)('%j belongs to %s', (input, kind) => {
    expect(isEarlierRevision(input)).toBe(kind === 'revision');
    expect(isEarlierAnswerName(input)).toBe(kind === 'answer');
    expect(isEarlierOfferStamp(input)).toBe(kind === 'offer');
    expect(compareSourceVersions(input, input)).toBe(kind === 'source' ? 'not-judged' : 'same');
  });
});
