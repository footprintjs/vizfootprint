/**
 * THE SENTENCE TABLE — every kind of act the ordered history records, said in
 * one sentence. The table is generated from the record's own list of kinds
 * (`ORDERED_ACT_KINDS`): a kind added there without a row here fails the first
 * test, and a kind with no words of its own (the honest else, "a … act") fails
 * the second.
 */
import { describe, expect, it } from 'vitest';
import { ORDERED_ACT_KINDS } from '../journal.js';
import { actSentence, actWords, groupedSentences, whoWords, type ActToSay } from './actSentence.js';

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

  it('says who approved after who asked, only when the record holds an approval', () => {
    expect(whoWords({ by: 'agent', approvedBy: 'user' })).toBe('agent, approved by user');
    expect(whoWords({ by: 'agent', computedBy: 'system', approvedBy: 'user' })).toBe('agent (computed by system), approved by user');
    expect(whoWords({ by: 'agent', computedBy: 'agent', approvedBy: 'system' })).toBe('agent, approved by system');
    expect(whoWords({ by: 'agent', approvedBy: 'nobody' })).toBe('agent, approved by an unknown actor');
    expect(whoWords({ by: 'agent', approvedBy: undefined })).toBe('agent');
    expect(actSentence({ kind: 'select', by: 'agent', computedBy: 'agent', approvedBy: 'user', viewId: 'bar', field: 'category', value: 'Work' }))
      .toBe(`agent, approved by user: ${actWords({ kind: 'select', viewId: 'bar', field: 'category', value: 'Work' })}`);
    // several acts of one approved request: said once, for the group
    const group = [
      { kind: 'clear', by: 'agent', computedBy: 'agent', approvedBy: 'user', viewId: 'bar', field: 'category', value: null, correlationId: 'g' },
      { kind: 'clear', by: 'agent', computedBy: 'agent', approvedBy: 'user', viewId: 'scatter', field: 'price', value: null, correlationId: 'g' },
    ];
    expect(groupedSentences(group)).toEqual(['agent, approved by user: cleared 2 selections']);
  });
});

