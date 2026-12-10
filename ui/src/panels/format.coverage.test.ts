import { describe, it, expect } from 'vitest';
import { commitWords, formatCommitValue, isSelfDescribing } from './format.js';

describe('formatCommitValue edges', () => {
  it('renders the empty-diamond for a null POINT value (the non-interval null arm); a missing one is a value these words cannot say', () => {
    expect(formatCommitValue({ kind: 'point', value: null })).toBe('∅');
    expect(formatCommitValue({ kind: 'point', value: undefined })).toBe('a value these words cannot say');
  });

  it('renders an integer point value verbatim, without the round2 detour', () => {
    expect(formatCommitValue({ kind: 'point', value: 42 })).toBe('42');
  });
});

describe('formatCommitValue — the D30 cell wording ("price 100 – 150 and category = Formal")', () => {
  it('renders interval × point in plain words with both field names', () => {
    expect(
      formatCommitValue({ kind: 'cell', fields: ['price', 'category'], value: [[100, 150], 'Formal'] }),
    ).toBe('price 100 – 150 and category = Formal');
  });

  it('renders a half-open interval side and a point side of every scalar shape', () => {
    expect(formatCommitValue({ kind: 'cell', fields: ['price', 'category'], value: [[150, null], 'Formal'] })).toBe(
      'price at least 150 and category = Formal',
    );
    expect(formatCommitValue({ kind: 'cell', fields: ['date', 'category'], value: [[null, '2026-05-31'], 'Party'] })).toBe(
      'date up to 2026-05-31 00:00 UTC and category = Party',
    );
    expect(formatCommitValue({ kind: 'cell', fields: ['price', 'rating'], value: [[0, 10], 4.256] })).toBe(
      'price 0 – 10 and rating = 4.26',
    );
    expect(formatCommitValue({ kind: 'cell', fields: ['price', 'rating'], value: [[0, 10], 4] })).toBe('price 0 – 10 and rating = 4');
    expect(formatCommitValue({ kind: 'cell', fields: ['price', 'note'], value: [[0, 10], null] })).toBe('price 0 – 10 and note = ∅');
  });

  it('a cleared cell reads as (cleared); a wire row that lost its pair is a value these words cannot say, never "cleared"', () => {
    expect(formatCommitValue({ kind: 'cell', fields: ['price', 'category'], value: null })).toBe('(cleared)');
    expect(formatCommitValue({ kind: 'cell', value: [[0, 10], 'x'] })).toBe('a value these words cannot say');
  });
});

describe('formatCommitValue — match (SET-1)', () => {
  it('reads "in {…}" / "not in {…}" with numbers rounded and null as ∅; a cleared match says so', () => {
    expect(formatCommitValue({ kind: 'match', value: { values: ['A', 2.345, null] } })).toBe('in {A, 2.35, ∅}');
    expect(formatCommitValue({ kind: 'match', value: { values: [7], exclude: true } })).toBe('not in {7}');
    expect(formatCommitValue({ kind: 'match', value: null })).toBe('(cleared)');
    expect(formatCommitValue({ kind: 'match', value: { values: [] } })).toBe('in {}');
    expect(formatCommitValue({ kind: 'match', value: {} })).toBe('a value these words cannot say'); // no list: not a match body
  });
});

describe('formatCommitValue — a link commit (layer 4)', () => {
  it('reads the edge in the matrix\'s words; an un-declare (null) is ∅', () => {
    expect(formatCommitValue({ kind: 'point', value: { source: 'map', kind: 'point', target: 'bar', response: 'highlight' } })).toBe('map point → bar: highlight');
    expect(formatCommitValue({ kind: 'point', value: null })).toBe('∅');
    expect(formatCommitValue({ kind: 'point', value: { source: 'map', target: 'bar' } })).toBe('a value these words cannot say'); // not an edge: never a raw dump
  });
});

