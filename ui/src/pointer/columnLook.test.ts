/**
 * A LOOK AT A WHOLE COLUMN OR A WHOLE VIEW — where `placementOf` points it, or why it has no place.
 *
 * | the look                                         | placed at                                                     | gesture |
 * |--------------------------------------------------|---------------------------------------------------------------|---------|
 * | a column the view shows on x or y                | its axis title, `[data-vzf="axis-title"][data-field=…]`       | point   |
 * | the view's colour field                          | its legend, `[data-vzf="legend"][data-field=…]`               | point   |
 * | one of a table's headers                         | its header, `[data-vzf="column-header"][data-field=…]`        | point   |
 * | a map's region field                             | its field label, `[data-vzf="field-title"][data-field=…]`     | point   |
 * | a column the view names nowhere                  | no place: `field-not-shown`, with the columns it does name    |         |
 * | the whole view                                   | the view's own element                                        | point   |
 * | a view not on screen                             | no place: `unknown-view`                                      |         |
 *
 * The generated part runs every built-in chart kind against every column of the table, each kind with the places a
 * host's lookup names for it; the oracle is the table of places below, written out by kind, never read from
 * `placesOf`.
 */
import { describe, expect, it } from 'vitest';
import { locatePort } from '../contract/locate.js';
import { cssString, placementOf, type PlacementAnswer, type ViewOnScreen } from './index.js';
import { placesOf } from './columnLook.js';
import { columnLookWords, targetWords, viewLookWords } from './words.js';

const port = locatePort();
const on = (view: Omit<ViewOnScreen, 'locate'>) => (id: string): ViewOnScreen | undefined => (id === 'v' ? { locate: port, ...view } : undefined);
const look = (field: string | undefined, view: Omit<ViewOnScreen, 'locate'>): PlacementAnswer =>
  placementOf({ looksAt: field === undefined ? { viewId: 'v' } : { viewId: 'v', field } }, on(view));

describe('a look at a whole column', () => {
  it('points at the axis title of the channel that shows it, never presses, and says so', () => {
    expect(look('price', { element: '#v', shows: { x: 'price', y: 'rating' } })).toEqual({
      placed: true,
      placement: { target: { on: 'element', selector: '#v [data-vzf="axis-title"][data-field="price"]', name: 'the axis title of "price"' }, gesture: 'point', words: 'pointing at the column "price"' },
    });
    expect(look('rating', { element: '#v', shows: { x: 'price', y: 'rating' } })).toMatchObject({ placed: true, placement: { target: { selector: '#v [data-vzf="axis-title"][data-field="rating"]' } } });
  });

  it('a band, a legend, a header and a map\'s region field each have their own place', () => {
    expect(look('category', { element: '#bar', shows: { x: 'category' }, bands: ['x'] })).toMatchObject({ placement: { target: { selector: '#bar [data-vzf="axis-title"][data-field="category"]' } } });
    expect(look('team', { element: '#v', shows: { x: 'x', y: 'y' }, colorField: 'team' })).toMatchObject({ placement: { target: { selector: '#v [data-vzf="legend"][data-field="team"]', name: 'the legend of "team"' } } });
    expect(look('name', { element: '#t', shows: {}, rowField: 'id', headers: ['id', 'name'] })).toMatchObject({ placement: { target: { selector: '#t [data-vzf="column-header"][data-field="name"]', name: 'the column header of "name"' } } });
    expect(look('region', { element: '#m', shows: {}, categoryField: 'region' })).toMatchObject({ placement: { target: { selector: '#m [data-vzf="field-title"][data-field="region"]', name: 'the field label of "region"' } } });
  });

  it('a field named in two places is pointed at the first a person reads it by: an axis before the legend', () => {
    expect(look('price', { element: '#v', shows: { x: 'price' }, colorField: 'price' })).toMatchObject({ placement: { target: { selector: '#v [data-vzf="axis-title"][data-field="price"]' } } });
  });

  it('a field with quotes or control characters is written by the one CSS string rule', () => {
    const field = 'a"b\\c\nd';
    expect(look(field, { element: '#v', shows: { x: field } })).toMatchObject({ placement: { target: { selector: `#v [data-vzf="axis-title"][data-field=${cssString(field)}]` } } });
  });

  it('a look with no place is never handed to a condition panel: a look selects nothing, so no panel makes it', () => {
    const panels = () => '#panel';
    const view = { element: '#v', shows: { x: 'price' } };
    expect(placementOf({ looksAt: { viewId: 'v', field: 'weight' } }, on(view), panels)).toEqual(look('weight', view));
    expect(placementOf({ looksAt: { viewId: 'gone', field: 'weight' } }, on(view), panels)).toMatchObject({ placed: false, reason: 'unknown-view' });
  });

  it('a field holding NUL has no place: a selector cannot name it (CSS reads NUL as U+FFFD), so nothing would be found', () => {
    expect(look('a\u0000b', { element: '#v', shows: { x: 'a\u0000b' } })).toEqual({
      placed: false, reason: 'no-place-known',
      words: 'No placement: the column "a\\u0000b" holds a NUL character, which no selector on the page can name, so a look at the column has no place.',
    });
  });

  it('a column the view names nowhere has no place, and the words list what it does name', () => {
    expect(look('weight', { element: '#v', shows: { x: 'price', y: 'rating' }, colorField: 'team' })).toEqual({
      placed: false, reason: 'field-not-shown',
      words: 'No placement: view "v" names "weight" on no axis, legend or header now (it names "price", "rating", "team"), so a look at the column has no place on it.',
    });
    // a view that names no column at all (a network: its x and y are positions, no column)
    expect(look('group', { element: '#n', shows: {}, rowField: 'id' })).toEqual({
      placed: false, reason: 'field-not-shown',
      words: 'No placement: view "v" names "group" on no axis, legend or header now, and names no column there, so a look at the column has no place on it.',
    });
    // a long table lists six names and counts the rest; a name drawn twice is listed once
    const headers = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'a'];
    expect(look('z', { element: '#t', shows: {}, headers })).toMatchObject({ words: 'No placement: view "v" names "z" on no axis, legend or header now (it names "a", "b", "c", "d", "e", "f" and 2 more), so a look at the column has no place on it.' });
  });

  it('a view not on screen has no place', () => {
    expect(placementOf({ looksAt: { viewId: 'gone', field: 'price' } }, on({ element: '#v', shows: {} }))).toEqual({ placed: false, reason: 'unknown-view', words: 'No placement: no view "gone" is on screen.' });
    expect(placementOf({ looksAt: { viewId: 'gone' } }, on({ element: '#v', shows: {} }))).toEqual({ placed: false, reason: 'unknown-view', words: 'No placement: no view "gone" is on screen.' });
  });
});

