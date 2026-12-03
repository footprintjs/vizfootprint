/**
 * The editor's marks beside a draft's links: opened from the stored refs,
 * carried through an edit, turned into the offer and the refs a save sends.
 *
 * | case                                         | marks after                                          |
 * |----------------------------------------------|------------------------------------------------------|
 * | typing inside a link's words                 | every mark where it was                              |
 * | a link with the same target added before     | the check stays on its own link (words tell them apart) |
 * | a link added before / after / between        | the others keep theirs; the new one starts unchecked |
 * | a link removed                               | the others keep theirs                               |
 * | a link's target retyped (one link, one link) | kept by place                                        |
 * | the middle changes its count                 | the middle starts fresh; head and tail kept          |
 */
import { describe, expect, it } from 'vitest';
import { parseLinks, readLinks } from 'vizfootprint/prose';
import type { MentionWorld } from 'vizfootprint/prose';
import { followMarks, offerFor, openDraft, refsToSave } from './linkMarks.js';
import type { LinkMark } from './linkMarks.js';

const WORLD: MentionWorld = { commits: new Map([['s1', 'one'], ['s2', 'two']]), bookmarks: new Map([['Start', 'b1']]), saved: new Map([['coastal', 'p1']]) };
const pieces = (typed: string) => readLinks(typed);
const ON: LinkMark = { checked: true };
const OFF: LinkMark = { checked: false };

describe('followMarks', () => {
  it('typing inside words keeps every mark; adding or removing a link moves no check onto another', () => {
    expect(followMarks(pieces('[3](#s1) [4](#s2)'), [ON, OFF], pieces('[30](#s1) [4](#s2)'))).toEqual([ON, OFF]);
    expect(followMarks(pieces('[3](#s1)'), [ON], pieces('[a](#s2) [3](#s1)'))).toEqual([OFF, ON]);
    expect(followMarks(pieces('[3](#s1)'), [ON], pieces('[7 days](#s1) then [3](#s1)'))).toEqual([OFF, ON]);
    expect(followMarks(pieces('[3](#s1)'), [ON], pieces('[3](#s1) [a](#s2)'))).toEqual([ON, OFF]);
    expect(followMarks(pieces('[a](#s1) [b](#s2)'), [ON, ON], pieces('[a](#s1) [c](@[Start]) [b](#s2)'))).toEqual([ON, OFF, ON]);
    expect(followMarks(pieces('[a](#s1) [b](#s2)'), [ON, OFF], pieces('[b](#s2)'))).toEqual([OFF]);
    expect(followMarks(pieces('[a](#s1) [b](#s2)'), [OFF, ON], pieces('[a](#s1)'))).toEqual([OFF]);
  });
  it('a retyped target keeps its mark by place; a middle whose count changed starts fresh', () => {
    expect(followMarks(pieces('[3](#s1)'), [ON], pieces('[3](#s2)'))).toEqual([ON]);
    expect(followMarks(pieces('[a](#s1) [b](#s2) [c](#s1)'), [ON, ON, ON], pieces('[a](#s1) [x](@[Start]) [y](@coastal) [c](#s1)'))).toEqual([ON, OFF, OFF, ON]);
    expect(followMarks(pieces('[3](#s1) [3](#s1)'), [ON, OFF], pieces('[3](#s1) [3](#s1)'))).toEqual([ON, OFF]); // the same target twice: head and tail never take one link twice
  });
});

describe('openDraft', () => {
  it('opens each ref with its mark, checked when it carries a claim; refuses with the writer\'s sentence', () => {
    const claim = { measure: 'rows' as const, value: 3 };
    const opened = openDraft('3 orders and #s2', [{ span: [13, 16], commit: 's2' }, { span: [0, 8], commit: 's1', claim }], WORLD);
    expect(opened).toEqual({ ok: true, typed: '[3 orders](#s1) and #s2', marks: [{ from: { words: '3 orders', ref: { span: [0, 8], commit: 's1', claim } }, checked: true }, { from: { words: '#s2', ref: { span: [13, 16], commit: 's2' } }, checked: false }], dropped: [] });
    expect(openDraft('ab', [{ span: [0, 2], commit: 's1' }, { span: [1, 2], commit: 's2' }], WORLD)).toMatchObject({ ok: false, sentence: expect.stringContaining('overlap') });
  });
  it('a stored check the door would not keep opens unchecked; an unlinked word opens escaped and takes no mark', () => {
    const ref = { span: [0, 8] as const, commit: 's1', claim: { measure: 'rows' as const, value: 3 } };
    expect(openDraft('5 orders', [ref], WORLD)).toMatchObject({ ok: true, marks: [{ checked: false }] }); // the words do not state 3
    expect(openDraft('3 orders', [ref], WORLD, ['a', 'b'])).toMatchObject({ ok: true, marks: [{ checked: false }] }); // several tables, no table named
    expect(openDraft('ranked #1 and 3 orders', [{ ...ref, span: [14, 22] }], WORLD)).toEqual({ ok: true, typed: 'ranked \\#1 and [3 orders](#s1)', marks: [{ from: { words: '3 orders', ref: { ...ref, span: [14, 22] } }, checked: true }], dropped: [] });
  });
  it('a link no typed name reaches opens as plain words, handed back with its words for the cell to name; the others keep their marks', () => {
    const gone = { span: [4, 9] as const, bookmark: 'b9', claim: { measure: 'rows' as const, value: 3 } };
    expect(openDraft('see @Gone and 3 orders', [gone, { span: [14, 22], commit: 's1' }], WORLD)).toEqual({ ok: true, typed: 'see \\@Gone and [3 orders](#s1)', marks: [{ from: { words: '3 orders', ref: { span: [14, 22], commit: 's1' } }, checked: false }], dropped: [{ words: '@Gone', ref: gone }] });
  });
});

