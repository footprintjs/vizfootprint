/**
 * PROPERTY: the two round-trip laws of typed links, seeded (a failing seed is
 * run again by its number).
 *
 *   1. For stored text + refs the door accepts: when `unparseLinks` opens the
 *      record, `parseLinks` of what it wrote gives back the same text and the
 *      same refs (spans and targets, in span order) except the ones it hands
 *      back as dropped, and no other link: a word the record leaves unlinked
 *      never becomes a link by itself, and every link names something here,
 *      so the save path accepts the record (the prose door judges it as it
 *      would a save). It drops exactly the refs whose target no typed name
 *      reaches here (judged from the drawn world, not by the writer's own
 *      rule), and every ref is either given back or dropped. Where it
 *      refuses, it writes nothing. The texts are drawn from the characters
 *      the notation treats specially (brackets, parentheses, backslashes,
 *      `#`, `@`, both line breaks, the escapes), mention-shaped words that
 *      resolve and that do not, emoji and combining marks; the refs from
 *      targets the world holds by a typed name, and ones it does not (a
 *      commit and a bookmark it does not hold, a bookmark named `a]b`).
 *   2. For any typed text whose links all resolve: the record opens, drops
 *      nothing, gives back the same text and refs, and the typed text it
 *      opens as is stable after one pass. A word the person kept plain with
 *      an escape (`\#1`) opens escaped again.
 *   3. A stored record with no refs always opens, whatever its words, drops
 *      nothing, and saves unchanged as the same words with no link: nothing a
 *      person could edit before typed links is locked now.
 * The cell's half of "a note that opens can be saved unchanged" (labels and
 * checks kept) is `ui/src/notes/linkMarks.property.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { parseLinks, unparseLinks, validateProseRecord } from './index.js';
import type { MentionWorld, ProseRef } from './index.js';

const WORLD: MentionWorld = {
  commits: new Map([['s1', 'one'], ['s2', 'two']]),
  bookmarks: new Map([['Start', 'b1'], ['a b', 'b2'], ['a]b', 'b3']]),
  saved: new Map([['coastal', 'p1']]),
};

/** mulberry32: a small seeded generator. */
function seeded(seed: number): (n: number) => number {
  let a = seed >>> 0;
  return (n) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
  };
}

const PIECES = ['a', 'b', ' ', '3', '1,204', '[', ']', '(', ')', '\\', '\\[', '#', '@', 'x#', '\n', '😀', 'e\u0301', '.', '#s1', '@Start', '@[a b]', '@coastal', '@a\\', '\\\\', '#1', '@team', '@[no one]', '\\#', '\\@', '\\#s1', '\\@coastal', '\r', '#s9', '@[a]b]', '@Gone'];
const TARGETS: readonly Omit<ProseRef, 'span'>[] = [{ commit: 's1' }, { commit: 's2' }, { bookmark: 'b1' }, { bookmark: 'b2' }, { saved: 'p1' }, { commit: 's9' }, { bookmark: 'b9' }, { bookmark: 'b3' }];
/** The targets of TARGETS no typed name reaches in WORLD: a commit and a bookmark it does not hold, and `a]b`, a name the brackets cannot carry. */
const UNREACHED = new Set(['commit:s9', 'bookmark:b9', 'bookmark:b3']);
const unreached = (ref: ProseRef): boolean => UNREACHED.has(ref.commit !== undefined ? `commit:${ref.commit}` : `bookmark:${ref.bookmark}`);
const TYPED = [...PIECES, '[3 orders](#s1)', '[a\\]b](@[Start])', '[w](@coastal)', '[x](#s2)', '[](#s1)', '[a', '](#s1)'];
const SEEDS = Array.from({ length: 400 }, (_, i) => i + 1);

const bare = (ref: ProseRef): Omit<ProseRef, 'label'> => ({ span: ref.span, ...(ref.commit !== undefined ? { commit: ref.commit } : {}), ...(ref.bookmark !== undefined ? { bookmark: ref.bookmark } : {}), ...(ref.saved !== undefined ? { saved: ref.saved } : {}) });

