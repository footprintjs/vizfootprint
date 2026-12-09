/**
 * THE WORDS AS MAIN SAID THEM — recorded from the build of the branch point
 * before this folder took options (a view's label, a list's cut), and pinned
 * byte for byte. A call with no options says every act here as it did.
 *
 * Two kinds of act read differently on purpose, and are listed apart with the
 * words they used to say: a match of more values than a sentence names (now cut,
 * with the count), and an analysis act whose record holds a computed column's
 * declaration (now said by the column it adds).
 */
import { describe, expect, it } from 'vitest';
import { actSentence, actWords, groupedSentences, type ActToSay } from './actSentence.js';
import { commitValueWords, commitWords, type CommitWordsInput } from './commitWords.js';

type Act = ActToSay;

const SAME: readonly (readonly [Act, string])[] = [
  [{"kind":"select","by":"user","computedBy":"user","viewId":"bar","field":"category","value":"Formal"}, "user: category = Formal"],
  [{"kind":"select","by":"user","computedBy":"user","viewId":"bar","field":"category","value":12.345}, "user: category = 12.35"],
  [{"kind":"select","by":"user","computedBy":"user","viewId":"bar","field":"category","value":true}, "user: category = true"],
  [{"kind":"select","by":"user","computedBy":"user","viewId":"gone","field":"category","value":null}, "user: category (cleared)"],
  [{"kind":"select","by":"user","computedBy":"user","viewId":"bar","field":"category","value":{"values":["A","B"]}}, "user: category in {A, B}"],
  [{"kind":"select","by":"user","computedBy":"user","viewId":"bar","field":"category","value":{"values":["A","B","C"],"exclude":true}}, "user: category not in {A, B, C}"],
  [{"kind":"select","by":"user","computedBy":"user","viewId":"bar","field":"category","value":{"values":[1,2,3,4,5]}}, "user: category in {1, 2, 3, 4, 5}"],
  [{"kind":"select","by":"user","computedBy":"user","viewId":"bar","field":"category","value":{"values":[]}}, "user: category in {}"],
  [{"kind":"select","by":"user","computedBy":"user","viewId":"heatmap","field":"price × category","fields":["price","category"],"value":[[100,150],"Formal"]}, "user: price 100 – 150 and category = Formal"],
  [{"kind":"select","by":"user","computedBy":"user","viewId":"net","field":"source ↔ target","fields":["source","target"],"value":{"seed":"a","derivation":"ego","hops":1,"ids":["a","b","c"]}}, "user: a and its 2 neighbours (ego, 1 hop)"],
  [{"kind":"select","by":"user","computedBy":"user","viewId":"net","field":"source ↔ target","fields":["source","target"],"value":{"seed":"a","derivation":"path","hops":null,"ids":["a"]}}, "user: a and 0 more nodes (path, no path)"],
  [{"kind":"filter","by":"user","computedBy":"user","viewId":"scatter","field":"price","value":[100,150]}, "user: price = 100 – 150"],
  [{"kind":"filter","by":"user","computedBy":"user","viewId":"scatter","field":"price","value":[{"exclusive":20},null]}, "user: price = more than 20"],
  [{"kind":"filter","by":"user","computedBy":"user","viewId":"scatter","field":"day","value":["2026-01-01",{"exclusive":"2026-02-01"}]}, "user: day = from 2026-01-01, before 2026-02-01"],
  [{"kind":"filter","by":"user","computedBy":"user","viewId":"scatter","field":"price","value":"oops"}, "user: price (a value these words cannot say)"],
  [{"kind":"clear","by":"user","computedBy":"user","viewId":"bar","field":"category","value":null}, "user: category (cleared)"],
  [{"kind":"clear","by":"user","computedBy":"user","viewId":"heatmap","field":"category","fields":["price","category"],"value":null}, "user: (cleared)"],
  [{"kind":"annotate","by":"user","computedBy":"user","viewId":"annotation:c3","field":"c3","value":"look here"}, "user: c3 = look here"],
  [{"kind":"analyze","by":"agent","computedBy":"system","viewId":"analysis:groupby","field":"__analysis__","omitted":{"value":"unsupported-value"}}, "agent (computed by system): analysis groupby (its value is not shown: a kind of value this reader does not carry)"],
  [{"kind":"analyze","by":"agent","computedBy":"system","viewId":"analysis:groupby","field":"__analysis__","value":{"id":"groupby","table":"data"}}, "agent (computed by system): analysis groupby"],
  [{"kind":"analyze","by":"user","computedBy":"user","viewId":"analysis:lift","field":"pValue","value":{"id":"lift","table":"data","p":0.01}}, "user: test lift"],
  [{"kind":"reencode","by":"user","computedBy":"user","viewId":"encoding:scatter","field":"x","value":"rating"}, "user: x = rating"],
  [{"kind":"reencode","by":"user","computedBy":"user","viewId":"encoding:scatter","field":"*","value":{"x":"a","y":"b"}}, "user: * (a value these words cannot say)"],
  [{"kind":"link","by":"user","computedBy":"user","viewId":"link:bar:point→scatter","field":"response","value":null}, "user: ∅"],
  [{"kind":"link","by":"user","computedBy":"user","viewId":"link:e1","field":"edge","value":{"source":"bar","kind":"select","target":"table","response":"filter"}}, "user: bar select → table: filter"],
  [{"kind":"describe","by":"user","computedBy":"user","viewId":"prose:scatter","field":"title","value":null}, "user: title = ∅"],
  [{"kind":"navigate","by":"user","computedBy":"user","viewId":"layout:dashboard","field":"preset","value":"focus"}, "user: preset = focus"],
  [{"kind":"commit","by":"user","computedBy":"user","viewId":"chart:x","field":"__chart__","value":"spec"}, "user: __chart__ = spec"],
  [{"kind":"select","by":"user","computedBy":"user","viewId":"bar","field":"category","omitted":{"value":"too-large"}}, "user: category (its value is not shown: too large to deliver)"],
  [{"kind":"select","by":"user","computedBy":"user","viewId":"bar","field":"category","value":{"values":"x"}}, "user: category (a value these words cannot say)"],
  [{"kind":"seek","by":"agent","to":"s3"}, "agent: moved to step s3"],
  [{"kind":"fork","by":"user","to":"s2"}, "user: went to step s2 to branch from it"],
  [{"kind":"switch-path","by":"user","name":"main","to":"s4"}, "user: switched to path \"main\" at step s4"],
  [{"kind":"new-path","by":"user","name":"try","to":"s2"}, "user: made path \"try\" at step s2"],
  [{"kind":"rename-path","by":"user","from":"try","name":"kept"}, "user: renamed path \"try\" to \"kept\""],
  [{"kind":"archive","by":"system","name":"old"}, "system: archived path \"old\""],
  [{"kind":"restore","by":"user","name":"old"}, "user: restored path \"old\""],
  [{"kind":"discard","by":"user","name":"main","to":"s2","kept":"main-rest"}, "user: moved path \"main\" back to step s2 and kept the rest as archived path \"main-rest\""],
  [{"kind":"bookmark","by":"user","op":"create","bookmark":"b1","name":"Big week"}, "user: bookmarked \"Big week\""],
  [{"kind":"refused","by":"unknown","op":"seek","code":"no-such-target","target":"s9"}, "an unknown actor: was refused: seek (no-such-target) on s9"],
  [{"kind":"teleport","by":"agent"}, "agent: a teleport act"],
];
const CHANGED_ON_PURPOSE = [
  [{"kind":"select","by":"user","computedBy":"user","viewId":"bar","field":"category","value":{"values":["a","b","c","d","e","f","g","h"]}}, "user: category in {a, b, c, d, e, f, g, h}"],
  [{"kind":"analyze","by":"user","computedBy":"user","viewId":"analysis:derive:data:rate","field":"__analysis__","value":{"id":"derive:data:rate","table":"data","def":{"builtin":"derive","name":"rate","column":{"ops":1,"kind":"row","expr":{"op":"div","args":[{"col":"cases"},{"col":"population"}]}}}}}, "user: analysis derive:data:rate"],
  [{"kind":"analyze","by":"user","computedBy":"user","viewId":"analysis:keyed:data:score","field":"__analysis__","value":{"id":"keyed:data:score","table":"data","def":{"builtin":"keyedColumn","name":"score","table":"data","values":[["a",1]],"receipt":{"formula":"zscore"}}}}, "user: analysis keyed:data:score"],
];
const GROUPED = ["agent: 2 acts together: category = Work; price = 1 – 2","user: cleared 2 selections"];
const CHIPS: readonly (readonly [CommitWordsInput, string, string])[] = [
  [{"viewId":"bar","kind":"point","field":"category","value":"Formal"}, "category = Formal", "Formal"],
  [{"viewId":"bar","kind":"point","field":"category","value":null}, "category (cleared)", "∅"],
  [{"viewId":"gone","kind":"point","field":"category","value":null}, "category (cleared)", "∅"],
  [{"viewId":"scatter","kind":"interval","field":"price","value":[100,150]}, "price = 100 – 150", "100 – 150"],
  [{"viewId":"scatter","kind":"interval","field":"price","value":[null,{"exclusive":150}]}, "price = less than 150", "less than 150"],
  [{"viewId":"bar","kind":"match","field":"category","value":{"values":["A","B"],"exclude":false}}, "category in {A, B}", "in {A, B}"],
  [{"viewId":"bar","kind":"match","field":"category","value":{"values":["A","B","C","D","E"],"exclude":true}}, "category not in {A, B, C, D, E}", "not in {A, B, C, D, E}"],
  [{"viewId":"heatmap","kind":"cell","field":"price × category","fields":["price","category"],"value":[[null,150],"Formal"]}, "price up to 150 and category = Formal", "price up to 150 and category = Formal"],
  [{"viewId":"net~edges","kind":"neighbourhood","field":"s ↔ t","fields":["s","t"],"value":{"seed":"a","derivation":"path","hops":null,"to":"z","ids":["a","z"]}}, "a and 1 more node (path, no path)", "a and 1 more node (path, no path)"],
  [{"viewId":"link:bar:point→scatter","kind":"point","field":"response","value":{"source":"bar","kind":"point","target":"scatter","response":"filter"}}, "bar point → scatter: filter", "bar point → scatter: filter"],
  [{"viewId":"analysis:rate","kind":"point","field":"__analysis__","value":{"id":"rate"}}, "analysis rate", "a value these words cannot say"],
  [{"viewId":"analysis:lift","kind":"point","field":"pValue","value":{"id":"lift","table":"data","p":0.2}}, "test lift", "a value these words cannot say"],
  [{"viewId":"encoding:scatter","kind":"point","field":"x","value":"rating"}, "x = rating", "rating"],
  [{"viewId":"prose:scatter","kind":"point","field":"title","value":"Prices"}, "title = Prices", "Prices"],
  [{"viewId":"annotation:c1","kind":"point","field":"c1","value":"look"}, "c1 = look", "look"],
  [{"viewId":"layout:dashboard","kind":"point","field":"preset","value":"grid"}, "preset = grid", "grid"],
];

