/**
 * THE SENTENCE TABLE — every kind of act the ordered history records, said in
 * one sentence. The table is generated from the record's own list of kinds
 * (`ORDERED_ACT_KINDS`): a kind added there without a row here fails the first
 * test, and a kind with no words of its own (the honest else, "a … act") fails
 * the second.
 */
import { describe, expect, it } from 'vitest';
import { ORDERED_ACT_KINDS } from '../journal.js';
import { actSentence, actWords, gestureSentences, whoWords, type ActToSay } from './actSentence.js';

const commit = (kind: string, extra: Partial<ActToSay>): ActToSay => ({ kind, by: 'user', computedBy: 'user', viewId: 'bar', field: 'category', ...extra });

/** One recorded act of each kind, and the sentence it must read as. */
const TABLE: Readonly<Record<string, readonly [ActToSay, string]>> = {
  select: [commit('select', { value: 'Formal' }), 'user: category = Formal'],
  filter: [commit('filter', { viewId: 'scatter', field: 'price', value: [100, 150] }), 'user: price = 100 – 150'],
  annotate: [commit('annotate', { viewId: 'annotation:c3', field: 'c3', value: 'look here' }), 'user: c3 = look here'],
  analyze: [commit('analyze', { by: 'agent', computedBy: 'system', viewId: 'analysis:groupby', field: '__analysis__', omitted: { value: 'unsupported-value' } }),
    'agent (computed by system): analysis groupby (its value is not shown: a kind of value this reader does not carry)'],
  reencode: [commit('reencode', { viewId: 'encoding:scatter', field: 'x', value: 'rating' }), 'user: x = rating'],
  link: [commit('link', { viewId: 'link:bar:point→scatter', field: 'response', value: null }), 'user: ∅'],
  describe: [commit('describe', { viewId: 'prose:scatter', field: 'title', value: null }), 'user: title = ∅'],
  navigate: [commit('navigate', { viewId: 'layout:dashboard', field: 'preset', value: 'focus' }), 'user: preset = focus'],
  clear: [commit('clear', { value: null }), 'user: category (cleared)'],
  commit: [commit('commit', { viewId: 'chart:x', field: '__chart__', value: 'spec' }), 'user: __chart__ = spec'],
  seek: [{ kind: 'seek', by: 'agent', to: 's3' }, 'agent: moved to step s3'],
  fork: [{ kind: 'fork', by: 'user', to: 's2' }, 'user: went to step s2 to branch from it'],
  'switch-path': [{ kind: 'switch-path', by: 'user', name: 'main', to: 's4' }, 'user: switched to path "main" at step s4'],
  'new-path': [{ kind: 'new-path', by: 'user', name: 'try', to: 's2' }, 'user: made path "try" at step s2'],
  'rename-path': [{ kind: 'rename-path', by: 'user', from: 'try', name: 'kept' }, 'user: renamed path "try" to "kept"'],
  archive: [{ kind: 'archive', by: 'system', name: 'old' }, 'system: archived path "old"'],
  restore: [{ kind: 'restore', by: 'user', name: 'old' }, 'user: restored path "old"'],
  discard: [{ kind: 'discard', by: 'user', name: 'main', to: 's2', kept: 'main-rest' }, 'user: moved path "main" back to step s2 and kept the rest as archived path "main-rest"'],
  bookmark: [{ kind: 'bookmark', by: 'user', op: 'create', bookmark: 'b1', name: 'Big week' }, 'user: bookmarked "Big week"'],
  refused: [{ kind: 'refused', by: 'unknown', op: 'seek', code: 'no-such-target', target: 's9' }, 'an unknown actor: was refused: seek (no-such-target) on s9'],
};

describe('the sentence table, generated from the record’s own list of kinds', () => {
  it('has a row for every kind the ordered history records, and no row for a kind it does not', () => {
    expect(Object.keys(TABLE).sort()).toEqual([...ORDERED_ACT_KINDS].sort());
  });

  it.each(ORDERED_ACT_KINDS.map((kind) => [kind]))('says a %s act in its own words', (kind) => {
    const [act, sentence] = TABLE[kind]!;
    expect(actSentence(act)).toBe(sentence);
    expect(actWords(act)).not.toMatch(/^a .* act/);
  });
});

describe('who, as recorded', () => {
  it('names the three actors, an unknown one, and who computed it only when that differs', () => {
    expect(whoWords({ by: 'user' })).toBe('user');
    expect(whoWords({ by: 'agent', computedBy: 'agent' })).toBe('agent');
    expect(whoWords({ by: 'unknown' })).toBe('an unknown actor');
    expect(whoWords({ by: 42 })).toBe('an unknown actor');
    expect(whoWords({ by: 'user', computedBy: 'nobody' })).toBe('user (computed by an unknown actor)');
  });
});

