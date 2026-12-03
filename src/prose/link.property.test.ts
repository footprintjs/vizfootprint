/**
 * PROPERTY: the two round-trip laws of typed links, seeded (a failing seed is
 * run again by its number).
 *
 *   1. For stored text + refs the door accepts: when `unparseLinks` opens the
 *      record, `parseLinks` of what it wrote gives back the same text and the
 *      same refs (spans and targets, in span order), and no other link that
 *      resolves: a word the record leaves unlinked never becomes a link by
 *      itself. The only other links are mentions the stored words already
 *      read at that place and that name nothing here, which the save refuses
 *      with the resolver's sentence, as it always did. Where it refuses, it
 *      writes nothing. The texts are drawn from the characters the notation
 *      treats specially (brackets, parentheses, backslashes, `#`, `@`, line
 *      breaks, the escapes), mention-shaped words that resolve and that do
 *      not, emoji and combining marks; the refs from four targets.
 *   2. For any typed text whose links all resolve: the record opens, gives
 *      back the same text and refs, and the typed text it opens as is stable
 *      after one pass. A word the person kept plain with an escape (`\#1`)
 *      that names nothing opens unescaped, as stored words that name nothing
 *      always do (law 1), and the save asks again; one that names something
 *      opens escaped.
 *   3. A stored record with no refs always opens, whatever its words: nothing
 *      a person could edit before typed links is locked now.
 */
import { describe, expect, it } from 'vitest';
import { mentionAt, mentionsToRefs, parseLinks, readLinks, unparseLinks, validateProseRecord } from './index.js';
import type { MentionWorld, ProseRef } from './index.js';

const WORLD: MentionWorld = {
  commits: new Map([['s1', 'one'], ['s2', 'two']]),
  bookmarks: new Map([['Start', 'b1'], ['a b', 'b2']]),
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

const PIECES = ['a', 'b', ' ', '3', '1,204', '[', ']', '(', ')', '\\', '\\[', '#', '@', 'x#', '\n', '😀', 'e\u0301', '.', '#s1', '@Start', '@[a b]', '@coastal', '@a\\', '\\\\', '#1', '@team', '@[no one]', '\\#', '\\@', '\\#s1', '\\@coastal'];
const TARGETS: readonly Omit<ProseRef, 'span'>[] = [{ commit: 's1' }, { commit: 's2' }, { bookmark: 'b1' }, { saved: 'p1' }];
const TYPED = [...PIECES, '[3 orders](#s1)', '[a\\]b](@[Start])', '[w](@coastal)', '[x](#s2)', '[](#s1)', '[a', '](#s1)'];
const SEEDS = Array.from({ length: 400 }, (_, i) => i + 1);

const bare = (ref: ProseRef): Omit<ProseRef, 'label'> => ({ span: ref.span, ...(ref.commit !== undefined ? { commit: ref.commit } : {}), ...(ref.bookmark !== undefined ? { bookmark: ref.bookmark } : {}), ...(ref.saved !== undefined ? { saved: ref.saved } : {}) });

describe('law 1 · a stored record the writer opens reads back as the same text and refs', () => {
  let opened = 0;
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
    const back = parseLinks(out.typed, WORLD);
    expect(back.text).toBe(text);
    expect(back.links.flatMap((l) => (l.ref !== undefined ? [bare(l.ref)] : []))).toEqual([...refs].sort((a, b) => a.span[0] - b.span[0]).map(bare));
    // every other link is a mention the stored words read at that place and that names nothing: the save refuses it, as before typed links
    const read = readLinks(out.typed);
    back.links.forEach((link, i) => {
      if (link.ref !== undefined) return;
      const at = read.pieces[i]!.span[0];
      expect(link.form === 'mention' && mentionAt(text, at)?.[0] === link.words && mentionsToRefs(link.words, WORLD).unresolved.length === 1).toBe(true);
    });
  });
  it('opens most of what it is given (the property is not met by refusing)', () => {
    expect(opened).toBeGreaterThan(SEEDS.length / 3);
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
    const again = parseLinks(once.typed, WORLD);
    expect(again.text).toBe(first.text);
    expect(again.links.flatMap((l) => (l.ref !== undefined ? [l.ref] : []))).toEqual(refs);
    for (const link of again.links.filter((l) => l.ref === undefined)) expect(link.form === 'mention' && mentionsToRefs(link.words, WORLD).unresolved.length === 1).toBe(true);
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
    const back = parseLinks(out.typed, WORLD);
    expect(back.text).toBe(text);
    expect(back.links.filter((l) => l.ref !== undefined)).toEqual([]);
  });
});