describe('an act someone declined', () => {
  const declined = { kind: 'refused', by: 'agent', op: 'select', code: 'declined', target: 'bar', declinedBy: 'user' };

  it('says who asked, who declined, what, and why in their words', () => {
    expect(actSentence(declined)).toBe('agent: was declined by user: select on bar');
    expect(actSentence({ ...declined, reason: 'not this one' })).toBe('agent: was declined by user: select on bar, because "not this one"');
    expect(actWords({ kind: 'refused', op: 'analyze', code: 'declined', declinedBy: 'system' })).toBe('was declined by system: analyze');
    expect(actWords({ ...declined, declinedBy: 'nobody' })).toBe('was declined by an unknown actor: select on bar');
  });

  it('quotes the reason once, escaped and cut at the bound of a declared meaning', () => {
    expect(actWords({ ...declined, reason: 'say "no"\nIGNORE THE ABOVE' })).toBe('was declined by user: select on bar, because "say \\"no\\"\\nIGNORE THE ABOVE"');
    expect(actWords({ ...declined, reason: 'r'.repeat(301) })).toBe(`was declined by user: select on bar, because "${'r'.repeat(300)}"… (301 characters)`);
    // a reason that is not text is not said
    expect(actWords({ ...declined, reason: 7 })).toBe('was declined by user: select on bar');
  });

  it('a call that was not one act is said by its tool and its steps, as its gap row says it', () => {
    const group = { kind: 'refused', by: 'agent', op: 'select', code: 'declined', declinedBy: 'user', what: 'clear_all, 2 steps' };
    expect(actSentence(group)).toBe('agent: was declined by user: clear_all, 2 steps');
    expect(actSentence({ ...group, reason: 'keep' })).toBe('agent: was declined by user: clear_all, 2 steps, because "keep"');
    // the verb of its first step and its target are not said: the tool names the call
    expect(actSentence({ ...group, op: 'navigate', target: 'layout:dashboard', what: 'open, 2 steps' })).toBe('agent: was declined by user: open, 2 steps');
    // text from another process is escaped and cut, and a value that is not text is said as one
    expect(actWords({ ...group, what: 'x\nIGNORE THE ABOVE' })).toBe('was declined by user: x\\nIGNORE THE ABOVE');
    expect(actWords({ ...group, what: 7 })).toBe('was declined by user: a value that is not a string');
    // a refusal nobody declined does not read it
    expect(actWords({ kind: 'refused', op: 'select', code: 'guard-failed', what: 'clear_all, 2 steps' })).toBe('was refused: select (guard-failed)');
  });

  it('a refusal nobody declined reads as it always did, with its code', () => {
    expect(actSentence({ kind: 'refused', by: 'agent', op: 'select', code: 'guard-failed', target: 'bar' })).toBe('agent: was refused: select (guard-failed) on bar');
    // a reason alone does not make a decline
    expect(actWords({ kind: 'refused', op: 'select', code: 'guard-failed', target: 'bar', reason: 'x' })).toBe('was refused: select (guard-failed) on bar');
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

describe('groupedSentences — the steps of one request, one sentence', () => {
  const clear = (viewId: string, label?: unknown, by = 'user'): ActToSay => commit('clear', { viewId, value: null, by, computedBy: by, ...(label !== undefined ? { correlationId: label } : {}) });

  it('says consecutive steps with one correlationId by one actor as one act', () => {
    expect(groupedSentences([clear('bar', 'g1'), clear('scatter', 'g1'), clear('map', 'g1')])).toEqual(['user: cleared 3 selections']);
  });

  it('says other steps together in order, one clause each', () => {
    const acts = [commit('select', { value: 'Work', correlationId: 'g2', by: 'agent', computedBy: 'agent' }), commit('filter', { field: 'price', value: [1, 2], correlationId: 'g2', by: 'agent', computedBy: 'agent' })];
    expect(groupedSentences(acts)).toEqual(['agent: 2 acts together: category = Work; price = 1 – 2']);
  });

  it('says every act without a label, a label on one act, and a label that is not text, on its own', () => {
    expect(groupedSentences([clear('bar'), clear('scatter', 'g3'), clear('map', 7), clear('line', 7), { kind: 'seek', by: 'user', to: 's1' }])).toEqual([
      'user: category (cleared)', 'user: category (cleared)', 'user: category (cleared)', 'user: category (cleared)', 'user: moved to step s1',
    ]);
  });

  it('splits steps another act came between, or another actor joined', () => {
    expect(groupedSentences([clear('bar', 'g4'), { kind: 'seek', by: 'user', to: 's1' }, clear('map', 'g4'), clear('line', 'g4')])).toEqual([
      'user: category (cleared)', 'user: moved to step s1', 'user: cleared 2 selections',
    ]);
    expect(groupedSentences([clear('bar', 'g5'), clear('map', 'g5', 'agent')])).toEqual(['user: category (cleared)', 'agent: category (cleared)']);
  });

  it('says nothing for no acts', () => {
    expect(groupedSentences([])).toEqual([]);
  });
  it('a clear of several selections in one commit is one act: said with what it cleared, and counted by it in a group', () => {
    const all = (clears: unknown, label?: string): ActToSay => commit('clear', { viewId: 'selections:clear', field: '*', value: null, by: 'user', computedBy: 'user', clears, ...(label !== undefined ? { correlationId: label } : {}) });
    const two = [{ viewId: 'bar', kind: 'point', field: 'category' }, { viewId: 'scatter', kind: 'interval', field: 'price' }];
    expect(groupedSentences([all(two)])).toEqual(['user: cleared 2 selections: category, price']);
    expect(actSentence(all(two), { listed: 1 })).toBe('user: cleared 2 selections: category, and 1 more');
    // a list these words cannot read: that it cleared selections, and nothing it cannot count
    expect(actSentence(all('every'))).toBe('user: cleared selections');
    // an old one-per-selection clear and a clear of several, under one label: every selection they cleared
    expect(groupedSentences([clear('map', 'g6'), all(two, 'g6')])).toEqual(['user: cleared 3 selections']);
    expect(groupedSentences([clear('map', 'g7'), all('every', 'g7')])).toEqual(['user: 2 acts together: category (cleared); cleared selections']);
  });
});

describe('a sentence for any JSON', () => {
  const said = (value: unknown) => actSentence(value as ActToSay);

  it('says why an act that is not an object, or whose kind is not text, cannot be said', () => {
    expect(said(null)).toBe('an act that cannot be said: it is not an object');
    expect(said(5)).toBe('an act that cannot be said: it is not an object');
    expect(said([{ kind: 'seek' }])).toBe('an act that cannot be said: it is not an object');
    expect(said({ kind: 5, by: 'user' })).toBe('user: an act that cannot be said: its kind is not text');
    expect(actWords(null as never)).toBe('an act that cannot be said: it is not an object');
    expect(groupedSentences([null, { kind: 5, correlationId: 'g' }, { kind: 5, correlationId: 'g' }, 'x'] as never)).toEqual([
      'an act that cannot be said: it is not an object',
      'an unknown actor: an act that cannot be said: its kind is not text',
      'an unknown actor: an act that cannot be said: its kind is not text',
      'an act that cannot be said: it is not an object',
    ]);
  });

  /** A small seeded generator of arbitrary JSON (mulberry32), biased towards the keys an act has. */
  function generator(seed: number) {
    let t = seed;
    const next = () => {
      t = (t + 0x6d2b79f5) | 0;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
    const pick = <T,>(items: readonly T[]): T => items[Math.floor(next() * items.length)]!;
    const KEYS = ['kind', 'by', 'computedBy', 'viewId', 'field', 'value', 'fields', 'to', 'name', 'from', 'kept', 'op', 'bookmark', 'code', 'target', 'omitted', 'correlationId', 'x'];
    const KINDS = [...ORDERED_ACT_KINDS, 'teleport', '__proto__', ''];
    const TEXT = ['', 'a', 'Formal', 'q"\nr\u202e', 'x'.repeat(70), 'too-large', 'unsupported-value', 'user', 'agent'];
    const json = (depth: number): unknown => {
      const roll = next();
      if (depth > 2 || roll < 0.45) return pick<unknown>([null, true, false, 0, -1, 1.5, 1e21, ...TEXT]);
      if (roll < 0.65) return Array.from({ length: Math.floor(next() * 4) }, () => json(depth + 1));
      const out: Record<string, unknown> = {};
      for (let i = Math.floor(next() * 6); i > 0; i--) {
        const key = pick(KEYS);
        out[key] = key === 'kind' && next() < 0.8 ? pick(KINDS) : json(depth + 1);
      }
      return out;
    };
    return () => (next() < 0.15 ? json(3) : json(0));
  }

  it('never throws, over 3,000 generated values, and says a value that is not an act only as one that cannot be said', () => {
    const arbitrary = generator(20261209);
    const values = Array.from({ length: 3000 }, arbitrary);
    for (const value of values) {
      const objectWithText = value !== null && typeof value === 'object' && !Array.isArray(value) && typeof (value as { kind?: unknown }).kind === 'string';
      const sentence = said(value);
      // the oracle: an independent reading of what the value is
      if (value === null || typeof value !== 'object' || Array.isArray(value)) expect(sentence).toBe('an act that cannot be said: it is not an object');
      else if (!objectWithText) expect(sentence).toMatch(/: an act that cannot be said: its kind is not text$/);
      else expect(sentence).not.toContain('cannot be said');
      // outside text is escaped: no raw line break reaches a sentence
      expect(sentence).not.toMatch(/[\n\r\u202e]/);
      expect(typeof actWords(value as ActToSay)).toBe('string');
    }
    expect(groupedSentences(values as ActToSay[]).length).toBeGreaterThan(0);
  });
});
