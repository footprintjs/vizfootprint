/**
 * A STORY WITH NO NOTES IS THE STORY IT WAS. Every case is told by today's
 * `toStory` and compared, byte for byte as JSON, with the post the 5.5.0
 * `toStory` (which told no notes) made of the same log with the same options
 * (`storyWithoutNotes.fixture.json`, written by that code). The cases cover a
 * log with notes told with `notes: false`, and the same log with every note's
 * words moved onto the dashboard's own slots, so its captions still cite.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mapPollState } from '../adapter/sessionView.js';
import { toStory } from './index.js';
import { CASES } from './withoutNotes.fixture.js';

const BEFORE = JSON.parse(readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'storyWithoutNotes.fixture.json'), 'utf8')) as Record<string, unknown>;

describe('toStory — with no notes told, the 5.5.0 post byte for byte', () => {
  it('pins every case it was written with', () => {
    expect(Object.keys(BEFORE)).toEqual(Object.keys(CASES));
  });
  for (const [name, c] of Object.entries(CASES)) {
    it(name, () => {
      expect(JSON.stringify(toStory(mapPollState(c.raw), c.options))).toBe(JSON.stringify(BEFORE[name]));
    });
  }
});