describe('formatCommitValue — neighbourhood (protocol 1.3)', () => {
  const walk = (over: Record<string, unknown> = {}): string =>
    formatCommitValue({ kind: 'neighbourhood', fields: ['source', 'target'], value: { seed: 'Salmonellosis', derivation: 'ego', hops: 1, ids: ['Salmonellosis', 'Lyme', 'Zika'], ...over } });

  it('reads as the SEED and how many came with it — the answer, not the question', () => {
    expect(walk()).toBe('Salmonellosis and its 2 neighbours (ego, 1 hop)');
    // one neighbour is singular, and a walk that found nobody says zero rather than hiding
    expect(walk({ ids: ['Salmonellosis', 'Lyme'] })).toBe('Salmonellosis and its 1 neighbour (ego, 1 hop)');
    expect(walk({ ids: ['Salmonellosis'] })).toBe('Salmonellosis and its 0 neighbours (ego, 1 hop)');
  });

  it('the QUESTION is quoted as recorded — a derivation or a distance this build does not mint still reads', () => {
    // and "its N neighbours" is a claim only an EGO walk earns: any other derivation reports the
    // same count without the adjacency it cannot promise
    expect(walk({ derivation: 'two-hop', hops: 2 })).toBe('Salmonellosis and 2 more nodes (two-hop, 2 hops)');
    // a body missing either half of the question falls back to what the one derivation this version walks is
    expect(walk({ derivation: 7, hops: '2' })).toBe('Salmonellosis and its 2 neighbours (ego, 1 hop)');
  });

  it('the three walks each read as what they are — and `hops: null` reads as NO PATH, never as a hop nobody walked', () => {
    expect(walk({ derivation: 'ego', hops: 2, ids: ['Salmonellosis', 'Lyme', 'Zika'] })).toBe('Salmonellosis and its 2 neighbours (ego, 2 hops)');
    expect(walk({ derivation: 'path', hops: 2, to: 'Zika', ids: ['Salmonellosis', 'Lyme', 'Zika'] })).toBe('Salmonellosis and 2 more nodes (path, 2 hops)');
    // a path that found none: the two nodes it named, and the honest words for the distance
    expect(walk({ derivation: 'path', hops: null, to: 'Zika', ids: ['Salmonellosis', 'Zika'] })).toBe('Salmonellosis and 1 more node (path, no path)');
    expect(walk({ derivation: 'component', hops: 3, ids: ['Salmonellosis', 'Lyme', 'Zika'] })).toBe('Salmonellosis and 2 more nodes (component, 3 hops)');
  });

  it('a numeric seed rounds like every other value, and an absent one is ∅', () => {
    expect(walk({ seed: 4.256, ids: [4.256, 9] })).toBe('4.26 and its 1 neighbour (ego, 1 hop)');
    expect(walk({ seed: null, ids: ['a', 'b'] })).toBe('∅ and its 2 neighbours (ego, 1 hop)');
  });

  it('a cleared walk reads as (cleared); a missing value, or a body carrying no id list, is not a walk to report and never "cleared"', () => {
    expect(formatCommitValue({ kind: 'neighbourhood', fields: ['source', 'target'], value: null })).toBe('(cleared)');
    expect(formatCommitValue({ kind: 'neighbourhood', fields: ['source', 'target'], value: undefined })).toBe('a value these words cannot say');
    expect(formatCommitValue({ kind: 'neighbourhood', fields: ['source', 'target'], value: { seed: 'x' } })).toBe('a value these words cannot say');
  });
});

describe('isSelfDescribing — whose words already name their own columns', () => {
  it('the two-column kinds do; every other kind needs its field said first', () => {
    expect((['cell', 'neighbourhood'] as const).map(isSelfDescribing)).toEqual([true, true]);
    expect((['point', 'interval', 'match'] as const).map(isSelfDescribing)).toEqual([false, false, false]);
  });
});

describe('commitWords — a clear of several selections in one commit', () => {
  const base = { viewId: 'selections:clear', kind: 'point', field: '*', value: null } as const;
  it('says how many and which, by the library\'s one owner of the words; a list it cannot read, that it cleared selections', () => {
    expect(commitWords({ ...base, clears: [{ viewId: 'a', kind: 'point', field: 'region' }, { viewId: 'b', kind: 'interval', field: 'price' }] })).toBe('cleared 2 selections: region, price');
    expect(commitWords({ ...base, clears: [] as never })).toBe('cleared selections');
    // the id alone, with no `clears`, is an ordinary selection's record and reads as one
    expect(commitWords(base)).toBe('* (cleared)');
  });
});
