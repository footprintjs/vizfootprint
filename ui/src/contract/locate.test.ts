import { describe, expect, it } from 'vitest';
import { locatePort, noPlace, questionWords, NO_PLACE_REASONS, type LocateQuestion, type Locator, type NoPlaceReason } from './locate.js';

const ASK: LocateQuestion = { kind: 'mark', mark: { by: 'row', id: 'r7' } };

describe('locatePort', () => {
  it('answers "not mounted" until a chart attaches, and again once it detaches', () => {
    const port = locatePort();
    expect(port.locate(ASK)).toEqual({ found: false, reason: 'not-mounted', words: 'the row "r7" has no place on screen: no chart is answering this port.' });
    const detach = port.attach(() => ({ found: true, kind: 'position', point: { x: 1, y: 2 } }));
    expect(port.locate(ASK)).toEqual({ found: true, kind: 'position', point: { x: 1, y: 2 } });
    detach();
    expect(port.locate(ASK)).toMatchObject({ reason: 'not-mounted' });
  });

  it('the last attached answers, and detaching a replaced answerer changes nothing', () => {
    const port = locatePort();
    const first = port.attach(() => noPlace(ASK, 'no-mark'));
    port.attach(() => noPlace(ASK, 'not-drawn'));
    first();
    expect(port.locate(ASK)).toMatchObject({ reason: 'not-drawn' });
  });

  it('reveal is the separate step: it reaches the attached revealer only, and locate never calls it', () => {
    const port = locatePort();
    const revealed: LocateQuestion[] = [];
    expect(() => port.reveal!(ASK)).not.toThrow(); // no chart: nothing to bring into view
    const detachPlain = port.attach(() => noPlace(ASK, 'no-mark'));
    port.reveal!(ASK); // a chart with nothing to scroll attaches no revealer
    detachPlain();
    const detach = port.attach(() => noPlace(ASK, 'scrolled-out'), (question) => revealed.push(question));
    port.locate(ASK);
    port.locate(ASK);
    expect(revealed).toEqual([]);
    port.reveal!(ASK);
    expect(revealed).toEqual([ASK]);
    detach();
    port.reveal!(ASK);
    expect(revealed).toEqual([ASK]);
  });

  it('a replaced chart\'s revealer is let go with its answerer', () => {
    const port = locatePort();
    const revealed: string[] = [];
    const first = port.attach(() => noPlace(ASK, 'no-mark'), () => revealed.push('first'));
    port.attach(() => noPlace(ASK, 'not-drawn'));
    first();
    port.reveal!(ASK);
    expect(revealed).toEqual([]);
  });

  it.each([
    ['a box with NaN', ASK, { found: true, kind: 'box', box: { left: Number.NaN, top: 1, width: 2, height: 3 } }, 'not-drawn'],
    ['a box with an infinite height', ASK, { found: true, kind: 'box', box: { left: 0, top: 1, width: 2, height: Number.POSITIVE_INFINITY } }, 'not-drawn'],
    ['a point with NaN', { kind: 'value', channel: 'x', value: 1 }, { found: true, kind: 'position', point: { x: Number.NaN, y: 0 } }, 'not-placeable'],
    ['a point with -Infinity', { kind: 'value', channel: 'y', value: 1 }, { found: true, kind: 'position', point: { x: 0, y: Number.NEGATIVE_INFINITY } }, 'not-placeable'],
    ['a range box with NaN', { kind: 'range', channel: 'x', from: 0, to: 1 }, { found: true, kind: 'box', box: { left: 0, top: Number.NaN, width: 1, height: 1 } }, 'not-placeable'],
  ] as const)('the one exit: an answerer handing back %s gives no place', (_, question, place, reason) => {
    const port = locatePort();
    port.attach(() => place);
    expect(port.locate(question)).toEqual(noPlace(question, reason));
  });

  it.each([['nothing', undefined], ['null', null], ['a text', 'here'], ['an object with no answer', { kind: 'box' }]] as const)('the one exit: an answerer that hands back %s has not answered', (_, given) => {
    // an answerer written before a kind of question existed may fall through and hand back nothing for it
    const port = locatePort();
    port.attach(() => given as unknown as ReturnType<Locator>);
    const cell: LocateQuestion = { kind: 'mark', mark: { by: 'cell', x: [0, 10], y: 'Formal' } };
    expect(port.locate(cell)).toEqual(noPlace(cell, 'not-answered'));
  });
});

