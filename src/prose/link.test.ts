/**
 * TYPED LINKS: a person ties their own words to a point in the record.
 *
 * CASE TABLE (typed → stored → edit view → what a reader sees). Spans count
 * UTF-16 code units, as the prose door does (`validate.ts` reads `text.length`).
 *
 * | #  | case                          | typed                          | stored text + refs                                   | edit view (unparse)                 | reader sees                                   |
 * |----|-------------------------------|--------------------------------|------------------------------------------------------|-------------------------------------|-----------------------------------------------|
 * | 1  | plain mention                 | `See #s2.`                     | `See #s2.` · [4,7] commit s2                          | `See #s2.`                          | the phrase `#s2`                              |
 * | 2  | link to a commit              | `[the South](#s1) grew`        | `the South grew` · [0,9] commit s1                    | `[the South](#s1) grew`             | the phrase "the South"                        |
 * | 3  | link to a bookmark            | `[start](@[Start])`            | `start` · [0,5] bookmark b1                           | `[start](@[Start])`                 | the phrase; no "check this number"            |
 * | 4  | link to a saved selection     | `[coast](@coastal)`            | `coast` · [0,5] saved p1                              | `[coast](@[coastal])` (bracketed)   | the phrase applies it; no toggle              |
 * | 5  | link with digits, check on    | `[3 orders](#s2)`              | `3 orders` · commit s2, claim rows 3                  | `[3 orders](#s2)`, check on         | "3 orders" with the served status (NoteCell)  |
 * | 6  | two numbers                   | `[3 of 4](#s2)`                | `3 of 4` · commit s2, no claim                        | the same                            | no toggle: "holds more than one number"       |
 * | 7  | grouped digits                | `[1,204 rows](#s2)`            | claim 1204 (the door's six separators)                | the same                            | the phrase with its status                    |
 * | 8  | no digits                     | `[three orders](#s2)`          | no claim, no toggle                                   | the same                            | the phrase                                    |
 * | 9  | escapes                       | `\[x] and [a\]b](#s1)`         | `[x] and a]b` · [8,11] commit s1                      | `\[x] and [a\]b](#s1)`              | `[x] and` + the phrase "a]b"                  |
 * | 10 | unmatched forms               | `[x]`, `[x](#s1`, `[x] (#s1)`  | as typed; a mention inside is still a mention         | as stored                           | plain words (and a mention's phrase)          |
 * | 11 | empty words                   | `[](#s1)`                      | `[](#s1)` · [3,6] commit s1 (the bare mention)        | `\[](#s1)`                          | `[](` + the phrase `#s1` + `)`                |
 * | 12 | a link beside a mention       | `#s1[w](#s2)`                  | `#s1w` · [0,3] s1, [3,4] s2                           | `#s1[w](#s2)`                       | two phrases                                   |
 * | 13 | emoji and combining marks     | `[3 😀 é](#s1)`                 | [0,7]: 😀 is two units, e + U+0301 is two             | the same                            | the phrase                                    |
 * | 14 | target that does not resolve  | `[w](#zz)`                     | nothing: the save is refused with the resolver's sentence | —                               | —                                             |
 * | 15 | stored literal `[a](#s1)`     | (stored before)                | `[a](#s1)` · [4,7] commit s1                          | `\[a](#s1)`: nothing becomes a link | unchanged                                     |
 * | 16 | an agent's link, no mention   | (agent)                        | `big orders` · [0,10] commit s1, label                | `[big orders](#s1)`                 | unchanged                                     |
 * | 17 | an agent's overlapping refs   | (agent; the door allows it)    | [0,10] s1 and [4,10] s2                               | REFUSED in a sentence; the note stays | unchanged                                   |
 * | 18 | a mention the record leaves unlinked | (agent)                 | `see #s12` · no ref                                   | `see \#s12`: escaped, saved plain   | unchanged                                     |
 * | 18b| a mention-shaped word naming nothing | (stored)               | `ranked #1 in sales` · no ref                         | `ranked \#1 in sales`: escaped, so it saves unchanged | unchanged                    |
 * | 23 | escapes for a mention start   | `\#1`, `\@team`, `\\#s1`        | `#1`, `@team`; `\` + the mention `#s1`                | the same                            | plain words; one backslash + the phrase       |
 * | 19 | a renamed saved selection     | (stored)                       | `@coastal` · saved p1, now named "beach"              | `[@coastal](@[beach])`              | unchanged                                     |
 * | 20 | a forgotten bookmark mention  | (stored)                       | `@Gone` · bookmark b9, not held                       | `see \@Gone`, the ref DROPPED: the cell names it; a save keeps the words without it | unchanged |
 * | 21 | an agent's link across a line | (agent)                        | `big\norders` · commit s1                             | REFUSED: a typed link holds one line | unchanged                                    |
 * | 22 | a bookmark whose name a saved selection takes | (stored)       | `start` · bookmark b1, name shared with p1            | `start`, the ref DROPPED (as 20)    | unchanged                                     |
 * | 24 | a bracketed name with a `\r`  | (stored)                       | `x@[r\rr]` · [1,7] bookmark `r\rr`                    | DROPPED (no typed name holds a `\r`); REFUSED when another name reaches it (the words run across a line) | unchanged |
 */