/** Long outside text, recorded from main: a chip reads a value, a field and a layout order whole; the sentence cuts them as it always did. */
const LONG: readonly (readonly [CommitWordsInput, string, string])[] = [
  [{"viewId": "bar", "kind": "point", "field": "category", "value": "vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvX"}, "category = vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvX", "vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvX"],
  [{"viewId": "bar", "kind": "point", "field": "field_fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffZ", "value": "Formal"}, "field_fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffZ = Formal", "Formal"],
  [{"viewId": "layout:dashboard", "kind": "point", "field": "order", "value": "chart:000,chart:001,chart:002,chart:003,chart:004,chart:005,chart:006,chart:007,chart:008,chart:009,chart:010,chart:011,chart:012,chart:013,chart:014,chart:015,chart:016,chart:017,chart:018,chart:019,chart:020,chart:021,chart:022,chart:023,chart:024,chart:025,chart:026,chart:027,chart:028,chart:029,chart:030,chart:031,chart:032,chart:033,chart:034,chart:035,chart:036,chart:037,chart:038,chart:039,chart:040,chart:041,chart:042,chart:043,chart:044,chart:045,chart:046,chart:047,chart:048,chart:049x"}, "order = chart:000,chart:001,chart:002,chart:003,chart:004,chart:005,chart:006,chart:007,chart:008,chart:009,chart:010,chart:011,chart:012,chart:013,chart:014,chart:015,chart:016,chart:017,chart:018,chart:019,chart:020,chart:021,chart:022,chart:023,chart:024,chart:025,chart:026,chart:027,chart:028,chart:029,chart:030,chart:031,chart:032,chart:033,chart:034,chart:035,chart:036,chart:037,chart:038,chart:039,chart:040,chart:041,chart:042,chart:043,chart:044,chart:045,chart:046,chart:047,chart:048,chart:049x", "chart:000,chart:001,chart:002,chart:003,chart:004,chart:005,chart:006,chart:007,chart:008,chart:009,chart:010,chart:011,chart:012,chart:013,chart:014,chart:015,chart:016,chart:017,chart:018,chart:019,chart:020,chart:021,chart:022,chart:023,chart:024,chart:025,chart:026,chart:027,chart:028,chart:029,chart:030,chart:031,chart:032,chart:033,chart:034,chart:035,chart:036,chart:037,chart:038,chart:039,chart:040,chart:041,chart:042,chart:043,chart:044,chart:045,chart:046,chart:047,chart:048,chart:049x"],
  [{"viewId": "bar", "kind": "match", "field": "field_fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffZ", "value": {"values": ["vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvX", "b"]}}, "field_fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffZ in {vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvX, b}", "in {vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvX, b}"],
];
const LONG_SENTENCES: readonly (readonly [Act, string])[] = [
  [{"kind": "select", "by": "user", "viewId": "bar", "field": "category", "value": "vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvX"}, "user: category = vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvv (the first 60 of 61 characters)"],
  [{"kind": "select", "by": "user", "viewId": "bar", "field": "field_fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffZ", "value": "Formal"}, "user: field_ffffffffffffffffffffffffffffffffffffffffffffffffffffff (the first 60 of 74 characters) = Formal"],
  [{"kind": "navigate", "by": "user", "viewId": "layout:dashboard", "field": "order", "value": "chart:000,chart:001,chart:002,chart:003,chart:004,chart:005,chart:006,chart:007,chart:008,chart:009,chart:010,chart:011,chart:012,chart:013,chart:014,chart:015,chart:016,chart:017,chart:018,chart:019,chart:020,chart:021,chart:022,chart:023,chart:024,chart:025,chart:026,chart:027,chart:028,chart:029,chart:030,chart:031,chart:032,chart:033,chart:034,chart:035,chart:036,chart:037,chart:038,chart:039,chart:040,chart:041,chart:042,chart:043,chart:044,chart:045,chart:046,chart:047,chart:048,chart:049x"}, "user: order = chart:000,chart:001,chart:002,chart:003,chart:004,chart:005, (the first 60 of 500 characters)"],
  [{"kind": "select", "by": "user", "viewId": "bar", "field": "field_fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffZ", "value": {"values": ["vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvX", "b"]}}, "user: field_ffffffffffffffffffffffffffffffffffffffffffffffffffffff (the first 60 of 74 characters) in {vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvv (the first 60 of 61 characters), b}"],
];

