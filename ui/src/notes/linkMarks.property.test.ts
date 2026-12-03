/**
 * PROPERTY, seeded (a failing seed is run again by its number): A NOTE THAT
 * OPENS CAN BE SAVED UNCHANGED, EXCEPT FOR WHAT A LINE NAMED WHEN IT OPENED.
 *
 * For any stored text + refs the door accepts, when the writer opens it, the
 * draft saved unchanged through the cell's own path (`openDraft` → one
 * reading → `resolveLinks` → `refsToSave`) sends the same text and the same
 * refs: spans, targets, labels and claims. Two things may be left off, and
 * each has its line before the save: a link whose target no typed name
 * reaches (handed back as `dropped`, which the cell names, `NumberChecks`),
 * and a check the door refuses (`storedCheckFault`). Nothing else changes, no
 * ref is left off without its line, and a ref is dropped exactly when no
 * typed name reaches its target, judged from the drawn world, not by the
 * writer's own rule. The prose door then accepts what is sent, judged with the
 * tables the cell was given.
 *
 * The world holds names a link cannot type (`a]`, `r\rr`, a bookmark name a
 * saved selection takes) beside ones it can (`x)y`, `c\d`, an emoji, a
 * zero-width joiner, `__proto__`); the refs point at targets it holds and at
 * ones it does not (a commit, a bookmark and a saved selection it lacks). The
 * words are drawn from the characters the notation treats specially, both
 * line breaks and mention-shaped words that resolve and that do not; refs
 * carry labels and claims now and then (on any target, any value, with or
 * without a table); the tables are unknown, one, or two.
 */
import { describe, expect, it } from 'vitest';
import { readLinks, resolveLinks, validateProseRecord } from 'vizfootprint/prose';
import type { MentionWorld, ProseClaim } from 'vizfootprint/prose';
import type { ProseRefView } from '../adapter/types.js';
import { openDraft, refsToSave } from './linkMarks.js';
import { storedCheckFault } from './storedCheck.js';

const WORLD: MentionWorld = {
  commits: new Map([['s1', 'one'], ['s2', 'two'], ['a-b_9', 'three']]),
  bookmarks: new Map([['Start', 'b1'], ['__proto__', 'b2'], ['x)y', 'b3'], ['c\\d', 'b4'], ['😀', 'b5'], ['r\rr', 'b6'], ['dup', 'b7'], ['a]', 'b9']]),
  saved: new Map([['coastal', 'p1'], ['dup', 'p2'], ['a‍b', 'p3']]),
};
/** What the door holds: every id of the world. */
const HELD = { commits: new Set(WORLD.commits.keys()), bookmarks: new Set(WORLD.bookmarks.values()), saved: new Set(WORLD.saved.values()) };
/** The targets no typed name reaches in WORLD: three it does not hold, and three whose only name a link cannot type (`r\rr`, `dup` taken by a saved selection, `a]`). */
const UNREACHED = new Set(['commit:s9', 'bookmark:b8', 'saved:p9', 'bookmark:b6', 'bookmark:b7', 'bookmark:b9']);
const keyOf = (ref: ProseRefView): string => (ref.commit !== undefined ? `commit:${ref.commit}` : ref.bookmark !== undefined ? `bookmark:${ref.bookmark}` : `saved:${ref.saved}`);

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

const PIECES = ['a', ' ', '3', '5', '1,204', '3 of 4', '[', ']', '(', ')', '](', '\\', '\\\\', '#', '@', '\n', '\r', '\u0000', '‏', '😀', '\ud83d', 'é', '#s1', '#zz', '#1', '#s9', '@Start', '@[Start]', '@coastal', '@dup', '@team', '@[__proto__]', '@[r\rr]', 'x@[r\rr]', '@[a]]', '@x\\', '[a](#s1)', '\\[', '\\]', '\\#', '\\@', '\\\\#', '_', '[](#s1)', '-3'];
const TARGETS: readonly Omit<ProseRefView, 'span'>[] = [
  { commit: 's1' },
  { commit: 's2' },
  { commit: 'a-b_9' },
  { bookmark: 'b1' },
  { bookmark: 'b2' },
  { bookmark: 'b3' },
  { bookmark: 'b4' },
  { bookmark: 'b5' },
  { saved: 'p1' },
  { saved: 'p2' },
  { saved: 'p3' },
  { commit: 's9' },
  { bookmark: 'b8' },
  { saved: 'p9' },
  { bookmark: 'b6' },
  { bookmark: 'b7' },
  { bookmark: 'b9' },
];
const TABLES: readonly (readonly string[] | undefined)[] = [undefined, ['t'], ['t', 'u']];
const SEEDS = Array.from({ length: 400 }, (_, i) => i + 1);