import { describe, expect, it } from 'vitest';
import { parseLinks, readLinks, targetMention, unparseLinks } from './index.js';
import type { MentionWorld, ProseRef } from './index.js';

const WORLD: MentionWorld = {
  commits: new Map([['s1', 'pick South'], ['s2', 'pick big'], ['s12', 'twelve']]),
  bookmarks: new Map([['Start', 'b1']]),
  saved: new Map([['coastal', 'p1']]),
};
const refsOf = (typed: string, world = WORLD): (ProseRef | undefined)[] => parseLinks(typed, world).links.map((l) => l.ref);
const textOf = (typed: string): string => readLinks(typed).text;

describe('parseLinks: typed words become the text an agent would store, and one ref per link', () => {
  it('1 · a bare mention keeps working and spans itself', () => {
    expect(parseLinks('See #s2.', WORLD)).toEqual({ text: 'See #s2.', links: [{ form: 'mention', words: '#s2', ref: { span: [4, 7], commit: 's2', label: 'pick big' } }] });
  });
  it('2 · a link to a commit: the words stay, the brackets and the target leave, and the ref spans the words', () => {
    expect(parseLinks('[the South](#s1) grew', WORLD)).toEqual({ text: 'the South grew', links: [{ form: 'link', words: 'the South', ref: { span: [0, 9], commit: 's1', label: 'pick South' } }] });
  });
  it('3 4 · a link to a bookmark or a saved selection, by any mention form the grammar reads', () => {
    expect(refsOf('[start](@[Start])')).toEqual([{ span: [0, 5], bookmark: 'b1', label: 'Start' }]);
    expect(refsOf('[start](@Start)')).toEqual([{ span: [0, 5], bookmark: 'b1', label: 'Start' }]);
    expect(refsOf('[coast](@coastal)')).toEqual([{ span: [0, 5], saved: 'p1', label: 'coastal' }]);
  });
  it('5 6 7 8 · digits are words like any other: a link reads no number', () => {
    for (const words of ['3 orders', '3 of 4', '1,204 rows', 'three orders']) expect(parseLinks(`[${words}](#s2)`, WORLD)).toEqual({ text: words, links: [{ form: 'link', words, ref: { span: [0, words.length], commit: 's2', label: 'pick big' } }] });
  });
  it('23 · outside a link a backslash escapes # and @ too: the words stay plain, never a link; a run before one is halved', () => {
    expect(parseLinks('ranked \\#1 and \\#s1, ask \\@team', WORLD)).toEqual({ text: 'ranked #1 and #s1, ask @team', links: [] });
    expect(parseLinks('\\@[Start] \\@coastal', WORLD)).toEqual({ text: '@[Start] @coastal', links: [] });
    expect(parseLinks('x \\\\#s1', WORLD)).toEqual({ text: 'x \\#s1', links: [{ form: 'mention', words: '#s1', ref: { span: [3, 6], commit: 's1', label: 'pick South' } }] });
    expect(textOf('a\\#b \\@ c')).toBe('a#b @ c'); // escaped wherever it stands, as `[` is
    expect(textOf('a\\b \\x')).toBe('a\\b \\x'); // any other backslash is itself
    expect(parseLinks('[\\#1 rank](#s1)', WORLD).links[0]!.words).toBe('#1 rank'); // inside words too, though no mention is read there
    // a bare name never takes the backslash of the escape after it
    expect(parseLinks('@coastal\\#s1', WORLD)).toEqual({ text: '@coastal#s1', links: [{ form: 'mention', words: '@coastal', ref: { span: [0, 8], saved: 'p1', label: 'coastal' } }] });
  });
  it('14b · a bare mention that names nothing says how to keep it as plain words', () => {
    expect(parseLinks('ranked #1', WORLD).links).toEqual([{ form: 'mention', words: '#1', sentence: '#1 names no commit the log holds — to keep it as plain words, type \\#1' }]);
    expect(parseLinks('ask @[no one]', WORLD).links[0]!.sentence).toBe('@no one is neither a saved selection nor a bookmark — to keep it as plain words, type \\@[no one]');
    expect(parseLinks('ask \\@[no one]', WORLD)).toEqual({ text: 'ask @[no one]', links: [] }); // and the advice works
  });
  it('9 · escapes: \\[ \\] \\\\ inside words; outside, \\[ is a literal bracket and a run of backslashes before one is halved', () => {
    expect(parseLinks('\\[x] and [a\\]b](#s1)', WORLD).text).toBe('[x] and a]b');
    expect(refsOf('\\[x] and [a\\]b](#s1)')).toEqual([{ span: [8, 11], commit: 's1', label: 'pick South' }]);
    expect(parseLinks('[a\\[b\\\\c](#s1)', WORLD)).toMatchObject({ text: 'a[b\\c', links: [{ words: 'a[b\\c' }] });
    expect(textOf('[a\\b](#s1)')).toBe('a\\b'); // any other backslash in words is itself
    expect(textOf('x\\\\[w](#s1)')).toBe('x\\w'); // two backslashes: one, and the bracket opens the link
    expect(textOf('x\\\\\\[w](#s1)')).toBe('x\\[w](#s1)'); // three: one, and a literal bracket
    expect(textOf('a\\b \\] \\\\')).toBe('a\\b \\] \\\\'); // a backslash not before a bracket is itself, outside
    // a bare mention never swallows the backslash of an escape after it (the property test found `@\[` read as the mention `@\`)
    expect(parseLinks('@coastal\\[x', WORLD)).toEqual({ text: '@coastal[x', links: [{ form: 'mention', words: '@coastal', ref: { span: [0, 8], saved: 'p1', label: 'coastal' } }] });
    expect(parseLinks('@\\[x', WORLD)).toEqual({ text: '@[x', links: [] });
    expect(parseLinks('@a\\b', WORLD).links[0]!.words).toBe('@a\\b'); // elsewhere a bare name keeps its backslash, as before
  });
  it('10 · anything that does not match the whole form stays as typed; a mention inside it is still a mention', () => {
    for (const typed of ['[x]', '[x](#s1', '[x] (#s1)', '[x](s1)', '[x](#s1 )', '[a\nb](#s1)', '[a [b]', '[x', 'x]']) expect(textOf(typed)).toBe(typed);
    expect(refsOf('[x] (#s1)')).toEqual([{ span: [5, 8], commit: 's1', label: 'pick South' }]);
    expect(parseLinks('[a [b](#s1)', WORLD)).toMatchObject({ text: '[a b', links: [{ form: 'link', words: 'b' }] }); // no unescaped [ in words: the inner one is the link
    expect(parseLinks('@[a [b](#s1)]', WORLD).links.map((l) => l.form)).toEqual(['mention', 'mention']); // no link inside a mention: the mention is read first
  });
  it('11 · empty words are no link', () => {
    expect(parseLinks('[](#s1)', WORLD)).toEqual({ text: '[](#s1)', links: [{ form: 'mention', words: '#s1', ref: { span: [3, 6], commit: 's1', label: 'pick South' } }] });
  });
  it('12 · a link directly beside a mention, on either side', () => {
    expect(parseLinks('#s1[w](#s2)', WORLD)).toMatchObject({ text: '#s1w', links: [{ form: 'mention', ref: { span: [0, 3] } }, { form: 'link', ref: { span: [3, 4], commit: 's2' } }] });
    expect(parseLinks('[w](#s1)#s2', WORLD)).toMatchObject({ text: 'w#s2', links: [{ form: 'link', ref: { span: [0, 1] } }, { form: 'mention', ref: { span: [1, 4], commit: 's2' } }] });
  });
  it('13 · spans count UTF-16 code units: an emoji is two, a letter with a combining mark is two', () => {
    const words = '3 😀 e\u0301';
    const { text, links } = parseLinks(`[${words}](#s1)`, WORLD);
    expect(links[0]!.ref!.span).toEqual([0, 7]);
    expect(text.slice(0, 7)).toBe(words);
  });
  it('14 · a target that resolves to nothing carries the resolver\'s own sentence and no ref', () => {
    expect(parseLinks('[w](#zz) and [v](@ghost)', WORLD).links).toEqual([
      { form: 'link', words: 'w', sentence: '#zz names no commit the log holds' },
      { form: 'link', words: 'v', sentence: '@ghost is neither a saved selection nor a bookmark' },
    ]);
  });
});

