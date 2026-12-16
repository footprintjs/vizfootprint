/**
 * ROWS ABOUT THE HISTORY: going back and forward, undoing, bookmarks, named paths and saved
 * selections.
 */
import { dispatch, need, paths, pickSouth, savedBig, twoPaths, twoSteps } from './hand.js';
import type { Performance } from './measure.js';
import { openReplacingWorld } from './world.js';

/** Where the cursor is said: the time bar's own words (the step in view, named on hover), and the pill that says the past is being viewed. */
export const cursorAt = (id: string): Pick<Performance, 'drawn' | 'shows'> => ({ drawn: { [`"cursor":"${id}"`]: `In view: #${id}` }, shows: { 'time bar': [`"cursor":"${id}"`], 'path pill': [] } });

export const HISTORY_ACTS: Readonly<Record<string, Performance>> = {
  // ── the history ──
  'go-back': {
    setup: twoSteps,
    person: async (w) => void (await w.store.seek('s1')),
    givesReason: false,
    tells: ['"cursor":"s1"'],
    ...cursorAt('s1'),
    agent: (w, why) => w.agent.call('viz.fork', { fromCommitId: 's1', intent: why }),
  },
  // the same going back, to a step whose data a refresh replaced since: the agent is told why no count is judged there
  'go-back-replaced': {
    open: openReplacingWorld,
    setup: async (w) => {
      await twoSteps(w);
      await w.replaceData!();
    },
    person: async (w) => void (await w.store.seek('s1')),
    givesReason: false,
    tells: ['"cursor":"s1"', '"reason":"data-replaced"'],
    drawn: { '"cursor":"s1"': 'In view: #s1', '"reason":"data-replaced"': 'was replaced since this point' },
    shows: { 'time bar': ['"cursor":"s1"', '"reason":"data-replaced"'], 'path pill': [] },
    agent: (w, why) => w.agent.call('viz.fork', { fromCommitId: 's1', intent: why }),
  },
  'step-back': {
    setup: twoSteps,
    person: async (w) => void (await w.store.stepBack()),
    givesReason: false,
    tells: ['"cursor":"s1"'],
    ...cursorAt('s1'),
    agent: (w, why) => dispatch(w, { verb: 'fork', fromCommitId: 's1', intent: why }),
  },
  'go-forward': {
    setup: async (w) => {
      await twoSteps(w);
      await w.store.seek('s1');
    },
    person: async (w) => void (await w.store.stepForward()),
    givesReason: false,
    tells: ['"cursor":"s2"'],
    ...cursorAt('s2'),
    agent: (w, why) => w.agent.call('viz.fork', { fromCommitId: 's2', intent: why }),
  },
  'return-to-now': {
    setup: async (w) => {
      await twoSteps(w);
      await w.store.seek('s1');
    },
    person: async (w) => void (await w.store.returnToNow()),
    givesReason: false,
    tells: ['"cursor":"s2"'],
    ...cursorAt('s2'),
    agent: (w, why) => w.agent.call('viz.fork', { fromCommitId: 's2', intent: why }),
  },
  'undo': {
    setup: twoSteps,
    person: async (w) => void (await w.store.undo('s2')),
    givesReason: false,
    tells: ['"sizes"'],
    drawn: { '"sizes"': 'units (cleared)' },
    shows: { 'commit log': ['"sizes"'] },
    // the nearest: clearing the range the undone step made
    agent: (w) => dispatch(w, { verb: 'filter', viewId: 'sizes', field: 'units', range: null }),
  },
  'bring-over': {
    setup: async (w) => {
      await twoPaths(w);
      await w.store.switchPath('main');
    },
    person: async (w) => void (await w.store.bringOver('s3')),
    givesReason: false,
    tells: ['"products"', '"b"'],
    drawn: { '"b"': 'id = b' },
    shows: { 'selection chips': ['"products"', '"b"'] },
    // the nearest: selecting afresh what the step brought over selected
    agent: (w) => dispatch(w, { verb: 'select', viewId: 'products', field: 'id', value: 'b' }),
  },
  'bookmark': {
    setup: pickSouth,
    person: async (w) => void (await w.store.bookmark('first look')),
    givesReason: false,
    tells: ['first look', '"commitId":"s1"'],
    drawn: { '"commitId":"s1"': 'Bookmarked at step 1: “first look”' },
    shows: { 'time bar': ['first look', '"commitId":"s1"'] },
    agent: (w, why) => w.agent.call('viz.bookmark', { label: 'first look', intent: why }),
  },
  'bookmark-rename': {
    setup: async (w) => {
      await pickSouth(w);
      await w.store.bookmark('first look');
    },
    person: async (w) => void w.session.renameBookmark('first look', 'South only', 'user'),
    givesReason: false,
    tells: ['South only'],
    // the nearest: a second bookmark under the new name, beside the old one
    agent: (w) => w.agent.call('viz.bookmark', { label: 'South only' }),
  },
  'bookmark-describe': {
    setup: async (w) => {
      await pickSouth(w);
      await w.store.bookmark('first look');
    },
    person: async (w) => void w.session.describeBookmark('first look', 'three of the six orders', 'user'),
    givesReason: false,
    tells: ['three of the six orders'],
    missing: 'no tool writes a bookmark\'s description (viz.bookmark takes a label)',
  },
  'bookmark-forget': {
    setup: async (w) => {
      await pickSouth(w);
      await w.store.bookmark('first look');
    },
    person: async (w) => void w.session.forgetBookmark('first look', 'user'),
    givesReason: false,
    tells: ['first look'],
    missing: 'no tool forgets a bookmark',
  },

  // ── named paths ──
  'new-path': {
    setup: twoSteps,
    person: async (w) => void (await w.store.newPathAt('s1', 'another try')),
    givesReason: false,
    tells: ['another try', '"s1"'],
    shows: { 'path pill': ['another try'] },
    agent: (w) => paths(w, { action: 'new', commitId: 's1', name: 'another try' }),
  },
  'switch-path': {
    setup: twoPaths,
    person: async (w) => void (await w.store.switchPath('main')),
    givesReason: false,
    tells: ['"current":"main"'],
    drawn: { '"current":"main"': '⎇main' },
    shows: { 'path pill': ['"current":"main"'] },
    agent: (w) => paths(w, { action: 'switch', name: 'main' }),
  },
  'rename-path': {
    setup: pickSouth,
    person: async (w) => void (await w.store.renamePath('main', 'trunk')),
    givesReason: false,
    tells: ['trunk'],
    shows: { 'path pill': ['trunk'] },
    agent: (w) => paths(w, { action: 'rename', name: 'main', newName: 'trunk' }),
  },
  'archive-path': {
    setup: twoPaths,
    person: async (w) => void (await w.store.archivePath('main')),
    givesReason: false,
    tells: ['"archived":1'],
    drawn: { '"archived":1': '🗄 main' },
    shows: { 'branch map': ['"archived":1'] },
    agent: (w) => paths(w, { action: 'archive', name: 'main' }),
  },
  'restore-path': {
    setup: async (w) => {
      await twoPaths(w);
      await w.store.archivePath('main');
    },
    person: async (w) => void (await w.store.restorePath('main')),
    givesReason: false,
    tells: ['"archived":0'],
    drawn: { '"archived":0': '⎇ main' },
    shows: { 'branch map': ['"archived":0'] },
    agent: (w) => paths(w, { action: 'restore', name: 'main' }),
  },
  'discard': {
    setup: twoSteps,
    person: async (w) => void (await w.store.discardFromHere('s1')),
    givesReason: false,
    tells: ['"tip":"s1"'],
    drawn: { '"tip":"s1"': '#s1 region = South · the South · now' },
    shows: { 'time bar': ['"tip":"s1"'] },
    agent: (w) => paths(w, { action: 'discard', commitId: 's1' }),
  },
  'adopt-path': {
    setup: async (w) => {
      await twoPaths(w);
      await w.store.switchPath('main');
    },
    person: async (w) => void (await w.store.adoptPath('coffee')),
    givesReason: false,
    tells: ['"products"', '"b"'],
    drawn: { '"b"': 'id = b' },
    shows: { 'selection chips': ['"products"', '"b"'] },
    agent: (w) => paths(w, { action: 'adopt', name: 'coffee' }),
  },

  // ── saved selections ──
  'save-selection': {
    setup: twoSteps,
    person: async (w) => void (await w.store.saveSelection('big in the South')),
    givesReason: false,
    tells: ['big in the South'],
    missing: 'no tool writes the saved-selection store',
  },
  'rename-saved': {
    setup: savedBig,
    person: async (w) => void (await w.store.renameSaved(need(w.store.getState().saved[0], 'saved selection').id, 'the big Southern orders')),
    givesReason: false,
    tells: ['the big Southern orders'],
    missing: 'no tool writes the saved-selection store',
  },
  'apply-saved': {
    setup: async (w) => {
      await savedBig(w);
      await w.store.clearAll();
    },
    person: async (w) => void (await w.store.applySaved(need(w.store.getState().saved[0], 'saved selection').id)),
    givesReason: false,
    tells: ['"regions"', '"South"', '"sizes"'],
    shows: { 'selection chips': ['"regions"', '"South"', '"sizes"'] },
    // no tool names a saved selection; the two selections it holds are two plain calls
    agent: async (w, why) => {
      await dispatch(w, { verb: 'select', viewId: 'regions', field: 'region', value: 'South', intent: why });
      await dispatch(w, { verb: 'filter', viewId: 'sizes', field: 'units', range: [20, 40], intent: why });
    },
  },
  'forget-saved': {
    setup: savedBig,
    person: async (w) => void w.session.forgetSaved('big in the South'),
    givesReason: false,
    tells: ['big in the South'],
    missing: 'no tool writes the saved-selection store',
  },
};
