// @vitest-environment jsdom
/**
 * A SCATTER COLOURED BY A GROUP DRAWS A LEGEND THAT COUNTS, and can be pressed.
 *
 * | case                                         | legend                                    | press                         |
 * |----------------------------------------------|-------------------------------------------|-------------------------------|
 * | two or more groups, axes its own             | one entry each: swatch, name, points      | none unless `selectGroups`    |
 * | one group / `axes` not its own / `false`     | none (one group or a frame: ask `true`)   | —                             |
 * | a selection made elsewhere                   | `n of m`, `0 of m` kept, `? of m` unjudged| —                             |
 * | more groups than the bound                   | `limit - 1` entries and "and N more · m"  | the last entry takes none     |
 * | groups sharing a colour                      | a sentence under the entries and in the name | —                          |
 * | `selectGroups` + `onEmit` + a colour field   | a toolbar, one tab stop, arrows inside    | the bar's point; again clears |
 * | a typed colour cell / one name for 7 and "7" | —                                         | the cell / nothing, said      |
 * | a point no axis can place (NaN, ±Infinity)   | not counted: it is not painted            | —                             |
 * | a point with no group, beside grouped ones   | its own entry, "undefined" (`slotName`)   | lands the name, as a bar does |
 * | two colours each standing for cut groups only| two different sentences, no key warning   | —                             |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, within } from '@testing-library/react';
import { buildDashboard } from 'vizfootprint/def';
import { createSessionView, sessionSource } from '../../adapter/sessionView.js';
import { placementOf, type RecordedAct, type ViewOnScreen } from '../../pointer/index.js';
import { VizBar } from '../VizBar.js';
import { locatePort, type Place, type ScreenBox } from '../../contract/locate.js';
import { polyfillPointerEvent } from '../../contract/pointerEvent.coverage.helpers.js';
import { selectionForView } from '../../contract/selection.js';
import type { RenderSelection } from '../../contract/types.js';
import { VizScatter, type ScatterDatum, type VizScatterProps } from '../VizScatter.js';

polyfillPointerEvent();
afterEach(() => {
  cleanup();
  document.querySelector('.vzf-live-region')?.remove();
});

/** Points in groups, each its own row (`team`, `x`). */
function points(groups: readonly string[]): ScatterDatum[] {
  return groups.map((team, i) => ({ id: `p${String(i)}`, x: i, y: i % 4, category: team, row: { id: `p${String(i)}`, team, x: i }, rowIds: [`p${String(i)}`] }));
}
const TEAMS = ['East', 'West', 'East', 'North', 'East', 'West'];
const others = (lo: number, hi: number): RenderSelection => selectionForView([{ viewId: 'other', field: 'x', kind: 'interval', value: [lo, hi] }], 'scatter');
const own = (value: unknown): RenderSelection => selectionForView([{ viewId: 'scatter', field: 'team', kind: 'point', value }], 'scatter');

function show(props: Partial<VizScatterProps> & Pick<VizScatterProps, 'data'>) {
  const view = render(<VizScatter viewId="scatter" colorField="team" {...props} />);
  const legend = (): Element | null => view.container.querySelector('.vzf-scatter-legend');
  return {
    view,
    svg: (): SVGSVGElement => view.container.querySelector('svg.vzf-scatter')!,
    legend,
    texts: (): string[] => [...(legend()?.querySelectorAll(':scope > g text') ?? [])].map((t) => t.textContent!),
    again: (next: Partial<VizScatterProps>) => view.rerender(<VizScatter viewId="scatter" colorField="team" {...props} {...next} />),
  };
}