describe('a commit act read off what it holds', () => {
  it('a cell carries its pair; a cleared cell or neighbourhood reads (cleared); a walk reads its seed and answer', () => {
    const cell = commit('select', { viewId: 'heatmap', field: 'price × category', fields: ['price', 'category'], value: [[100, 150], 'Formal'] });
    expect(actSentence(cell)).toBe('user: price 100 – 150 and category = Formal');
    expect(actWords(commit('clear', { fields: ['price', 'category'], value: null }))).toBe('(cleared)');
    const walk = commit('select', { viewId: 'net', field: 'source ↔ target', fields: ['source', 'target'], value: { seed: 'a', derivation: 'ego', hops: 1, ids: ['a', 'b', 'c'] } });
    expect(actWords(walk)).toBe('a and its 2 neighbours (ego, 1 hop)');
  });

  it('a match body reads its list and polarity; a malformed pair is not read as a cell', () => {
    expect(actWords(commit('select', { value: { values: ['A', 'B'], exclude: true } }))).toBe('category not in {A, B}');
    expect(actWords(commit('select', { fields: ['price'], value: [1, 2] }))).toBe('a select act');
    expect(actWords(commit('select', { fields: 'price', value: [1, 2] }))).toBe('a select act');
  });

  it('escapes and cuts text that came from outside, and says a non-string field as an act of its kind', () => {
    expect(actWords(commit('select', { value: 'a"b' }))).toBe('category = a\\"b');
    expect(actWords(commit('select', { value: 'x'.repeat(70) }))).toBe(`category = ${'x'.repeat(60)} (the first 60 of 70 characters)`);
    expect(actWords(commit('select', { field: 7, value: 'A' }))).toBe('a select act');
    expect(actWords({ kind: 'select', by: 'user', field: 'f', value: 1 })).toBe('f = 1');
  });

  it('a value the reader stepped past is named, never printed as ∅', () => {
    expect(actWords(commit('select', { omitted: { value: 'too-large' } }))).toBe('category (its value is not shown: too large to deliver)');
    expect(actWords(commit('select', { omitted: { value: 'a reason from elsewhere' } }))).toBe('category (its value is not shown: for a reason this sentence cannot read)');
    expect(actWords(commit('select', { value: 1, omitted: 'garbled' }))).toBe('category = 1 (its part is not shown: for a reason this sentence cannot read)');
  });
});

describe('side acts', () => {
  it('says every bookmark operation, and an operation it does not know in general words', () => {
    const mark = (op: unknown): ActToSay => ({ kind: 'bookmark', by: 'user', op, bookmark: 'b1', name: 'Big week' });
    expect(actWords(mark('rename'))).toBe('renamed bookmark b1 to "Big week"');
    expect(actWords(mark('describe'))).toBe('described bookmark "Big week"');
    expect(actWords(mark('forget'))).toBe('forgot bookmark "Big week"');
    expect(actWords(mark('later'))).toBe('changed bookmark "Big week"');
  });

  it('a refusal with no target, a step id that is not a string, and a name past the cut', () => {
    expect(actWords({ kind: 'refused', op: 'fork', code: 'guard-failed' })).toBe('was refused: fork (guard-failed)');
    expect(actWords({ kind: 'seek', to: 3 })).toBe('moved to step a value that is not a string');
    expect(actWords({ kind: 'archive', name: 'n'.repeat(61) })).toBe(`archived path "${'n'.repeat(60)}" (the first 60 of 61 characters)`);
  });

  it('a side act with a part left out, and a kind this version does not know, read in general words', () => {
    expect(actWords({ kind: 'rename-path', from: 'a', omitted: { name: 'too-large' } })).toBe('a rename-path act (its name is not shown: too large to deliver)');
    expect(actSentence({ kind: 'teleport', by: 'agent' })).toBe('agent: a teleport act');
  });
});

describe('gestureSentences — one gesture, one sentence', () => {
  const clear = (viewId: string, gesture?: unknown, by = 'user'): ActToSay => commit('clear', { viewId, value: null, by, computedBy: by, ...(gesture !== undefined ? { gesture } : {}) });

  it('says consecutive steps of one gesture by one actor as one act', () => {
    expect(gestureSentences([clear('bar', 'g1'), clear('scatter', 'g1'), clear('map', 'g1')])).toEqual(['user: cleared 3 selections']);
  });

  it('says a gesture of other steps in order, one clause each', () => {
    const acts = [commit('select', { value: 'Work', gesture: 'g2', by: 'agent', computedBy: 'agent' }), commit('filter', { field: 'price', value: [1, 2], gesture: 'g2', by: 'agent', computedBy: 'agent' })];
    expect(gestureSentences(acts)).toEqual(['agent: 2 acts in one gesture: category = Work; price = 1 – 2']);
  });

  it('says every act without a gesture, a gesture of one, and a gesture id that is not text, on its own', () => {
    expect(gestureSentences([clear('bar'), clear('scatter', 'g3'), clear('map', 7), clear('line', 7), { kind: 'seek', by: 'user', to: 's1' }])).toEqual([
      'user: category (cleared)', 'user: category (cleared)', 'user: category (cleared)', 'user: category (cleared)', 'user: moved to step s1',
    ]);
  });

  it('splits a gesture another act came between, or another actor joined', () => {
    expect(gestureSentences([clear('bar', 'g4'), { kind: 'seek', by: 'user', to: 's1' }, clear('map', 'g4'), clear('line', 'g4')])).toEqual([
      'user: category (cleared)', 'user: moved to step s1', 'user: cleared 2 selections',
    ]);
    expect(gestureSentences([clear('bar', 'g5'), clear('map', 'g5', 'agent')])).toEqual(['user: category (cleared)', 'agent: category (cleared)']);
  });

  it('says nothing for no acts', () => {
    expect(gestureSentences([])).toEqual([]);
  });
});
