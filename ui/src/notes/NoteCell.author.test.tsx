// @vitest-environment jsdom
/**
 * WHO DECIDED, IN WORDS — a note says the model its record names, beside who
 * wrote it, as text a screen reader reads (never by colour alone).
 *
 * | the caption's author                    | tags                                          |
 * |-----------------------------------------|-----------------------------------------------|
 * | the analyst, model named                | `by the analyst` · `model m-7`                |
 * | the analyst, no model                   | `by the analyst`                              |
 * | a person's edit of the analyst's words  | `the analyst's words, edited` · `model m-7`   |
 * | a person                                | none                                          |
 * | a person whose record names a model     | `model m-7` (the record holds one: it is said)|
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { NoteCell } from './index.js';
import type { NoteView, ProseStatusView } from '../adapter/types.js';

afterEach(cleanup);

const WORLD = { commits: new Map<string, string>(), bookmarks: new Map<string, string>(), saved: new Map<string, string>() };

const noteBy = (author: ProseStatusView['author']): NoteView => ({
  id: 'n1',
  prose: [{ slot: 'caption', text: 'Formal leads.', status: 'current', changed: [], author, levels: [] }],
  proposals: [],
});

const tagsOf = (author: ProseStatusView['author']): string[] => {
  const { container } = render(<NoteCell note={noteBy(author)} world={WORLD} linkables={[]} onDescribe={vi.fn()} readOnly />);
  return [...container.querySelectorAll('.vzf-note-tag')].map((t) => t.textContent ?? '');
};

describe('NoteCell — the author and the model, in words', () => {
  it.each([
    [{ kind: 'agent', model: 'm-7' }, ['by the analyst', 'model m-7']],
    [{ kind: 'agent' }, ['by the analyst']],
    [{ kind: 'humanEdited', by: 'Ada', model: 'm-7' }, ["the analyst's words, edited", 'model m-7']],
    [{ kind: 'human', by: 'Ada' }, []],
    [{ kind: 'human', model: 'm-7' }, ['model m-7']],
  ] as const)('%o → %o', (author, tags) => {
    expect(tagsOf(author)).toEqual(tags);
  });

  it('the model line is its own element, so a host can find it', () => {
    const { container } = render(<NoteCell note={noteBy({ kind: 'agent', model: 'm-7' })} world={WORLD} linkables={[]} onDescribe={vi.fn()} />);
    expect(container.querySelector('[data-vzf="note-model"]')!.textContent).toBe('model m-7');
  });
});