describe('the legend counts each group of the points it draws', () => {
  it('one entry per group in the order its first point is drawn: swatch, name and points, as a list', () => {
    const colorOf = (t: string | undefined): string => ({ East: '#a11', West: '#1a1', North: '#11a' })[t!]!;
    const chart = show({ data: points(TEAMS), colorOf });
    expect(chart.texts()).toEqual(['East · 3', 'West · 2', 'North · 1']);
    const legend = chart.legend()!;
    expect(legend.getAttribute('role')).toBe('list');
    expect(legend.getAttribute('aria-label')).toBe('groups by team');
    expect([...legend.querySelectorAll('[role="listitem"]')].map((e) => e.getAttribute('aria-label'))).toEqual(['East (3 points)', 'West (2 points)', 'North (1 point)']);
    // each swatch is the fill the group's points wear
    const fills = [...legend.querySelectorAll(':scope > g > rect')].map((r) => r.getAttribute('fill'));
    expect(fills).toEqual(['#a11', '#1a1', '#11a']);
    const dot = chart.view.container.querySelector('circle.vzf-dot')!;
    expect(dot.getAttribute('fill')).toBe('#a11');
    // the root holds a list now, so it is a group, and no entry is a button
    expect(chart.svg().getAttribute('role')).toBe('group');
    expect(chart.legend()!.querySelectorAll('[role="button"]')).toHaveLength(0);
    // the plot stands below the legend: the y axis's top is lower than without one
    const top = (svg: SVGSVGElement): number => Math.min(...[...svg.querySelectorAll('circle.vzf-dot')].map((c) => Number(c.getAttribute('cy'))));
    const withLegend = top(chart.svg());
    chart.again({ legend: false });
    expect(chart.legend()).toBeNull();
    expect(top(chart.svg())).toBeLessThan(withLegend);
  });

  it.each([
    ['one group', { data: points(['East', 'East']) }],
    ['a frame draws its guides', { data: points(TEAMS), axes: false as const }],
    ['its y alone on a frame', { data: points(TEAMS), axes: 'y' as const }],
    ['asked for none', { data: points(TEAMS), legend: false }],
    ['no group at all, though asked', { data: points(TEAMS).map(({ category: _c, ...d }) => d), legend: true }],
  ])('draws none: %s', (_, props) => {
    expect(show(props).legend()).toBeNull();
  });

  it('draws one for a single group, and inside a frame, when asked', () => {
    expect(show({ data: points(['East']), legend: true }).texts()).toEqual(['East · 1']);
    expect(show({ data: points(TEAMS), axes: false, legend: true }).texts()).toEqual(['East · 3', 'West · 2', 'North · 1']);
  });

  it('counts only the points it draws: a point a logarithm leaves out is not counted', () => {
    const data = points(TEAMS).map((d, i) => ({ ...d, x: i === 0 ? 0 : d.x }));
    expect(show({ data, domain: { transform: { x: 'log' } } }).texts()).toEqual(['West · 2', 'East · 2', 'North · 1']);
  });

  it('counts only the points it paints: a coordinate a linear axis cannot place (NaN, ±Infinity) is not counted', () => {
    const data = points(TEAMS).map((d, i) => ({ ...d, x: [NaN, d.x, Infinity, d.x, d.x, d.x][i]!, y: [d.y, -Infinity, d.y, d.y, d.y, d.y][i]! }));
    const chart = show({ data });
    expect(chart.texts()).toEqual(['North · 1', 'East · 1', 'West · 1']);
    // CHANGED ON PURPOSE: a point at a position that is not a number is not drawn (it drew 6 circles, 3 at NaN)
    expect(chart.view.container.querySelectorAll('circle.vzf-dot')).toHaveLength(3);
  });

  it('a point with no group, beside grouped ones, is a group of its own, named as a bar names a missing cell', () => {
    const colorOf = (t: string | undefined): string => (t === 'East' ? '#a11' : t === 'undefined' ? '#777' : '#1a1');
    const data = points(TEAMS).map((d, i) => (i === 1 || i === 4 ? (({ category: _c, ...rest }) => rest)(d) : d));
    const chart = show({ data, colorOf });
    expect(chart.texts()).toEqual(['East · 2', 'undefined · 2', 'North · 1', 'West · 1']);
    // its swatch is the fill its points wear
    const legend = chart.legend()!;
    expect([...legend.querySelectorAll(':scope > g > rect')].map((r) => r.getAttribute('fill'))).toEqual(['#a11', '#777', '#1a1', '#1a1']);
    expect(chart.view.container.querySelectorAll('circle.vzf-dot')[1]!.getAttribute('fill')).toBe('#777');
    expect(chart.view.container.querySelectorAll('circle.vzf-dot title')[1]!.textContent).toContain('p1 · undefined ·');
  });

  it('names its band with the column\'s declared label', () => {
    const chart = show({ data: points(TEAMS), fieldLabels: [{ field: 'team', label: 'Team', unit: 'name' }] });
    expect(chart.legend()!.getAttribute('aria-label')).toBe('groups by Team (name)');
    expect(show({ data: points(TEAMS), colorField: undefined }).legend()!.getAttribute('aria-label')).toBe('groups');
  });
});