describe('a look at a whole view', () => {
  it('points at the element the view\'s chart is drawn in', () => {
    expect(look(undefined, { element: '[data-chart="scatter"]', shows: { x: 'price' } })).toEqual({
      placed: true,
      placement: { target: { on: 'element', selector: '[data-chart="scatter"]', name: 'the view "v"' }, gesture: 'point', words: 'pointing at the view "v"' },
    });
  });

  it('its words, and the words of the column look, quote outside text by the library\'s one rule', () => {
    expect(viewLookWords('a"b')).toBe('pointing at the view "a\\"b"');
    expect(columnLookWords('a"b')).toBe('pointing at the column "a\\"b"');
  });

  it('a control given a name is said by that name; one without is said by its selector', () => {
    expect(targetWords({ on: 'element', selector: '#v', name: 'the view "v"' })).toBe('the view "v"');
    expect(targetWords({ on: 'element', selector: '#v' })).toBe('the control "#v"');
  });
});

/**
 * THE ORACLE: each built-in chart kind, the view a host's lookup hands for it, and where each column of the table is
 * named on it, written out by hand.
 */
const COLUMNS = ['id', 'name', 'price', 'rating', 'team', 'date', 'value', 'region', 'category', 'weight'] as const;
type Place = 'axis-title' | 'legend' | 'column-header' | 'field-title';
const KINDS: readonly { readonly kind: string; readonly view: Omit<ViewOnScreen, 'locate'>; readonly named: Readonly<Partial<Record<(typeof COLUMNS)[number], Place>>> }[] = [
  { kind: 'scatter', view: { element: '#scatter', shows: { x: 'price', y: 'rating' }, colorField: 'team' }, named: { price: 'axis-title', rating: 'axis-title', team: 'legend' } },
  { kind: 'line', view: { element: '#line', shows: { x: 'date', y: 'value' }, colorField: 'region' }, named: { date: 'axis-title', value: 'axis-title', region: 'legend' } },
  { kind: 'bar', view: { element: '#bar', shows: { x: 'category' }, bands: ['x'] }, named: { category: 'axis-title' } },
  { kind: 'histogram', view: { element: '#histogram', shows: { x: 'price' } }, named: { price: 'axis-title' } },
  { kind: 'heatmap', view: { element: '#heatmap', shows: { x: 'date', y: 'category' }, bands: ['y'] }, named: { date: 'axis-title', category: 'axis-title' } },
  { kind: 'box plot', view: { element: '#box', shows: { x: 'category', y: 'value' }, bands: ['x'] }, named: { category: 'axis-title', value: 'axis-title' } },
  { kind: 'table', view: { element: '#table', shows: {}, rowField: 'id', headers: ['id', 'name', 'price'] }, named: { id: 'column-header', name: 'column-header', price: 'column-header' } },
  { kind: 'map', view: { element: '#map', shows: {}, categoryField: 'region' }, named: { region: 'field-title' } },
  { kind: 'network', view: { element: '#network', shows: {}, rowField: 'id' }, named: {} },
  { kind: 'layered frame', view: { element: '#frame', shows: { x: 'date', y: 'value' } }, named: { date: 'axis-title', value: 'axis-title' } },
];

