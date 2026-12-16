/**
 * ROWS ABOUT A PERSON'S OWN LINKED WORDS: a person ties words of a note to a commit by typing
 * `[words](#s1)`, and asks the record to check a number those words state (or takes that check
 * off). The person's hand is on the real note cell, typing and ticking, and its Save goes to the
 * store's describe, as a host wires it. The agent writes the same record through `viz.dispatch`.
 */
import { createElement } from 'react';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { NoteCell, linkablesOf, mentionWorldOf } from '../../ui/src/index.js';
import { dispatch, need, twoSteps } from './hand.js';
import type { Performance } from './measure.js';
import type { World } from './world.js';

/** The words: "3 orders" cites the first step, s1, where the South's three orders are selected. */
const TEXT = '3 orders came from the South.';
const LINK = { span: [0, 8], commit: 's1' } as const;
const CLAIM = { measure: 'rows', value: 3 } as const;

/** Mount note n1 (fresh when there is none) wired to the store, do `hand` in it, Save, and wait for the store's answer. */
async function inCell(world: World, hand: (cell: HTMLElement) => void): Promise<void> {
  const state = world.store.getState();
  const note = state.notes?.find((n) => n.id === 'n1');
  const saves: Promise<unknown>[] = [];
  const { container } = render(
    createElement(NoteCell, {
      note: note ?? { id: 'n1', prose: [], proposals: [] },
      fresh: note === undefined,
      world: mentionWorldOf(state),
      linkables: linkablesOf(state),
      by: 'the analyst',
      onDescribe: (id: string, slot: 'title' | 'caption', record: Readonly<Record<string, unknown>> | null) => {
        const saved = world.store.describe(`note:${id}`, slot, record);
        saves.push(saved);
        return saved;
      },
    }),
  );
  if (note !== undefined) fireEvent.click(need(container.querySelector<HTMLElement>('[aria-label="edit note n1"]'), 'the edit button'));
  hand(container);
  fireEvent.submit(need(container.querySelector('form'), 'the note editor'));
  await waitFor(() => need(saves[0], 'a save'));
  await Promise.all(saves);
  cleanup();
}
const box = (cell: HTMLElement): HTMLInputElement => need(cell.querySelector<HTMLInputElement>('.vzf-note-checks input[type="checkbox"]'), 'the "check this number" box');

/** Two steps, then the person's note whose words "3 orders" cite s1, with or without the check. */
const linkedNote = (claim: boolean) => async (world: World): Promise<void> => {
  await twoSteps(world);
  await world.store.describe('note:n1', 'caption', { text: TEXT, author: { kind: 'human', by: 'the analyst' }, refs: [{ ...LINK, ...(claim ? { claim: CLAIM } : {}) }] });
};
/** The agent's describe of the same note, its refs as given. */
const agentNote = (world: World, why: string | undefined, refs: readonly Record<string, unknown>[]) => dispatch(world, { verb: 'describe', viewId: 'note:n1', slot: 'caption', record: { text: TEXT, author: { kind: 'agent' }, basis: {}, refs }, intent: why });

export const LINK_ACTS: Readonly<Record<string, Performance>> = {
  'link-words': {
    setup: twoSteps,
    person: (w) => inCell(w, (cell) => void fireEvent.change(need(cell.querySelector('textarea'), 'the note words'), { target: { value: '[3 orders](#s1) came from the South.' } })),
    givesReason: true,
    tells: ['n1', '3 orders came from the South.'],
    shows: { 'note n1': ['n1', '3 orders came from the South.'] },
    // the person's ref names the commit as the cell's mention world does, so the agent's carries the same words
    agent: (w, why) => agentNote(w, why, [{ ...LINK, label: need(mentionWorldOf(w.store.getState()).commits.get('s1'), 'the label of s1') }]),
  },
  'check-number': {
    setup: linkedNote(false),
    person: (w) => inCell(w, (cell) => void fireEvent.click(box(cell))),
    givesReason: true,
    tells: ['n1', '"claim"'],
    drawn: { '"claim"': 'holds at #s1' },
    shows: { 'note n1': ['"claim"'] },
    agent: (w, why) => agentNote(w, why, [{ ...LINK, claim: CLAIM }]),
  },
  'uncheck-number': {
    setup: linkedNote(true),
    person: (w) => inCell(w, (cell) => void fireEvent.click(box(cell))),
    givesReason: true,
    tells: ['n1'],
    // taking the check off takes the phrase's status away: the note changes and says nothing new, and the commit log says the act
    shows: { 'note n1': [], 'commit log': ['n1'] },
    agent: (w, why) => agentNote(w, why, [LINK]),
  },
};
