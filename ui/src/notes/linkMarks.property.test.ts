/**
 * PROPERTY, seeded (a failing seed is run again by its number): A NOTE THAT
 * OPENS CAN BE SAVED UNCHANGED.
 *
 * For any stored text + refs the writer accepts, the draft it opens, saved
 * unchanged through the cell's own path (`openDraft` → one reading →
 * `resolveLinks` → `refsToSave`), sends the same text and the same refs:
 * spans, targets, labels and claims. The one exception is a check the door
 * refuses (`storedCheckFault`), which the cell names before the save and the
 * save leaves off. The prose door then accepts what is sent, judged with the
 * tables the cell was given. The words are drawn from the characters the
 * notation treats specially and mention-shaped words that resolve and that
 * do not; refs carry labels and claims now and then (on any target, any
 * value, with or without a table); the tables are unknown, one, or two.
 */
import { describe, expect, it } from 'vitest';
import { readLinks, resolveLinks, validateProseRecord } from 'vizfootprint/prose';
import type { MentionWorld, ProseClaim } from 'vizfootprint/prose';
import type { ProseRefView } from '../adapter/types.js';
import { openDraft, refsToSave } from './linkMarks.js';
import { storedCheckFault } from './storedCheck.js';

const WORLD: MentionWorld = { commits: new Map([['s1', 'one'], ['s2', 'two']]), bookmarks: new Map([['Start', 'b1']]), saved: new Map([['coastal', 'p1']]) };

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

const PIECES = ['a', ' ', '3', '5', '1,204', '3 of 4', '[', ']', '(', ')', '\\', '#', '@', '\n', '😀', '#s1', '#1', '@Start', '@team', '@coastal', '\\#', '\\@', '-3'];
const TARGETS: readonly Omit<ProseRefView, 'span'>[] = [{ commit: 's1' }, { commit: 's2' }, { bookmark: 'b1' }, { saved: 'p1' }];
const TABLES: readonly (readonly string[] | undefined)[] = [undefined, ['t'], ['t', 'u']];
const SEEDS = Array.from({ length: 400 }, (_, i) => i + 1);

describe('a note that opens can be saved unchanged: the same text and refs, less a check the door refuses', () => {
  let opened = 0;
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
    const out = openDraft(text, refs, WORLD, tables);
    if (!out.ok) return;
    opened++;
    const parsed = resolveLinks(readLinks(out.typed), WORLD);
    expect(parsed.text).toBe(text);
    expect(parsed.links.map((l) => l.sentence)).toEqual(parsed.links.map(() => undefined)); // the save refuses nothing
    const sent = refsToSave(parsed, out.marks, tables);
    const kept = [...refs]
      .sort((a, b) => a.span[0] - b.span[0])
      .map(({ claim, ...ref }) => (claim !== undefined && storedCheckFault({ ...ref, claim }, text.slice(ref.span[0], ref.span[1]), tables) === undefined ? { ...ref, claim } : ref));
    expect(sent).toEqual(kept);
    expect(validateProseRecord('note:n1', 'caption', { text, author: { kind: 'human' }, refs: sent }, { commits: new Set(WORLD.commits.keys()), bookmarks: new Set(['b1']), saved: new Set(['p1']), ...(tables !== undefined ? { tables } : {}) }), 'the door accepts what is sent').toEqual([]);
  });
  it('opens most of what it is given (the property is not met by refusing)', () => {
    expect(opened).toBeGreaterThan(SEEDS.length / 3);
  });
});