describe('every chart kind × every column, shown or not (generated)', () => {
  const cases = KINDS.flatMap(({ kind, view, named }) => COLUMNS.map((field) => ({ kind, view, field, place: named[field] })));
  it(`${String(cases.length)} looks: a column the kind names is pointed at its place; any other has no place, in words`, () => {
    for (const { kind, view, field, place } of cases) {
      const answer = look(field, view);
      if (place === undefined) {
        expect(answer, `${kind} × ${field}`).toMatchObject({ placed: false, reason: 'field-not-shown' });
        continue;
      }
      expect(answer, `${kind} × ${field}`).toEqual({
        placed: true,
        placement: { target: { on: 'element', selector: `${view.element} [data-vzf="${place}"][data-field="${field}"]`, name: expect.any(String) }, gesture: 'point', words: `pointing at the column "${field}"` },
      });
    }
    // and the view itself, whatever it draws
    for (const { view } of KINDS) expect(look(undefined, view)).toMatchObject({ placed: true, placement: { target: { selector: view.element }, gesture: 'point' } });
  });

  it('300 seeded views: placed exactly when the view names the field, always a point inside the view, never a press', () => {
    const random = seeded(310);
    const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
    const maybe = <T>(value: T): T | undefined => (random() < 0.5 ? value : undefined);
    for (let n = 0; n < 300; n++) {
      const x = maybe(pick(COLUMNS));
      const y = maybe(pick(COLUMNS));
      const colorField = maybe(pick(COLUMNS));
      const categoryField = maybe(pick(COLUMNS));
      const headers = random() < 0.3 ? COLUMNS.filter(() => random() < 0.4) : undefined;
      const view: Omit<ViewOnScreen, 'locate'> = { element: `#view-${String(n)}`, shows: { ...(x !== undefined ? { x } : {}), ...(y !== undefined ? { y } : {}) },
        ...(colorField !== undefined ? { colorField } : {}), ...(categoryField !== undefined ? { categoryField } : {}), ...(headers !== undefined ? { headers } : {}) };
      const field = pick(COLUMNS);
      const named = [x, y, colorField, categoryField, ...(headers ?? [])].includes(field);
      const answer = look(field, view);
      expect(answer.placed, JSON.stringify({ view, field })).toBe(named);
      if (answer.placed) {
        expect(answer.placement.gesture).toBe('point');
        expect(answer.placement.target).toMatchObject({ on: 'element' });
        expect((answer.placement.target as { selector: string }).selector.startsWith(`${view.element} [data-vzf="`)).toBe(true);
        expect((answer.placement.target as { selector: string }).selector.endsWith(`[data-field="${field}"]`)).toBe(true);
      } else {
        expect(answer).toMatchObject({ reason: 'field-not-shown' });
        // the words name no column the view does not name
        for (const other of COLUMNS) if (other !== field && ![x, y, colorField, categoryField, ...(headers ?? [])].includes(other)) expect(answer.words).not.toContain(`"${other}"`);
      }
    }
  });

  it('placesOf lists the places in the order a look prefers them', () => {
    expect(placesOf({ locate: port, element: '#v', shows: { y: 'b', x: 'a' }, colorField: 'c', headers: ['d'], categoryField: 'e' }).map((p) => `${p.place}:${p.field}`))
      .toEqual(['axis-title:a', 'axis-title:b', 'legend:c', 'column-header:d', 'field-title:e']);
  });
});

/** A small seeded generator (mulberry32), so a generated case that fails is the same case next run. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