describe('offerFor', () => {
  const link = (typed: string) => parseLinks(typed, WORLD).links[0]!;
  it('a link to a commit whose words state one number offers the toggle; anything else offers nothing, with why when digits are there', () => {
    expect(offerFor(link('[3 orders](#s1)'), undefined)).toEqual({ kind: 'toggle', value: 3, checked: false });
    expect(offerFor(link('[1,204 rows](#s1)'), ON)).toEqual({ kind: 'toggle', value: 1204, checked: true });
    expect(offerFor(link('[3 of 4](#s1)'), ON)).toEqual({ kind: 'none', reason: 'several' });
    expect(offerFor(link('[9007199254740993](#s1)'), ON)).toEqual({ kind: 'none', reason: 'too-large' });
    expect(offerFor(link('[three](#s1)'), ON)).toEqual({ kind: 'none' });
    expect(offerFor(link('[3 starts](@[Start])'), ON)).toEqual({ kind: 'none' }); // the door refuses a claim on a bookmark
    expect(offerFor(link('[3 coast](@coastal)'), ON)).toEqual({ kind: 'none' }); // or on a saved selection
    expect(offerFor(link('[3](#zz)'), ON)).toEqual({ kind: 'none' }); // a target that names nothing
    expect(offerFor(link('#s1'), undefined)).toEqual({ kind: 'none' }); // a bare mention's digits are the commit's id
  });
  it('several tables: no box unless the check it opened with names one; one table or tables not known: the box', () => {
    const claim = { measure: 'rows' as const, value: 3, table: 'b' };
    expect(offerFor(link('[3 orders](#s1)'), undefined, ['a', 'b'])).toEqual({ kind: 'none', reason: 'tables' });
    expect(offerFor(link('[three](#s1)'), undefined, ['a', 'b'])).toEqual({ kind: 'none' }); // no number: nothing to say
    expect(offerFor(link('[3 of 4](#s1)'), undefined, ['a', 'b'])).toEqual({ kind: 'none', reason: 'several' });
    expect(offerFor(link('[3 orders](#s1)'), { from: { words: '3 orders', ref: { span: [0, 8], commit: 's1', claim } }, checked: true }, ['a', 'b'])).toEqual({ kind: 'toggle', value: 3, table: 'b', checked: true });
    expect(offerFor(link('[3 orders](#s1)'), undefined, ['a'])).toEqual({ kind: 'toggle', value: 3, checked: false });
    expect(offerFor(link('[3 orders](#s1)'), { from: { words: '3 orders', ref: { span: [0, 8], commit: 's1', claim: { measure: 'rows', value: 3, table: 'gone' } } }, checked: true }, ['a'])).toEqual({ kind: 'toggle', value: 3, checked: true }); // a stored check on a table gone starts over
  });
  it('a bare mention that already carried a claim offers the toggle only to take it off', () => {
    const claim = { measure: 'rows' as const, value: 1 };
    const from = { words: '#s1', ref: { span: [0, 3] as const, commit: 's1', claim } };
    expect(offerFor(link('#s1'), { from, checked: true })).toEqual({ kind: 'toggle', value: 1, checked: true });
    expect(offerFor(link('#s2'), { from, checked: true })).toEqual({ kind: 'none' });
  });
});

describe('refsToSave', () => {
  it('keeps a stored label and claim on an unchanged link, follows the words on a changed one, and drops an unchecked claim', () => {
    const claim = { measure: 'rows' as const, value: 3, table: 'orders' };
    const from = { words: '3 orders', ref: { span: [0, 8] as const, commit: 's1', label: 'big orders', claim } };
    expect(refsToSave(parseLinks('[3 orders](#s1)', WORLD), [{ from, checked: true }])).toEqual([{ span: [0, 8], commit: 's1', label: 'big orders', claim }]);
    expect(refsToSave(parseLinks('[4 orders](#s1)', WORLD), [{ from, checked: true }])).toEqual([{ span: [0, 8], commit: 's1', label: 'one', claim: { measure: 'rows', value: 4, table: 'orders' } }]);
    expect(refsToSave(parseLinks('[3 orders](#s1)', WORLD), [{ from, checked: false }])).toEqual([{ span: [0, 8], commit: 's1', label: 'big orders' }]);
    expect(refsToSave(parseLinks('[4 of 5](#s1)', WORLD), [{ from, checked: true }])).toEqual([{ span: [0, 6], commit: 's1', label: 'one' }]);
    expect(refsToSave(parseLinks('[3 orders](#s1)', WORLD), [{ from: { words: '3 orders', ref: { span: [0, 8], commit: 's1' } }, checked: false }])).toEqual([{ span: [0, 8], commit: 's1' }]); // a stored ref with no label stays without one
    expect(refsToSave(parseLinks('[3 orders](#s1)', WORLD), [{ from, checked: true }], ['orders', 'stores'])).toEqual([{ span: [0, 8], commit: 's1', label: 'big orders', claim }]); // it names one of several
    expect(refsToSave(parseLinks('[3 orders](#s1)', WORLD), [ON], ['orders', 'stores'])).toEqual([{ span: [0, 8], commit: 's1', label: 'one' }]); // a fresh check cannot name one
    expect(refsToSave(parseLinks('[5](#s2) @Start', WORLD), [ON, OFF])).toEqual([{ span: [0, 1], commit: 's2', label: 'two', claim: { measure: 'rows', value: 5 } }, { span: [2, 8], bookmark: 'b1', label: 'Start' }]);
  });
});
