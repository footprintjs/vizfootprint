/**
 * The posts a story WITHOUT notes is pinned against: each case is a log and the
 * options it is told with, and `storyWithoutNotes.fixture.json` holds the post
 * the 5.5.0 `toStory` (which told no notes) made of each, byte for byte.
 */
import type { RawPollState } from '../adapter/sessionView.js';
import type { StoryOptions } from './toStory.js';
import { NOTES_RAW } from './notes.fixture.js';

/** The notes log with every note's words moved onto the dashboard's own slots: the same captions and refs, and no note at all. */
const asDashboard: RawPollState = {
  ...NOTES_RAW,
  records: NOTES_RAW.records.map((r) => (r.viewId.startsWith('prose:note:') ? { ...r, viewId: 'prose:dashboard' } : r)),
};

const FULL: StoryOptions = { declared: { title: 'Desk', caption: 'Every category.' }, date: '2026-09-02', author: 'the desk', figure: (b) => `<svg data-at="${b.at}"></svg>` };

export const CASES: Readonly<Record<string, { readonly raw: RawPollState; readonly options: StoryOptions }>> = {
  'notes turned off': { raw: NOTES_RAW, options: { notes: false } },
  'notes turned off, every option': { raw: NOTES_RAW, options: { ...FULL, notes: false } },
  'no note, dashboard words that cite': { raw: asDashboard, options: {} },
  'no note, every option': { raw: asDashboard, options: FULL },
  'no note, the side path': { raw: asDashboard, options: { path: 'side' } },
};
