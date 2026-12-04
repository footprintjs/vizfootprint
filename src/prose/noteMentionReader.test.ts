/**
 * Case                              | Before                       | After
 * Draft name at the end of a line   | Trial match over its suffix   | Skip the unfinished name
 * Unicode, known and unknown names  | Typed order and UTF-16 spans  | Same words, order and offsets
 * A later line or typed-link target | Reads its own closing bracket | Same target and rendered span
 */
import { describe, expect, it, vi } from 'vitest';
import { mentionsToRefs, readLinks } from './index.js';

const world = {
  commits: new Map([['s1', 'first']]),
  saved: new Map([['冬 🌱', 'p1']]),
  bookmarks: new Map(),
};

describe('reading mentions in a note', () => {
  it('skips the full mention match for an unfinished name and still reads the reference beside it', () => {
    const note = 'Notes: @[draft for #s1\nNow see @[冬 🌱]';
    const open = note.indexOf('@');
    const exec = RegExp.prototype.exec;
    let triedUnclosed = false;
    const spy = vi.spyOn(RegExp.prototype, 'exec').mockImplementation(function (this: RegExp, input) {
      if (input === note && this.sticky && this.lastIndex === open) triedUnclosed = true;
      return exec.call(this, input);
    });
    try {
      expect(readLinks(note).pieces.map(piece => piece.mention)).toEqual(['#s1', '@[冬 🌱]']);
      expect(mentionsToRefs(note, world).refs.map(ref => ref.commit ?? ref.saved)).toEqual(['s1', 'p1']);
    } finally {
      spy.mockRestore();
    }
    expect(triedUnclosed).toBe(false);
  });

  it.each([
    ['editor', (note: string) => readLinks(note).pieces.length],
    ['references', (note: string) => mentionsToRefs(note, world).refs.length],
  ] as const)('%s checks a line once across complete names and a final draft', (_, read) => {
    const note = '@[冬 🌱] beside @[冬 🌱]; pending @[choice';
    const lastIndexOf = String.prototype.lastIndexOf;
    let searchedUnits = 0;
    const spy = vi.spyOn(String.prototype, 'lastIndexOf').mockImplementation(function (this: string, search, position) {
      if (search === ']') searchedUnits += this.length;
      return lastIndexOf.call(this, search, position);
    });
    let mentions: number;
    try {
      mentions = read(note);
    } finally {
      spy.mockRestore();
    }
    expect(mentions).toBe(2);
    expect(searchedUnits).toBeGreaterThan(0);
    expect(searchedUnits).toBeLessThanOrEqual(note.length);
  });

  it('retains ordered UTF-16 spans and unresolved words across complete and unfinished lines', () => {
    const note = '🪶 @[冬 🌱] #s1 @lost\n@[edit\n@[冬 🌱]';
    expect(mentionsToRefs(note, world)).toEqual({
      refs: [
        { span: [3, 10], saved: 'p1', label: '冬 🌱' },
        { span: [11, 14], commit: 's1', label: 'first' },
        { span: [28, 35], saved: 'p1', label: '冬 🌱' },
      ],
      unresolved: [{ mention: '@lost', span: [15, 20], sentence: '@lost is neither a saved selection nor a bookmark' }],
    });
    expect(readLinks(note)).toEqual({
      text: note,
      pieces: [
        { form: 'mention', mention: '@[冬 🌱]', at: 3, span: [3, 10] },
        { form: 'mention', mention: '#s1', at: 11, span: [11, 14] },
        { form: 'mention', mention: '@lost', at: 15, span: [15, 20] },
        { form: 'mention', mention: '@[冬 🌱]', at: 28, span: [28, 35] },
      ],
    });
  });

  it('uses the same name boundary for a link target and a following draft on that line', () => {
    const note = '[🌱](@[冬 🌱]) @[editing #s1';
    expect(readLinks(note)).toEqual({
      text: '🌱 @[editing #s1',
      pieces: [
        { form: 'link', mention: '@[冬 🌱]', at: 5, span: [0, 2] },
        { form: 'mention', mention: '#s1', at: 24, span: [13, 16] },
      ],
    });
  });
});