describe('unparseLinks: a stored record opens as the typed words that give it back', () => {
  const ok = (text: string, refs: readonly ProseRef[], world = WORLD): string => {
    const out = unparseLinks(text, refs, world);
    if (!out.ok) throw new Error(out.sentence);
    return out.typed;
  };
  const refused = (text: string, refs: readonly ProseRef[], world = WORLD): string => {
    const out = unparseLinks(text, refs, world);
    if (out.ok) throw new Error(`opened as ${out.typed}`);
    return out.sentence;
  };
  const STAYS = 'it stays as it is (Remove takes it off the dashboard, if it should be written again)';

  it('1 2 3 4 · a mention of its own target is written bare, any other ref as a link; a saved selection by its bracketed name', () => {
    expect(ok('See #s2 and the South.', [{ span: [12, 21], commit: 's1' }, { span: [4, 7], commit: 's2' }])).toBe('See #s2 and [the South](#s1).');
    expect(ok('start', [{ span: [0, 5], bookmark: 'b1' }])).toBe('[start](@[Start])');
    expect(ok('coast', [{ span: [0, 5], saved: 'p1' }])).toBe('[coast](@[coastal])');
    expect(ok('#s12', [{ span: [0, 4], commit: 's1' }])).toBe('[#s12](#s1)'); // mention-shaped words citing another commit
    expect(unparseLinks('a #s2 b', [{ span: [2, 5], commit: 's2', label: 'x' }], WORLD)).toEqual({ ok: true, typed: 'a #s2 b', refs: [{ span: [2, 5], commit: 's2', label: 'x' }], dropped: [] });
  });
  it('9 15 · literal brackets and backslashes in stored text are escaped, so nothing turns into a link by itself', () => {
    expect(ok('[a](#s1)', [{ span: [4, 7], commit: 's1' }])).toBe('\\[a](#s1)');
    expect(ok('[x] and a]b', [{ span: [8, 11], commit: 's1' }])).toBe('\\[x] and [a\\]b](#s1)');
    expect(ok('a\\', [{ span: [0, 1], commit: 's1' }])).toBe('[a](#s1)\\');
    expect(ok('a\\b', [{ span: [2, 3], commit: 's1' }])).toBe('a\\\\[b](#s1)'); // a backslash right before a link is doubled
    expect(ok('\\[', [])).toBe('\\\\\\[');
  });
  it('12 · a bare mention the next words would run on into is written as a link', () => {
    expect(ok('#s1x', [{ span: [0, 3], commit: 's1' }])).toBe('[#s1](#s1)x');
    expect(ok('#s1w', [{ span: [0, 3], commit: 's1' }, { span: [3, 4], commit: 's2' }])).toBe('#s1[w](#s2)');
  });
  it('16 · an agent\'s ref whose words are no mention opens as a link', () => {
    expect(ok('big orders came', [{ span: [0, 10], commit: 's1', label: 'big orders' }])).toBe('[big orders](#s1) came');
  });
  it('17 · overlapping or nested refs, which the door allows, are refused in one sentence; nothing is written', () => {
    expect(refused('big orders', [{ span: [0, 10], commit: 's1' }, { span: [4, 10], commit: 's2' }])).toBe(`this note cannot open as typed words: the links on "big orders" and "orders" overlap, and a typed link cannot sit inside another; ${STAYS}`);
    expect(refused('ab', [{ span: [0, 1], commit: 's1' }, { span: [0, 1], commit: 's2' }])).toContain('overlap');
  });
  it('18 · a mention the record leaves unlinked is written escaped, so a save never links it by itself', () => {
    expect(ok('see #s12', [])).toBe('see \\#s12');
    expect(ok('ask @coastal or @[Start]', [])).toBe('ask \\@coastal or @\\[Start]'); // a bracket is escaped anyway, and then no mention starts
    expect(parseLinks(ok('see #s12', []), WORLD)).toEqual({ text: 'see #s12', links: [] });
    // the notation itself can make a mention: after a link's `)`, or an `@` before its `[`; both are escaped
    expect(ok('word#s1', [{ span: [0, 4], commit: 's2' }])).toBe('[word](#s2)\\#s1');
    expect(ok('@x', [{ span: [1, 2], commit: 's1' }])).toBe('\\@[x](#s1)');
    expect(ok('a\\#b', [])).toBe('a\\\\\\#b'); // a backslash before a # is doubled, as before a [, and the mention it stood before is escaped
    expect(ok('a\\# b', [])).toBe('a\\\\# b'); // a # that starts no mention: only the backslash is doubled
  });
  it('18b · a mention-shaped word that names nothing is escaped too: a note that opens can be saved unchanged', () => {
    expect(ok('ranked #1 in sales', [])).toBe('ranked \\#1 in sales');
    expect(ok('ask @team about it', [])).toBe('ask \\@team about it');
    expect(parseLinks(ok('ranked #1 in sales', []), WORLD)).toEqual({ text: 'ranked #1 in sales', links: [] });
    expect(ok('see #zz and #s1', [{ span: [12, 15], commit: 's1' }])).toBe('see \\#zz and #s1');
  });
  const dropping = (text: string, refs: readonly ProseRef[], world = WORLD): { typed: string; kept: number; dropped: readonly ProseRef[] } => {
    const out = unparseLinks(text, refs, world);
    if (!out.ok) throw new Error(out.sentence);
    expect(parseLinks(out.typed, world).text).toBe(text); // the words come back as they are
    return { typed: out.typed, kept: out.refs.length, dropped: out.dropped };
  };
  it('19 · a renamed target keeps its link by the name that reaches it now', () => {
    expect(ok('@coastal', [{ span: [0, 8], saved: 'p1' }], { ...WORLD, saved: new Map([['beach', 'p1']]) })).toBe('[@coastal](@[beach])');
  });
  it('20 22 · a ref no typed name reaches opens as plain words and is handed back as dropped; nothing else changes', () => {
    expect(unparseLinks('see @Gone', [{ span: [4, 9], bookmark: 'b9' }], WORLD)).toEqual({ ok: true, typed: 'see \\@Gone', refs: [], dropped: [{ span: [4, 9], bookmark: 'b9' }] });
    expect(parseLinks('see \\@Gone', WORLD)).toEqual({ text: 'see @Gone', links: [] }); // saved, it is plain words: no link, no refusal
    expect(dropping('see #s9', [{ span: [4, 7], commit: 's9' }]).typed).toBe('see \\#s9'); // a commit this log does not hold
    expect(dropping('start', [{ span: [0, 5], bookmark: 'b1' }], { ...WORLD, saved: new Map([['Start', 'p7']]) })).toEqual({ typed: 'start', kept: 0, dropped: [{ span: [0, 5], bookmark: 'b1' }] });
    expect(dropping('coast', [{ span: [0, 5], saved: 'p9' }]).dropped).toHaveLength(1);
    expect(dropping('one', [{ span: [0, 3], commit: 's 1' }]).dropped).toHaveLength(1); // an id no mention can type
    expect(dropping('start', [{ span: [0, 5], bookmark: 'b1' }], { ...WORLD, bookmarks: new Map([['a]b', 'b1']]) }).dropped).toHaveLength(1); // renamed to a name the brackets cannot carry
    expect(dropping('see #s1 and @Gone', [{ span: [12, 17], bookmark: 'b9' }, { span: [4, 7], commit: 's1' }])).toEqual({ typed: 'see #s1 and \\@Gone', kept: 1, dropped: [{ span: [12, 17], bookmark: 'b9' }] });
    expect(parseLinks('see @Gone', WORLD).links[0]!.sentence).toBe('@Gone is neither a saved selection nor a bookmark — to keep it as plain words, type \\@Gone'); // typed fresh, the save says why
  });
  it('a mention that now names ANOTHER record, whose own target no name reaches, is dropped rather than moved', () => {
    expect(dropping('@Start', [{ span: [0, 6], bookmark: 'b9' }])).toEqual({ typed: '\\@Start', kept: 0, dropped: [{ span: [0, 6], bookmark: 'b9' }] });
    expect(dropping('@coastal', [{ span: [0, 6], bookmark: 'b9' }]).typed).toBe('\\@coastal'); // the words it spanned run on into a mention of p1, escaped
  });
  it('21 24 · words across a line are refused, in the bare form too: a bracketed name may hold a \\r', () => {
    expect(refused('big\norders', [{ span: [0, 10], commit: 's1' }])).toBe(`this note cannot open as typed words: the link on "big\\norders" runs across a line, and a typed link holds one line; ${STAYS}`);
    // the words name b6 themselves, and another name reaches it: kept, so refused, never read back as something else
    expect(refused('x@[r\rr]', [{ span: [1, 7], bookmark: 'b6' }], { ...WORLD, bookmarks: new Map([['r\rr', 'b6'], ['ok', 'b6']]) })).toContain('runs across a line');
    // no name reaches it but the one with a \r, which no typed link can hold: dropped, and the words stay plain
    expect(dropping('x@[r\rr]', [{ span: [1, 7], bookmark: 'b6' }], { ...WORLD, bookmarks: new Map([['r\rr', 'b6']]) })).toEqual({ typed: 'x@\\[r\rr]', kept: 0, dropped: [{ span: [1, 7], bookmark: 'b6' }] });
  });
  it('the overlap and line rules ask only the links the text keeps: a dropped ref\'s words are plain words', () => {
    expect(dropping('big\norders', [{ span: [0, 10], commit: 's9' }]).typed).toBe('big\norders');
    expect(dropping('big orders', [{ span: [0, 10], commit: 's1' }, { span: [4, 10], commit: 's9' }])).toEqual({ typed: '[big orders](#s1)', kept: 1, dropped: [{ span: [4, 10], commit: 's9' }] });
  });
  it('a span outside the words (a hand-written log) is refused, never written', () => {
    expect(refused('ab', [{ span: [1, 5], commit: 's1' }])).toBe(`this note cannot open as typed words: a link spans characters 1 to 5, and the words have 2; ${STAYS}`);
    expect(refused('ab', [{ span: [1, 1], commit: 's1' }])).toContain('spans characters 1 to 1');
  });
  it('caller words in a refusal are cut and escaped (the bounded quoting of ../agent/quoted.ts)', () => {
    const long = 'x'.repeat(70);
    expect(refused(`${long}‮`, [{ span: [0, 71], commit: 's1' }, { span: [1, 71], commit: 's2' }])).toContain(`"${'x'.repeat(60)}" (the first 60 of 71 characters)`);
    expect(refused('a‮b', [{ span: [0, 3], commit: 's1' }, { span: [1, 3], commit: 's2' }])).toContain('"a\\u202eb"');
  });
});

describe('targetMention: how a typed link names a target', () => {
  it('a commit by its id, a bookmark or a saved selection by a name the brackets carry; none when no such name exists', () => {
    expect(targetMention({ span: [0, 1], commit: 's1' }, WORLD)).toBe('#s1');
    expect(targetMention({ span: [0, 1], bookmark: 'b1' }, WORLD)).toBe('@[Start]');
    expect(targetMention({ span: [0, 1], saved: 'p1' }, { ...WORLD, saved: new Map([[' coastal', 'p1'], ['coastal', 'p1']]) })).toBe('@[coastal]');
    expect(targetMention({ span: [0, 1], saved: 'p1' }, { ...WORLD, saved: new Map([['a]b', 'p1']]) })).toBeUndefined();
    expect(targetMention({ span: [0, 1], saved: 'p1' }, { ...WORLD, saved: new Map([['r\rr', 'p1']]) })).toBeUndefined(); // a typed link holds one line
  });
});
