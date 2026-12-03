/**
 * PROPERTY: the two round-trip laws of typed links, seeded (a failing seed is
 * run again by its number).
 *
 *   1. For stored text + refs the door accepts: when `unparseLinks` opens the
 *      record, `parseLinks` of what it wrote gives back the same text and the
 *      same refs (spans and targets, in span order). Where it refuses, it
 *      writes nothing. The texts are drawn from the characters the notation
 *      treats specially (brackets, parentheses, backslashes, `#`, `@`, line
 *      breaks), emoji and combining marks; the refs from four targets.
 *   2. For any typed text whose links all resolve: the typed text the record
 *      opens as is stable after one pass, and it opens at all.
 */
import { describe, expect, it } from 'vitest';
import { parseLinks, unparseLinks, validateProseRecord } from './index.js';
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

const PIECES = ['a', 'b', ' ', '3', '1,204', '[', ']', '(', ')', '\\', '\\[', '#', '@', 'x#', '\n', '😀', 'e\u0301', '.', '#s1', '@Start', '@[a b]', '@coastal', '@a\\', '\\\\'];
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
    expect(back.links.map((l) => bare(l.ref!))).toEqual([...refs].sort((a, b) => a.span[0] - b.span[0]).map(bare));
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
    expect(again.links.map((l) => l.ref)).toEqual(refs);
    const twice = unparseLinks(again.text, again.links.map((l) => l.ref!), WORLD);
    expect(twice.ok && twice.typed).toBe(once.typed);
  });
});
