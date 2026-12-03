/**
 * ROWS ABOUT THE HISTORY: going back and forward, undoing, bookmarks, named paths and saved
 * selections.
 */
import { dispatch, need, paths, pickSouth, savedBig, twoPaths, twoSteps } from './hand.js';
import type { Performance } from './measure.js';

export const HISTORY_ACTS: Readonly<Record<string, Performance>> = {
  // ── the history ──
  'go-back': {
    setup: twoSteps,
    person: async (w) => void (await w.store.seek('s1')),
    givesReason: false,
    tells: ['"cursor":"s1"'],
    agent: (w, why) => w.agent.call('viz.fork', { fromCommitId: 's1', intent: why }),
  },
  'step-back': {
    setup: twoSteps,
    person: async (w) => void (await w.store.stepBack()),
    givesReason: false,
    tells: ['"cursor":"s1"'],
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
    agent: (w, why) => w.agent.call('viz.fork', { fromCommitId: 's2', intent: why }),
  },
  'undo': {
    setup: twoSteps,
    person: async (w) => void (await w.store.undo('s2')),
    givesReason: false,
    tells: ['"sizes"'],
  },
  'bring-over': {
    setup: async (w) => {
      await twoPaths(w);
      await w.store.switchPath('main');
    },
    person: async (w) => void (await w.store.bringOver('s3')),
    givesReason: false,
    tells: ['"products"', '"b"'],
  },
  'bookmark': {
    setup: pickSouth,
    person: async (w) => void (await w.store.bookmark('first look')),
    givesReason: false,
    tells: ['first look', '"commitId":"s1"'],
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
  },
  'bookmark-describe': {
    setup: async (w) => {
      await pickSouth(w);
      await w.store.bookmark('first look');
    },
    person: async (w) => void w.session.describeBookmark('first look', 'three of the six orders', 'user'),
    givesReason: false,
    tells: ['three of the six orders'],
  },
  'bookmark-forget': {
    setup: async (w) => {
      await pickSouth(w);
      await w.store.bookmark('first look');
    },
    person: async (w) => void w.session.forgetBookmark('first look', 'user'),
    givesReason: false,
    tells: ['first look'],
  },

  // ── named paths ──
  'new-path': {
    setup: twoSteps,
    person: async (w) => void (await w.store.newPathAt('s1', 'another try')),
    givesReason: false,
    tells: ['another try', '"s1"'],
    agent: (w) => paths(w, { action: 'new', commitId: 's1', name: 'another try' }),
  },
  'switch-path': {
    setup: twoPaths,
    person: async (w) => void (await w.store.switchPath('main')),
    givesReason: false,
    tells: ['"current":"main"'],
    agent: (w) => paths(w, { action: 'switch', name: 'main' }),
  },
  'rename-path': {
    setup: pickSouth,
    person: async (w) => void (await w.store.renamePath('main', 'trunk')),
    givesReason: false,
    tells: ['trunk'],
    agent: (w) => paths(w, { action: 'rename', name: 'main', newName: 'trunk' }),
  },
  'archive-path': {
    setup: twoPaths,
    person: async (w) => void (await w.store.archivePath('main')),
    givesReason: false,
    tells: ['"archived":1'],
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
    agent: (w) => paths(w, { action: 'restore', name: 'main' }),
  },
  'discard': {
    setup: twoSteps,
    person: async (w) => void (await w.store.discardFromHere('s1')),
    givesReason: false,
    tells: ['"tip":"s1"'],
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
    agent: (w) => paths(w, { action: 'adopt', name: 'coffee' }),
  },

  // ── saved selections ──
  'save-selection': {
    setup: twoSteps,
    person: async (w) => void (await w.store.saveSelection('big in the South')),
    givesReason: false,
    tells: ['big in the South'],
  },
  'rename-saved': {
    setup: savedBig,
    person: async (w) => void (await w.store.renameSaved(need(w.store.getState().saved[0], 'saved selection').id, 'the big Southern orders')),
    givesReason: false,
    tells: ['the big Southern orders'],
  },
  'apply-saved': {
    setup: async (w) => {
      await savedBig(w);
      await w.store.clearAll();
    },
    person: async (w) => void (await w.store.applySaved(need(w.store.getState().saved[0], 'saved selection').id)),
    givesReason: false,
    tells: ['"regions"', '"South"', '"sizes"'],
  },
  'forget-saved': {
    setup: savedBig,
    person: async (w) => void w.session.forgetSaved('big in the South'),
    givesReason: false,
    tells: ['big in the South'],
  },
};
