/**
 * Who wrote a note, in words: the cell's two tags and the story's one line read
 * the same words, and a byline never invents a name the record does not hold.
 */
import { describe, expect, it } from 'vitest';
import { analystTag, modelTag, noteAuthorName, noteByline, sameAuthor, slotsByline } from './index.js';
import type { NoteAuthor } from './index.js';

describe('noteByline', () => {
  it('preserves bare callback aliases and ignores empty labels', () => {
    const authors: NoteAuthor[] = [{ kind: 'agent' }, { kind: 'agent' }];
    expect(authors.map(analystTag)).toEqual(['by the analyst', 'by the analyst']);
    expect(authors.map(noteByline)).toEqual(['by the analyst', 'by the analyst']);
    expect(authors.map(noteAuthorName)).toEqual(['the analyst', 'the analyst']);
    expect(noteByline(authors[0]!, '    ')).toBe('by the analyst');
  });
  it('uses an explicit assistant name without dropping model attribution or relabelling the human editor', () => {
    const agent = { kind: 'agent' as const, model: 'm' };
    expect(noteByline(agent, 'Guide')).toBe('by Guide, model m');
    expect(slotsByline({ kind: 'human', by: 'Reader' }, agent, 'Guide')).toBe('title by Reader; words by Guide (model m)');
  });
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

describe('slotsByline and sameAuthor', () => {
  it('a note whose title and words have different authors says each; authors are the same by kind, name and model', () => {
    expect(slotsByline({ kind: 'human', by: 'Ada' }, { kind: 'agent', model: 'm-1' })).toBe('title by Ada; words by the analyst (model m-1)');
    expect([sameAuthor({ kind: 'human', by: 'A' }, { kind: 'human', by: 'A' }), sameAuthor({ kind: 'human', by: 'A' }, { kind: 'human' }), sameAuthor({ kind: 'agent', model: 'x' }, { kind: 'agent', model: 'y' }), sameAuthor({ kind: 'agent' }, { kind: 'humanEdited' })]).toEqual([true, false, false, false]);
  });
});
