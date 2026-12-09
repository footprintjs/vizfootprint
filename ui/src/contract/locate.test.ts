import { describe, expect, it } from 'vitest';
import { locatePort, noPlace, questionWords, NO_PLACE_REASONS, type LocateQuestion, type NoPlaceReason } from './locate.js';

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
  };

  it('every reason is listed once and has its own sentence', () => {
    expect([...NO_PLACE_REASONS].sort()).toEqual(Object.keys(BECAUSE).sort());
    for (const reason of NO_PLACE_REASONS) expect(noPlace(ASK, reason)).toEqual({ found: false, reason, words: `the row "r7" has no place on screen: ${BECAUSE[reason]}.` });
  });
});
