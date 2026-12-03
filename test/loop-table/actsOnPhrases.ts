/**
 * ROWS ABOUT A CITED PHRASE: the words of a note are their own link. The person's hand is on
 * the real note cell, mounted over the store's state and wired the way a host wires it
 * (`onSeek` → the store's seek, `onPoint` → counted, as a chart's hover is).
 */
import { createElement } from 'react';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { NoteCell, linkablesOf, mentionWorldOf } from '../../ui/src/index.js';
import { cursorAt } from './actsOnHistory.js';
import { need, twoSteps } from './hand.js';
import type { Performance } from './measure.js';
import type { World } from './world.js';

/** The note's words: "the South" cites the first step, s1. */
const WORDS = 'Orders from the South are the big ones.';

/** Two steps, then a note whose phrase cites the first: the cursor stands at the note's own commit. */
const citedNote = async (world: World): Promise<void> => {
  await twoSteps(world);
  await world.store.describe('note:n1', 'caption', { text: WORDS, author: { kind: 'human', by: 'the analyst' }, refs: [{ span: [12, 21], commit: 's1', label: 'the South' }] });
};

/** Mount the note as a host does, act on its phrase, and say how many times the host was told the pointer was on it. */
async function onPhrase(world: World, gesture: (phrase: HTMLElement) => void): Promise<number> {
  const state = world.store.getState();
  const note = need(state.notes?.find((n) => n.id === 'n1'), 'note n1');
  let pointed = 0;
  const seeks: Promise<unknown>[] = [];
  const { container } = render(
    createElement(NoteCell, {
      note,
      world: mentionWorldOf(state),
      linkables: linkablesOf(state),
      onDescribe: async () => ({ ok: true as const }),
      onSeek: (commitId: string) => void seeks.push(world.store.seek(commitId)),
      onPoint: () => void (pointed += 1),
      cursor: state.cursor,
    }),
  );
  gesture(need(container.querySelector<HTMLElement>('button.vzf-phrase[data-ref-commit="s1"]'), 'the cited phrase'));
  await Promise.all(seeks);
  cleanup();
  return pointed;
}

export const PHRASE_ACTS: Readonly<Record<string, Performance>> = {
  'phrase-seek': {
    setup: citedNote,
    person: async (w) => void (await onPhrase(w, (phrase) => fireEvent.click(phrase))),
    givesReason: false,
    tells: ['"cursor":"s1"'],
    ...cursorAt('s1'),
    agent: (w, why) => w.agent.call('viz.fork', { fromCommitId: 's1', intent: why }),
  },
  'point-phrase': {
    setup: citedNote,
    person: async (w) => {
      const told = await onPhrase(w, (phrase) => {
        fireEvent.pointerEnter(phrase);
        fireEvent.focus(phrase);
        fireEvent.blur(phrase);
        fireEvent.pointerLeave(phrase);
      });
      return `a pointer and the focus on a cited phrase: the host is told ${String(told)} times, and nothing seeks`;
    },
    givesReason: false,
    tells: ['point'],
    missing: 'pointing is not an act a tool can make',
  },
};