describe('law 1 · a stored record the writer opens reads back as the same text and refs', () => {
  let opened = 0;
  let dropping = 0;
  it.each(SEEDS)('seed %i', (seed) => {
    const pick = seeded(seed);
    let text = '';
    for (let i = 0, n = 1 + pick(12); i < n; i++) text += PIECES[pick(PIECES.length)];
    const refs: ProseRef[] = [];
    for (let at = 0; at < text.length; ) {
      const start = at + pick(4);
      const end = start + 1 + pick(5);
      if (end > text.length) break;
      if (pick(3) > 0) refs.push({ span: [start, end], ...TARGETS[pick(TARGETS.length)]! });
      at = end + pick(2);
    }
    if (pick(8) === 0 && refs.length > 0) refs.push({ span: refs[0]!.span, commit: 's2' }); // now and then, an overlap the door allows
    expect(validateProseRecord('note:n1', 'caption', { text, author: { kind: 'human' }, refs }), 'the door accepts the drawn record').toEqual([]);
    const out = unparseLinks(text, refs, WORLD);
    if (!out.ok) {
      expect(out.sentence).toMatch(/^this note cannot open as typed words: /);
      return;
    }
    opened++;
    if (out.dropped.length > 0) dropping++;
    const sorted = [...refs].sort((a, b) => a.span[0] - b.span[0]);
    expect(out.dropped, 'it drops exactly the refs no typed name reaches').toEqual(sorted.filter(unreached));
    const back = parseLinks(out.typed, WORLD);
    expect(back.text).toBe(text);
    expect(back.links.map((l) => l.sentence)).toEqual(back.links.map(() => undefined)); // every link names something: the save does not refuse it
    expect(back.links.map((l) => bare(l.ref!))).toEqual(sorted.filter((ref) => !unreached(ref)).map(bare));
    expect(validateProseRecord('note:n1', 'caption', { text: back.text, author: { kind: 'human' }, refs: back.links.map((l) => l.ref!) }), 'the save path accepts it').toEqual([]);
  });
  it('opens most of what it is given (the property is not met by refusing), and drops a ref in many of them', () => {
    expect(opened).toBeGreaterThan(SEEDS.length / 3);
    expect(dropping).toBeGreaterThan(SEEDS.length / 10);
  });
});

describe('law 2 · typed text is stable after one pass', () => {
  it.each(SEEDS)('seed %i', (seed) => {
    const pick = seeded(seed * 7919);
    let typed = '';
    for (let i = 0, n = 1 + pick(10); i < n; i++) typed += TYPED[pick(TYPED.length)];
    const first = parseLinks(typed, WORLD);
    if (first.links.some((l) => l.ref === undefined)) return; // a link that names nothing is never saved
    const refs = first.links.map((l) => l.ref!);
    const once = unparseLinks(first.text, refs, WORLD);
    if (!once.ok) throw new Error(`${JSON.stringify(typed)} did not open: ${once.sentence}`);
    expect(once.dropped).toEqual([]);
    const again = parseLinks(once.typed, WORLD);
    expect(again.text).toBe(first.text);
    expect(again.links.map((l) => l.ref)).toEqual(refs);
    const twice = unparseLinks(again.text, refs, WORLD);
    expect(twice.ok && twice.typed).toBe(once.typed);
  });
});

describe('law 3 · a stored record with no refs always opens, and nothing in it becomes a link', () => {
  it.each(SEEDS)('seed %i', (seed) => {
    const pick = seeded(seed * 104729);
    let text = '';
    for (let i = 0, n = 1 + pick(14); i < n; i++) text += PIECES[pick(PIECES.length)];
    const out = unparseLinks(text, [], WORLD);
    if (!out.ok) throw new Error(`${JSON.stringify(text)} did not open: ${out.sentence}`);
    expect(out.dropped).toEqual([]);
    const back = parseLinks(out.typed, WORLD);
    expect(back.text).toBe(text);
    expect(back.links).toEqual([]);
  });
});