describe('a note that opens can be saved unchanged, except for what a line named when it opened', () => {
  let opened = 0;
  let dropping = 0;
  it.each(SEEDS)('seed %i', (seed) => {
    const pick = seeded(seed * 2654435761);
    let text = '';
    for (let i = 0, n = 1 + pick(10); i < n; i++) text += PIECES[pick(PIECES.length)];
    const tables = TABLES[pick(TABLES.length)];
    const refs: ProseRefView[] = [];
    for (let at = 0; at < text.length; ) {
      const start = at + pick(3);
      const end = start + 1 + pick(6);
      if (end > text.length) break;
      if (pick(3) > 0) {
        const claim: ProseClaim | undefined = pick(2) === 0 ? { measure: 'rows', value: pick(6), ...(pick(2) === 0 ? { table: ['t', 'u', 'gone'][pick(3)]! } : {}) } : undefined;
        refs.push({ span: [start, end], ...TARGETS[pick(TARGETS.length)]!, ...(pick(2) === 0 ? { label: 'stored label' } : {}), ...(claim !== undefined ? { claim } : {}) });
      }
      at = end + pick(2);
    }
    // a record the door would not hold is no stored note (a lone surrogate in a bracketed name, say)
    if (validateProseRecord('note:n1', 'caption', { text, author: { kind: 'agent', model: 'm' }, basis: {}, refs }).length > 0) return;
    const out = openDraft(text, refs, WORLD, tables);
    if (!out.ok) {
      expect(out.sentence).toMatch(/^this note cannot open as typed words: /);
      return;
    }
    opened++;
    if (out.dropped.length > 0) dropping++;
    const sorted = [...refs].sort((a, b) => a.span[0] - b.span[0]);
    // a ref left off has its line: the cell names every dropped one, and it drops exactly the ones no typed name reaches
    expect(out.dropped.map((d) => d.ref)).toEqual(sorted.filter((ref) => UNREACHED.has(keyOf(ref))));
    expect(out.dropped.map((d) => d.words)).toEqual(out.dropped.map((d) => text.slice(d.ref.span[0], d.ref.span[1])));
    const parsed = resolveLinks(readLinks(out.typed), WORLD);
    expect(parsed.text).toBe(text);
    expect(parsed.links.map((l) => l.sentence)).toEqual(parsed.links.map(() => undefined)); // the save refuses nothing
    const sent = refsToSave(parsed, out.marks, tables);
    // anything else unchanged: a check the door refuses is named too (NumberChecks) and left off
    const kept = sorted
      .filter((ref) => !UNREACHED.has(keyOf(ref)))
      .map(({ claim, ...ref }) => (claim !== undefined && storedCheckFault({ ...ref, claim }, text.slice(ref.span[0], ref.span[1]), tables) === undefined ? { ...ref, claim } : ref));
    expect(sent).toEqual(kept);
    expect(validateProseRecord('note:n1', 'caption', { text, author: { kind: 'humanEdited', model: 'm' }, basis: {}, refs: sent }, { ...HELD, ...(tables !== undefined ? { tables } : {}) }), 'the door accepts what is sent').toEqual([]);
  });
  it('opens most of what it is given (the property is not met by refusing), and drops a link in many of them', () => {
    expect(opened).toBeGreaterThan(SEEDS.length / 3);
    expect(dropping).toBeGreaterThan(SEEDS.length / 10);
  });
});
