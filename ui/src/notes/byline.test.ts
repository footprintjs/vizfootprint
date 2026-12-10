/**
 * Who wrote a note, in words: the cell's two tags and the story's one line read
 * the same words, and a byline never invents a name the record does not hold.
 */
import { describe, expect, it } from 'vitest';
import { analystTag, modelTag, noteAuthorName, noteByline } from './index.js';
import type { NoteAuthor } from './index.js';

describe('noteByline', () => {
  it.each<[NoteAuthor, string]>([
    [{ kind: 'human', by: 'Ada' }, 'by Ada'],
    [{ kind: 'human' }, 'by a person'],
    [{ kind: 'human', by: 'Ada', model: 'm-1' }, 'by Ada, model m-1'],
    [{ kind: 'agent' }, 'by the analyst'],
    [{ kind: 'agent', model: 'm-1' }, 'by the analyst, model m-1'],
    [{ kind: 'agent', by: 'ignored', model: 'm-1' }, 'by the analyst, model m-1'],
    [{ kind: 'humanEdited' }, "the analyst's words, edited"],
    [{ kind: 'humanEdited', by: 'Ada', model: 'm-1' }, "the analyst's words, edited by Ada, model m-1"],
    [{ kind: 'derived' }, 'derived by the library'],
  ])('%o → %s', (author, words) => {
    expect(noteByline(author)).toBe(words);
  });

  it('the cell’s tags are the same words, in parts', () => {
    expect(analystTag({ kind: 'agent' })).toBe('by the analyst');
    expect(analystTag({ kind: 'humanEdited' })).toBe("the analyst's words, edited");
    expect(analystTag({ kind: 'human' })).toBeUndefined();
    expect(analystTag({ kind: 'derived' })).toBeUndefined();
    expect(modelTag({ kind: 'agent', model: 'm-1' })).toBe('model m-1');
    expect(modelTag({ kind: 'agent' })).toBeUndefined();
  });
});

describe('noteAuthorName', () => {
  it.each<[NoteAuthor, string]>([
    [{ kind: 'human', by: 'Sam' }, 'Sam'],
    [{ kind: 'human' }, 'a person'],
    [{ kind: 'human', by: 'Sam', model: 'm-1' }, 'Sam (model m-1)'],
    [{ kind: 'agent' }, 'the analyst'],
    [{ kind: 'agent', by: 'ignored', model: 'm-1' }, 'the analyst (model m-1)'],
    [{ kind: 'humanEdited' }, 'the analyst, edited'],
    [{ kind: 'humanEdited', by: 'Ada', model: 'm-1' }, 'the analyst (model m-1), edited by Ada'],
    [{ kind: 'derived' }, 'the library'],
  ])('%o → %s', (author, name) => {
    expect(noteAuthorName(author)).toBe(name);
  });
});