describe('under a selection made elsewhere: n of m, as the bar\'s highlighted part says it', () => {
  /** A seeded generator (mulberry32), so a failing table is named by its seed. */
  function generator(seed: number): () => number {
    let state = seed;
    return () => {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  it('every entry against a count by hand, over 60 generated tables', () => {
    const names = ['a', 'b', 'c', 'd'];
    for (let seed = 1; seed <= 60; seed++) {
      const next = generator(seed);
      // one point in five has a coordinate no axis can place: NaN or an infinity, on x or on y
      const odd = [NaN, Infinity, -Infinity];
      const rows = Array.from({ length: 1 + Math.floor(next() * 20) }, (_, i) => ({ team: names[Math.floor(next() * names.length)]!, x: Math.floor(next() * 10), i, bad: next() < 0.2 ? (next() < 0.5 ? 'x' : 'y') : undefined, odd: odd[Math.floor(next() * odd.length)]! }));
      const lo = Math.floor(next() * 10);
      const hi = lo + Math.floor(next() * 5);
      const data: ScatterDatum[] = rows.map((r) => ({ id: `r${String(r.i)}`, x: r.bad === 'x' ? r.odd : r.x, y: r.bad === 'y' ? r.odd : r.i, category: r.team, row: r }));
      const chart = show({ data, selection: others(lo, hi), legend: true });
      // by hand: the painted rows' groups in first-seen order; a row is kept when its x lies in [lo, hi]
      const painted = rows.filter((r) => r.bad === undefined);
      const order = [...new Set(painted.map((r) => r.team))];
      const expected = order.map((team) => {
        const of = painted.filter((r) => r.team === team);
        return `${team} · ${String(of.filter((r) => r.x >= lo && r.x <= hi).length)} of ${String(of.length)}`;
      });
      expect(chart.texts(), `seed ${String(seed)}, [${String(lo)}, ${String(hi)}]`).toEqual(expected);
      cleanup();
    }
  });

  it('a group with rows and none kept shows 0 of m; a point with no row makes its part not known', () => {
    const data = points(TEAMS);
    const chart = show({ data, selection: others(1, 1) });
    expect(chart.texts()).toEqual(['East · 0 of 3', 'West · 1 of 2', 'North · 0 of 1']);
    expect(chart.legend()!.querySelector('[role="listitem"]')!.getAttribute('aria-label')).toBe('East (0 of 3 points highlighted)');
    const { row: _row, ...noRow } = data[1]!;
    chart.again({ data: [data[0]!, noRow, ...data.slice(2)] });
    expect(chart.texts()).toEqual(['East · 0 of 3', 'West · ? of 2', 'North · 0 of 1']);
  });

  it('keeps its place when the selection arrives and leaves', () => {
    const chart = show({ data: points(TEAMS) });
    const dots = (): (string | null)[] => [...chart.view.container.querySelectorAll('circle.vzf-dot')].map((c) => c.getAttribute('cy'));
    const before = dots();
    chart.again({ selection: others(0, 2) });
    expect(dots()).toEqual(before);
  });
});

describe('many groups are cut at the bound, Vega\'s way', () => {
  const many = ['a', 'b', 'c', 'd', 'e', 'b', 'e', 'e'];
  it('the first limit - 1 groups, then one entry for the rest with their points', () => {
    const chart = show({ data: points(many), legendLimit: 3, colorOf: (t) => `#${t!}${t!}${t!}` });
    expect(chart.texts()).toEqual(['a · 1', 'b · 2', 'and 3 more · 5']);
    const more = chart.legend()!.querySelectorAll(':scope > g')[2]!;
    expect(more.getAttribute('aria-label')).toBe('and 3 more groups (5 points)');
    expect(more.querySelector('rect')).toBeNull();
  });

  it('under a selection the last entry counts its groups\' kept points too', () => {
    expect(show({ data: points(many), legendLimit: 3, selection: others(2, 5) }).texts()).toEqual(['a · 0 of 1', 'b · 1 of 2', 'and 3 more · 3 of 5']);
  });

  it('30 entries by default', () => {
    const names = Array.from({ length: 40 }, (_, i) => `g${String(i)}`);
    const texts = show({ data: points(names), width: 2000, height: 900 }).texts();
    expect(texts).toHaveLength(30);
    expect(texts.at(-1)).toBe('and 11 more · 11');
  });
});

describe('a colour two groups share is said', () => {
  it('two colours, each standing for groups cut into the last entry, are two sentences with two keys', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const colorOf = (t: string | undefined): string => ({ a: '#1', b: '#2', c: '#2', d: '#3', e: '#3' })[t!]!;
    const chart = show({ data: points(['a', 'b', 'c', 'd', 'e']), legendLimit: 2, colorOf });
    expect([...chart.legend()!.querySelectorAll('.vzf-legend-note')].map((n) => n.textContent)).toEqual(['b and 1 more share one colour', 'd and 1 more share one colour']);
    expect(errors.mock.calls.filter((call) => String(call[0]).includes('same key'))).toEqual([]);
    errors.mockRestore();
  });

  it('with no colours given every group wears the scale\'s ink, and the legend says so, under its entries and in the chart\'s name', () => {
    const chart = show({ data: points(TEAMS) });
    const note = chart.legend()!.querySelector('.vzf-legend-note')!;
    expect(note.textContent).toBe('all 3 groups share one colour');
    expect(chart.svg().getAttribute('aria-label')).toContain(' — all 3 groups share one colour');
  });

  it('two groups that one colour stands for are named', () => {
    const chart = show({ data: points(TEAMS), colorOf: (t) => (t === 'North' ? '#111' : '#222') });
    expect(chart.legend()!.querySelector('.vzf-legend-note')!.textContent).toBe('East and West share one colour');
  });
});

describe('a press on an entry is the act a press on that category\'s bar makes', () => {
  const pressable = (props: Partial<VizScatterProps> = {}) => {
    const emit = vi.fn();
    const chart = show({ data: points(TEAMS), selectGroups: true, onEmit: emit, ...props });
    return { emit, chart, entry: (name: string) => within(chart.legend() as HTMLElement).getByRole('button', { name: new RegExp(`^select ${name} `) }) };
  };

  it('a click lands the point on the colour field; pressing the selected entry clears it', () => {
    const { emit, chart, entry } = pressable();
    expect(chart.legend()!.getAttribute('role')).toBe('toolbar');
    expect(chart.legend()!.getAttribute('aria-orientation')).toBe('horizontal');
    expect(entry('East').getAttribute('aria-label')).toBe('select East (3 points)');
    expect(entry('East').getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(entry('East'));
    expect(emit.mock.calls).toEqual([[{ rawValue: 'East', encoding: { kind: 'point', field: 'team' } }]]);
    chart.again({ selection: own('East'), selectGroups: true, onEmit: emit });
    expect(entry('East').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(entry('East'));
    expect(emit.mock.calls.at(-1)).toEqual([{ rawValue: null, encoding: { kind: 'point', field: 'team' } }]);
  });

  it('a member of the view\'s own exclude-set says so, and a press takes it out of the set', () => {
    const { emit, entry } = pressable({ selection: selectionForView([{ viewId: 'scatter', field: 'team', kind: 'match', value: { values: ['West', 'North'], exclude: true } }], 'scatter') });
    expect(entry('West').getAttribute('aria-label')).toBe('select West (2 points) — excluded');
    expect(entry('West').getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(entry('West'));
    expect(emit.mock.calls).toEqual([[{ rawValue: { values: ['North'], exclude: true }, encoding: { kind: 'match', field: 'team' } }]]);
  });

  it('the session\'s colour channel wins over the field prop, as for the axes', () => {
    const { emit, entry } = pressable({ encoding: { color: 'squad' } });
    fireEvent.click(entry('North'));
    expect(emit.mock.calls).toEqual([[{ rawValue: 'North', encoding: { kind: 'point', field: 'squad' } }]]);
  });

  it('lands the cell as the row holds it; a name that stands for two cells lands nothing and says why', () => {
    const typed = points(['7', '8']).map((d, i) => ({ ...d, categoryValue: [7, 8][i] }));
    const one = pressable({ data: typed });
    fireEvent.click(one.entry('7'));
    expect(one.emit.mock.calls).toEqual([[{ rawValue: 7, encoding: { kind: 'point', field: 'team' } }]]);
    cleanup();
    const mixed = pressable({ data: [...typed, { ...typed[0]!, id: 'q', categoryValue: '7' }] });
    fireEvent.click(mixed.entry('7'));
    expect(mixed.emit).not.toHaveBeenCalled();
    expect(document.querySelector('.vzf-live-region')!.textContent).toContain('the slot "7" names 2 different values (7, "7")');
  });

  it.each([
    ['no onEmit', { onEmit: undefined }],
    ['no colour field', { colorField: undefined }],
    ['not asked', { selectGroups: false }],
  ])('takes no press with %s: the legend still counts', (_, props) => {
    const { chart } = pressable(props as Partial<VizScatterProps>);
    expect(chart.texts()).toEqual(['East · 3', 'West · 2', 'North · 1']);
    expect(within(chart.legend() as HTMLElement).queryAllByRole('button')).toHaveLength(0);
  });

  it('a pointer press on an entry does not start the brush', () => {
    const { emit, entry } = pressable();
    fireEvent.pointerDown(entry('West'), { clientX: 60, clientY: 30 });
    fireEvent.pointerUp(entry('West'), { clientX: 60, clientY: 30 });
    fireEvent.click(entry('West'));
    expect(emit.mock.calls).toEqual([[{ rawValue: 'West', encoding: { kind: 'point', field: 'team' } }]]);
  });
});

describe('the keyboard: one tab stop for the legend, arrows inside (the toolbar\'s roving tabindex)', () => {
  it('Left, Right, Home and End move; Enter and Space press; the last entry is no stop', () => {
    const emit = vi.fn();
    const chart = show({ data: points([...TEAMS, 'South', 'Mid']), selectGroups: true, onEmit: emit, legendLimit: 4 });
    const buttons = within(chart.legend() as HTMLElement).getAllByRole('button');
    expect(buttons.map((b) => b.getAttribute('aria-label')!.split(' (')[0])).toEqual(['select East', 'select West', 'select North']);
    expect(buttons.map((b) => b.getAttribute('tabindex'))).toEqual(['0', '-1', '-1']);
    expect(chart.legend()!.querySelectorAll(':scope > g')[3]!.hasAttribute('tabindex')).toBe(false);
    // …and it is said, with its words and counts, though it is no button
    expect(within(chart.legend() as HTMLElement).getByRole('img').getAttribute('aria-label')).toBe('and 2 more groups (2 points)');
    buttons[0]!.focus();
    fireEvent.keyDown(buttons[0]!, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(buttons[1]);
    fireEvent.keyDown(buttons[1]!, { key: 'End' });
    expect(document.activeElement).toBe(buttons[2]);
    fireEvent.keyDown(buttons[2]!, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(buttons[2]);
    fireEvent.keyDown(buttons[2]!, { key: 'Home' });
    expect(document.activeElement).toBe(buttons[0]);
    fireEvent.keyDown(buttons[0]!, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(buttons[0]);
    expect(emit).not.toHaveBeenCalled();
    fireEvent.keyDown(buttons[0]!, { key: 'ArrowRight' });
    fireEvent.keyDown(buttons[1]!, { key: 'Enter' });
    fireEvent.keyDown(buttons[1]!, { key: ' ' });
    fireEvent.keyDown(buttons[1]!, { key: 'a' });
    expect(emit.mock.calls).toEqual([[{ rawValue: 'West', encoding: { kind: 'point', field: 'team' } }], [{ rawValue: 'West', encoding: { kind: 'point', field: 'team' } }]]);
    // the stop is remembered: the entry that last held focus is the one tab stop
    expect(within(chart.legend() as HTMLElement).getAllByRole('button').map((b) => b.getAttribute('tabindex'))).toEqual(['-1', '0', '-1']);
  });
});

describe('where an entry is on screen: the locate port answers a category with its entry\'s box', () => {
  const LEFT = 100;
  const TOP = 50;
  const SCALE = 2;
  function lay(svg: SVGSVGElement): void {
    const [, , w, h] = svg.getAttribute('viewBox')!.split(' ').map(Number) as [number, number, number, number];
    svg.getBoundingClientRect = () => ({ left: LEFT, top: TOP, width: w * SCALE, height: h * SCALE }) as DOMRect;
  }
  /** The oracle: the entry's hit rect, read off its own attributes and its group's translate, laid on the page by hand. */
  function entryBoxOf(entry: Element): ScreenBox {
    const [tx, ty] = entry.getAttribute('transform')!.match(/-?[\d.]+/g)!.map(Number) as [number, number];
    const hit = entry.querySelector('.vzf-key-hit')!;
    const n = (a: string): number => Number(hit.getAttribute(a));
    return { left: LEFT + (tx + n('x')) * SCALE, top: TOP + (ty + n('y')) * SCALE, width: n('width') * SCALE, height: n('height') * SCALE };
  }
  function expectBox(place: Place, box: ScreenBox): void {
    if (!place.found || place.kind !== 'box') throw new Error(`expected a box, got ${JSON.stringify(place)}`);
    for (const side of ['left', 'top', 'width', 'height'] as const) expect(place.box[side]).toBeCloseTo(box[side], 6);
  }
  const ask = (port: ReturnType<typeof locatePort>, category: string, field?: string): Place => port.locate({ kind: 'mark', mark: { by: 'category', category, ...(field === undefined ? {} : { field }) } });

  it('every drawn entry is its own box, with or without the field named; a press at its middle presses it', () => {
    const port = locatePort();
    const emit = vi.fn();
    const chart = show({ data: points(TEAMS), selectGroups: true, onEmit: emit, locate: port });
    lay(chart.svg());
    const entries = within(chart.legend() as HTMLElement).getAllByRole('button');
    ['East', 'West', 'North'].forEach((team, i) => {
      expectBox(ask(port, team), entryBoxOf(entries[i]!));
      expectBox(ask(port, team, 'team'), entryBoxOf(entries[i]!));
    });
  });

  it.each([
    ['a group cut into "and N more"', 'North', undefined, 'not-drawn'],
    ['a group the chart does not hold', 'Nowhere', undefined, 'no-mark'],
    ['another field', 'East', 'squad', 'other-field'],
  ])('%s has no place: %s', (_, category, field, reason) => {
    const port = locatePort();
    const chart = show({ data: points(TEAMS), selectGroups: true, onEmit: vi.fn(), locate: port, legendLimit: 2 });
    lay(chart.svg());
    expect(ask(port, category, field)).toMatchObject({ found: false, reason });
  });

  it('a group whose every point a logarithm left out is held but not drawn', () => {
    const port = locatePort();
    const data = [...points(TEAMS), { id: 'z', x: 0, y: 1, category: 'Zero', row: { team: 'Zero' } }];
    const chart = show({ data, selectGroups: true, onEmit: vi.fn(), locate: port, domain: { transform: { x: 'log' } } });
    lay(chart.svg());
    expect(ask(port, 'Zero')).toMatchObject({ found: false, reason: 'not-drawn' });
  });

  it('an entry whose middle lies past the drawing\'s edge cannot be pressed there', () => {
    const port = locatePort();
    const long = 'x'.repeat(200);
    const chart = show({ data: points([long, 'b']), selectGroups: true, onEmit: vi.fn(), locate: port, width: 300 });
    lay(chart.svg());
    expect(ask(port, long)).toMatchObject({ found: false, reason: 'not-drawn' });
    expect(ask(port, 'b').found).toBe(true);
  });

  it('a legend that takes no press is no place: the chart does not answer a category', () => {
    const port = locatePort();
    const chart = show({ data: points(TEAMS), locate: port });
    lay(chart.svg());
    expect(ask(port, 'East')).toMatchObject({ found: false, reason: 'not-answered' });
  });
});

describe('the press as a recorded act, through a real session', () => {
  const ROWS = [
    { id: 'a', price: 1, weight: 2, team: 'East' },
    { id: 'b', price: 2, weight: 3, team: 'West' },
    { id: 'c', price: 3, weight: 1, team: 'East' },
  ];

  it('the session\'s log holds the same act a press on that category\'s bar makes; a second press clears it', async () => {
    const session = buildDashboard({
      data: { d: { rows: ROWS, key: 'id' } },
      defaultTable: 'd',
      actors: { dots: { actor: 'user', label: 'Price by weight' }, bars: { actor: 'user', label: 'Teams' } },
      encodings: [
        { viewId: 'dots', chartKind: 'scatter', channels: ['x', 'y', 'color'], initial: { x: 'price', y: 'weight', color: 'team' } },
        { viewId: 'bars', chartKind: 'bar', channels: ['category'], initial: { category: 'team' } },
      ],
    }).createSession();
    const view = createSessionView(sessionSource(session), { as: 'user' });
    await view.refresh();
    const data: ScatterDatum[] = ROWS.map((r) => ({ id: r.id, x: r.price, y: r.weight, category: r.team, row: r, rowIds: [r.id] }));
    const draw = () => (
      <>
        <VizScatter viewId="dots" data={data} encoding={{ x: 'price', y: 'weight', color: 'team' }} selectGroups selection={selectionForView(view.getState().selections, 'dots')} onEmit={(e) => void view.emit('dots', e)} />
        <VizBar viewId="bars" field="team" data={[{ category: 'East', count: 2 }, { category: 'West', count: 1 }]} selection={selectionForView(view.getState().selections, 'bars')} onEmit={(e) => void view.emit('bars', e)} />
      </>
    );
    const mounted = render(draw());
    const press = async (el: Element) => {
      await act(async () => {
        fireEvent.click(el);
      });
      await act(async () => {
        await view.refresh();
      });
      mounted.rerender(draw());
    };
    const entry = () => within(mounted.container.querySelector('.vzf-scatter-legend') as HTMLElement).getByRole('button', { name: /^select East / });
    const said = (r: (typeof session.log.records)[number]) => [r.kind, r.field, r.value, r.predicateSQL];
    await press(entry());
    const fromLegend = session.log.records.at(-1)!;
    expect(fromLegend.viewId).toBe('dots');
    expect(entry().getAttribute('aria-pressed')).toBe('true');
    await press(mounted.container.querySelector('svg.vzf-bar [aria-label^="select East"]')!);
    const fromBar = session.log.records.at(-1)!;
    expect(fromBar.viewId).toBe('bars');
    expect(said(fromLegend)).toEqual(said(fromBar));
    expect(said(fromLegend)).toEqual(['point', 'team', 'East', `("team" IN ('East'))`]);
    await press(entry());
    expect(session.log.records.at(-1)!).toMatchObject({ viewId: 'dots', value: null });
  });
});

describe('from a recorded pick to the entry a pointer presses', () => {
  it('placementOf a pick of a group asks the chart, and the chart answers with that entry\'s box', () => {
    const port = locatePort();
    const { container } = render(<VizScatter viewId="dots" data={points(TEAMS)} colorField="team" selectGroups onEmit={vi.fn()} locate={port} />);
    const svg = container.querySelector('svg')!;
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 520, height: 340 }) as DOMRect;
    const views = (id: string): ViewOnScreen | undefined => (id === 'dots' ? { locate: port, element: '#dots', shows: { x: 'x', y: 'y' }, colorField: 'team' } : undefined);
    const answer = placementOf({ verb: 'select', viewId: 'dots', field: 'team', value: 'West', cause: {} } as unknown as RecordedAct, views);
    if (!answer.placed || answer.placement.target.on !== 'chart') throw new Error('expected a place on the chart');
    const place = answer.placement.target.locate.locate(answer.placement.target.question);
    const west = within(container.querySelector('.vzf-scatter-legend') as HTMLElement).getByRole('button', { name: /^select West / });
    const [tx, ty] = west.getAttribute('transform')!.match(/-?[\d.]+/g)!.map(Number) as [number, number];
    const hit = west.querySelector('.vzf-key-hit')!;
    expect(place).toEqual({ found: true, kind: 'box', box: { left: tx - 2, top: ty - 2, width: Number(hit.getAttribute('width')), height: Number(hit.getAttribute('height')) } });
  });
});