const c = (kind: string, extra: Partial<ActToSay>): ActToSay => ({ kind, by: 'user', computedBy: 'user', viewId: 'bar', field: 'category', ...extra });

describe('a call with no options says every act as main did', () => {
  it.each(SAME.map(([act, said], i) => [i, act, said] as const))('act %i', (_, act, said) => {
    expect(actSentence(act)).toBe(said);
    expect(actSentence(act, {})).toBe(said);
    expect(actSentence(act, { labels: {} })).toBe(said);
  });

  it('every commit, as its chip and its value read it', () => {
    for (const [commit, words, value] of CHIPS) {
      expect(commitWords(commit)).toBe(words);
      expect(commitValueWords(commit)).toBe(value);
    }
  });

  it('a value of 61, a field of 74 and a layout order of 500 characters: whole on the chip, cut in the sentence, as on main', () => {
    for (const [commit, words, value] of LONG) {
      expect(commitWords(commit)).toBe(words);
      expect(commitValueWords(commit)).toBe(value);
    }
    for (const [act, said] of LONG_SENTENCES) expect(actSentence(act)).toBe(said);
  });

  it('the steps of one request', () => {
    expect(groupedSentences([
      c('select', { value: 'Work', correlationId: 'g', by: 'agent', computedBy: 'agent' }),
      c('filter', { field: 'price', value: [1, 2], correlationId: 'g', by: 'agent', computedBy: 'agent' }),
      c('clear', { value: null, correlationId: 'h' }), c('clear', { viewId: 'map', value: null, correlationId: 'h' }),
    ])).toEqual(GROUPED);
  });
});

describe('the two acts that read differently on purpose', () => {
  it('a match of eight values names the first five and the count; an added column says its name and what it was made from', () => {
    const [long, derived, keyed] = CHANGED_ON_PURPOSE.map(([act]) => act as Act);
    expect(CHANGED_ON_PURPOSE.map(([, said]) => said)).toEqual(['user: category in {a, b, c, d, e, f, g, h}', 'user: analysis derive:data:rate', 'user: analysis keyed:data:score']);
    expect(actWords(long!)).toBe('category in {a, b, c, d, e, and 3 more}');
    expect(actWords(derived!)).toBe('added column rate from cases, population');
    expect(actWords(keyed!)).toBe('added column score (its receipt: formula = zscore)');
  });
});