describe('the words', () => {
  it.each([
    [{ kind: 'value', channel: 'x', value: 3 }, 'the x value 3'],
    [{ kind: 'value', channel: 'y', value: 'East' }, 'the y value "East"'],
    [{ kind: 'range', channel: 'x', from: 1, to: '2024-01-01' }, 'the x range 1 to "2024-01-01"'],
    [{ kind: 'box', x: [0, 1], y: [2, 3] }, 'the box x 0 to 1, y 2 to 3'],
    [{ kind: 'mark', mark: { by: 'row', id: 'r1' } }, 'the row "r1"'],
    [{ kind: 'mark', mark: { by: 'category', category: 'East' } }, 'the category "East"'],
    [{ kind: 'mark', mark: { by: 'bin', x0: 10 } }, 'the bin from 10'],
    [{ kind: 'value', channel: 'x', value: 3, field: 'price' }, 'the x value 3 of "price"'],
    [{ kind: 'range', channel: 'y', from: 1, to: 2, field: 'weight' }, 'the y range 1 to 2 of "weight"'],
    [{ kind: 'mark', mark: { by: 'category', category: 'East', field: 'region' } }, 'the category "East" of "region"'],
    [{ kind: 'box', x: [0, 1], y: ['2024-01-01', '2024-02-01'], xField: 'price', yField: 'day' }, 'the box x 0 to 1 of "price", y "2024-01-01" to "2024-02-01" of "day"'],
    [{ kind: 'box', x: [0, 1], y: [2, 3], yField: 'weight' }, 'the box x 0 to 1, y 2 to 3 of "weight"'],
    [{ kind: 'mark', mark: { by: 'cell', x: [0, 50], y: 'Formal' } }, 'the cell x 0 to 50, y "Formal"'],
    [{ kind: 'mark', mark: { by: 'cell', x: [0, 50], y: 'Formal', xField: 'price', yField: 'category' } }, 'the cell x 0 to 50 of "price", y "Formal" of "category"'],
    [{ kind: 'mark', mark: { by: 'cell', x: 'East', y: 3, xField: 'region' } }, 'the cell x "East" of "region", y 3'],
    [{ kind: 'mark', mark: { by: 'lane', id: 'x' } }, 'the mark named by "lane"'],
    [{ kind: 'mark', mark: {} }, 'the mark named by "undefined"'],
  ] as const)('%j is "%s"', (question, words) => {
    expect(questionWords(question as LocateQuestion)).toBe(words);
  });

  const BECAUSE: Readonly<Record<NoPlaceReason, string>> = {
    'not-mounted': 'no chart is answering this port',
    'no-plot': 'the chart draws no plot',
    'not-laid-out': 'the chart takes no room on the page',
    'not-answered': 'this chart does not answer that question',
    'no-scale': 'this chart draws no scale on that channel',
    'not-placeable': 'the scale cannot place that value',
    'outside-domain': "the value lies outside the scale's domain",
    'no-mark': 'this chart holds no such mark',
    'not-drawn': 'this chart holds the mark but did not draw it',
    'not-drawn-yet': 'the mark is not drawn yet',
    'other-field': 'the chart does not show that field there',
    'scrolled-out': "the mark is scrolled out of the chart's view",
  };

  it('outside text is quoted by the library\'s one rule: invisible and direction characters escaped, a long text cut with its length', () => {
    expect(questionWords({ kind: 'mark', mark: { by: 'category', category: 'A\u202Eevil\u2028x' } })).toBe('the category "A\\u202eevil\\u2028x"');
    const long = 'r'.repeat(10_000);
    expect(noPlace({ kind: 'mark', mark: { by: 'row', id: long } }, 'no-mark')).toHaveProperty('words', `the row "${'r'.repeat(40)}"… (10000 characters) has no place on screen: this chart holds no such mark.`);
    expect(questionWords({ kind: 'value', channel: 'x', value: 'B\u0007' })).toBe('the x value "B\\u0007"');
    expect(questionWords({ kind: 'value', channel: 'x', value: 1, field: 'p\u202Ex' })).toBe('the x value 1 of "p\\u202ex"');
  });

  it('every reason is listed once and has its own sentence', () => {
    expect([...NO_PLACE_REASONS].sort()).toEqual(Object.keys(BECAUSE).sort());
    for (const reason of NO_PLACE_REASONS) expect(noPlace(ASK, reason)).toEqual({ found: false, reason, words: `the row "r7" has no place on screen: ${BECAUSE[reason]}.` });
  });
});
