// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { VizBar, PAD } from './VizBar.js';
import type { ColumnView } from '../adapter/types.js';
import { selectionForView, clausePredicate } from '../contract/selection.js';
import { ambiguousSlotNote } from '../primitives/slotValues.js';

afterEach(cleanup);

const data = [
  { category: 'Casual', count: 4 },
  { category: 'Formal', count: 9 },
  { category: 'Party', count: 2 },
];

const COLS: ColumnView[] = [
  { field: 'price', type: 'number' },
  { field: 'category', type: 'string' },
];

describe('VizBar', () => {
  it('emits a point on Enter and on Space, preventing default', () => {
    const onEmit = vi.fn();
    render(<VizBar data={data} field="category" onEmit={onEmit} />);
    const rect = screen.getByRole('button', { name: /select Casual/ });
    const enterOk = fireEvent.keyDown(rect, { key: 'Enter' });
    expect(onEmit).toHaveBeenCalledWith({ rawValue: 'Casual', encoding: { kind: 'point', field: 'category' } });
    expect(enterOk).toBe(false);

    onEmit.mockClear();
    const spaceOk = fireEvent.keyDown(rect, { key: ' ' });
    expect(onEmit).toHaveBeenCalledWith({ rawValue: 'Casual', encoding: { kind: 'point', field: 'category' } });
    expect(spaceOk).toBe(false);
  });

  it('ignores non-activation keys on a bar', () => {
    const onEmit = vi.fn();
    render(<VizBar data={data} field="category" onEmit={onEmit} />);
    const rect = screen.getByRole('button', { name: /select Casual/ });
    const ok = fireEvent.keyDown(rect, { key: 'a' });
    expect(onEmit).not.toHaveBeenCalled();
    expect(ok).toBe(true);
  });

  it('appends the className prop to the chart svg', () => {
    const { container } = render(<VizBar data={data} className="my-extra" />);
    const svg = container.querySelector('svg.vzf-bar')!;
    expect(svg.getAttribute('class')).toBe('vzf-chart vzf-bar my-extra');
  });

  it('uses colorOf for bar fill when provided', () => {
    const colorOf = vi.fn((c: string) => (c === 'Formal' ? '#ff0000' : '#00ff00'));
    const { container } = render(<VizBar data={data} colorOf={colorOf} />);
    const rects = container.querySelectorAll('rect.vzf-barrect');
    expect(colorOf).toHaveBeenCalledWith('Casual');
    expect(colorOf).toHaveBeenCalledWith('Formal');
    const formalRect = Array.from(rects).find((r) => r.getAttribute('aria-label')?.includes('Formal'))!;
    expect(formalRect.getAttribute('fill')).toBe('#ff0000');
  });

  it('picking a column in the encoding picker fires onReencode and closes the picker', () => {
    const onReencode = vi.fn();
    render(<VizBar viewId="mybar" data={data} field="category" columns={COLS} onReencode={onReencode} />);
    fireEvent.click(screen.getByRole('button', { name: /Encode the category axis/ }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /price/ }));
    expect(onReencode).toHaveBeenCalledWith('mybar', 'category', 'price');
    // the picker's own onClose (setPickerChannel(null)) fired too
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('slants and clips ticks that are wider than their band, hiding values that would collide', () => {
    const long = Array.from({ length: 12 }, (_, i) => ({ category: `Carbapenemase-producing Enterobacterales ${String(i)}`, count: 6020 + i }));
    const { container } = render(<VizBar data={long} field="disease" width={240} height={300} />);
    const ticks = [...container.querySelectorAll('text.vzf-tick')];
    expect(ticks).toHaveLength(12);
    for (const tick of ticks) {
      expect(tick.getAttribute('transform')).toMatch(/^rotate\(-40 /);
      expect(tick.getAttribute('text-anchor')).toBe('end');
      expect(tick.textContent?.endsWith('…')).toBe(true);
      expect(tick.querySelector('title')?.textContent).toMatch(/^Carbapenemase-producing Enterobacterales/);
    }
    // a 4-digit value needs ~26px; twelve bands in 240px minus padding leave ~15px each — and values are all-or-nothing
    expect(container.querySelectorAll('text.vzf-barval')).toHaveLength(0);
    // the first tick has the least room to its left, so it is clipped shortest — never run off the edge
    const texts = ticks.map((tick) => tick.textContent ?? '');
    expect(texts[0]!.length).toBeLessThan(texts[11]!.length);
    // the axis moved up to make room: it sits SLANT_PAD higher than the flat layout's
    expect(container.querySelector('line.vzf-axis')?.getAttribute('y1')).toBe(String(300 - 48 - 40));
  });

  it('omits EVERY value label when any one would collide — never only the wide (large) ones', () => {
    const mixed = [
      { category: 'a', count: 0 },
      { category: 'b', count: 88344 },
      { category: 'c', count: 0 },
    ];
    const { container } = render(<VizBar data={mixed} field="k" width={110} height={200} />);
    // three bands of ~19px: '0' fits, '88344' (33px) does not → none are drawn
    expect(container.querySelectorAll('text.vzf-barval')).toHaveLength(0);
  });

  it('keeps ticks flat and whole when they fit, and shows the values', () => {
    const { container } = render(<VizBar data={data} field="category" width={360} height={340} />);
    for (const tick of container.querySelectorAll('text.vzf-tick')) {
      expect(tick.getAttribute('transform')).toBeNull();
      expect(tick.querySelector('title')).toBeNull();
    }
    expect(container.querySelectorAll('text.vzf-barval')).toHaveLength(3);
    expect(container.querySelector('line.vzf-axis')?.getAttribute('y1')).toBe(String(340 - 48));
  });

  it('slants every label once one does not fit: no row is half flat, half slanted', () => {
    const mixed = ['Phoenix', 'Los Angeles', 'San Diego'].map((category) => ({ category, count: 4 }));
    const slants = (width: number): boolean[] => {
      const { container, unmount } = render(<VizBar data={mixed} field="airport" width={width} height={300} />);
      const ticks = [...container.querySelectorAll('text.vzf-tick')].map((tick) => tick.getAttribute('transform') !== null);
      unmount();
      return ticks;
    };
    // 'Los Angeles' needs 66px and 'Phoenix' 42: at 60px a band only the first is too wide
    expect(slants(240)).toEqual([true, true, true]);
    expect(slants(360)).toEqual([false, false, false]);
  });

  it.each([
    ['over wide bands', 480, 340, ['North region retail', 'North region wholesale', 'North region direct to consumer sales'], ['North region retail', 'North region wholesale', 'North region direct t…']],
    ['on a short chart, whose slant would hold two letters', 200, 104, ['East', 'West', 'Northern region'], ['East', 'West', 'Northe…']],
  ])('no name is cut because its neighbour is long: %s', (_, width, height, names, drawn) => {
    const { container } = render(<VizBar data={names.map((category, i) => ({ category, count: i + 1 }))} field="region" width={width} height={height} />);
    const ticks = [...container.querySelectorAll('text.vzf-tick')];
    expect(ticks.map((tick) => tick.getAttribute('transform'))).toEqual([null, null, null]);
    expect(ticks.map((tick) => tick.lastChild?.textContent)).toEqual(drawn);
    // the whole name stays under the pointer exactly where it was cut
    expect(ticks.map((tick) => tick.querySelector('title')?.textContent)).toEqual(names.map((name, i) => (drawn[i] === name ? undefined : name)));
    // a level row costs the plot nothing
    expect(container.querySelector('line.vzf-axis')?.getAttribute('y1')).toBe(String(height - 48));
  });

  it('a short chart gives the slant only the room it has — no bar ever gets a negative height', () => {
    const long = Array.from({ length: 10 }, (_, i) => ({ category: `Carbapenemase-producing Enterobacterales ${String(i)}`, count: 10 + i }));
    const { container } = render(<VizBar data={long} field="disease" width={200} height={100} />);
    for (const rect of container.querySelectorAll('rect.vzf-barrect')) expect(Number(rect.getAttribute('height'))).toBeGreaterThanOrEqual(0);
    // the axis sits so that the plot keeps MIN_PLOT (40px): 100 - 20 (top) - 40 = axis at 60 → padB 40 < PAD.b, so PAD.b wins
    expect(container.querySelector('line.vzf-axis')?.getAttribute('y1')).toBe(String(100 - 48));
    expect(container.querySelectorAll('text.vzf-tick[transform]').length).toBe(10);
  });

  it('a slanted label the room can hold stays whole — slanted, but no ellipsis and no title', () => {
    // 'Salmonellosis' is 13 chars = 78px: wider than a ~26px band, narrower than the 56px slant room (~87px)
    const mid = Array.from({ length: 12 }, (_, i) => ({ category: `Salmonellosi${String.fromCharCode(65 + i)}`, count: 5 }));
    const { container } = render(<VizBar data={mid} field="disease" width={360} height={340} />);
    const ticks = [...container.querySelectorAll('text.vzf-tick')];
    expect(ticks).toHaveLength(12);
    // every tick slants; the ones with room to their LEFT stay whole (the leftmost is bounded by the chart's edge)
    for (const tick of ticks) expect(tick.getAttribute('transform')).toMatch(/^rotate\(-40 /);
    for (const tick of ticks.slice(3)) {
      expect(tick.textContent?.endsWith('…')).toBe(false);
      expect(tick.querySelector('title')).toBeNull();
    }
    expect(ticks[0]?.textContent?.endsWith('…')).toBe(true);
    expect(ticks[0]?.querySelector('title')?.textContent).toBe('SalmonellosiA');
  });
});

describe('SET-1 — deselect, shift-click sets, drag runs (VizBar)', () => {
  const sel = (value: unknown, kind: 'point' | 'match' = 'match') => selectionForView([{ viewId: 'bar', field: 'category', kind, value }], 'bar');
  it('clicking the selected bar again CLEARS (rawValue null); clicking another bar selects it as a point', () => {
    const onEmit = vi.fn();
    render(<VizBar viewId="bar" data={data} field="category" selection={sel('Casual', 'point')} onEmit={onEmit} />);
    fireEvent.click(screen.getByRole('button', { name: /select Casual/ }));
    expect(onEmit).toHaveBeenLastCalledWith({ rawValue: null, encoding: { kind: 'point', field: 'category' } });
    fireEvent.click(screen.getByRole('button', { name: /select Formal/ }));
    expect(onEmit).toHaveBeenLastCalledWith({ rawValue: 'Formal', encoding: { kind: 'point', field: 'category' } });
  });
  it('shift-click adds to the view\'s own set (a point promotes to a set); every value in the set is outlined; an exclude-set is dashed', () => {
    const onEmit = vi.fn();
    const { container, rerender } = render(<VizBar viewId="bar" data={data} field="category" selection={sel('Casual', 'point')} onEmit={onEmit} />);
    fireEvent.click(screen.getByRole('button', { name: /select Formal/ }), { shiftKey: true });
    expect(onEmit).toHaveBeenLastCalledWith({ rawValue: { values: ['Casual', 'Formal'] }, encoding: { kind: 'match', field: 'category' } });
    rerender(<VizBar viewId="bar" data={data} field="category" selection={sel({ values: ['Casual', 'Formal'] })} onEmit={onEmit} />);
    expect(container.querySelectorAll('rect.vzf-selected')).toHaveLength(2);
    // Enter with shift is the keyboard spelling of the same act; a plain Enter on a set member narrows to a point
    fireEvent.keyDown(screen.getByRole('button', { name: /select Party/ }), { key: 'Enter', shiftKey: true });
    expect(onEmit).toHaveBeenLastCalledWith({ rawValue: { values: ['Casual', 'Formal', 'Party'] }, encoding: { kind: 'match', field: 'category' } });
    fireEvent.keyDown(screen.getByRole('button', { name: /select Party/ }), { key: 'Enter' });
    expect(onEmit).toHaveBeenLastCalledWith({ rawValue: 'Party', encoding: { kind: 'point', field: 'category' } });
    rerender(<VizBar viewId="bar" data={data} field="category" selection={sel({ values: ['Casual'], exclude: true })} onEmit={onEmit} />);
    expect(container.querySelectorAll('rect.vzf-excluded')).toHaveLength(1);
    expect(container.querySelectorAll('rect.vzf-selected')).toHaveLength(0);
  });
  it('a drag from one bar to another selects the RUN between them as a match (in data order, either direction); a click stays a click', () => {
    const onEmit = vi.fn();
    const { container } = render(<VizBar viewId="bar" data={data} field="category" onEmit={onEmit} width={360} />);
    const svg = container.querySelector('svg')!;
    const bars = () => screen.getAllByRole('button', { name: /^select / });
    // three bands over a 360px chart (38px left pad, 14px right): centres at ~89, ~192, ~295 — in viewBox units (jsdom measures nothing).
    // jsdom has no PointerEvent, so a positioned move is a MouseEvent wearing the pointermove type (React reads clientX off it)
    const move = (i: number) => {
      const ev = new window.MouseEvent('pointermove', { clientX: 38 + (i + 0.5) * ((360 - 38 - 14) / 3), bubbles: true });
      Object.defineProperty(ev, 'pointerId', { value: 1 });
      fireEvent(svg, ev);
    };
    move(1); // a stray move with no run in flight is nothing
    fireEvent.pointerDown(bars()[0]!);
    fireEvent.pointerMove(svg); // a move that carries no position says nothing
    move(1);
    move(2);
    move(2); // the same band again is nothing
    fireEvent.pointerUp(svg);
    expect(onEmit).toHaveBeenLastCalledWith({ rawValue: { values: ['Casual', 'Formal', 'Party'] }, encoding: { kind: 'match', field: 'category' } });
    onEmit.mockClear();
    fireEvent.pointerDown(bars()[2]!);
    move(0);
    fireEvent.pointerUp(svg);
    expect(onEmit).toHaveBeenLastCalledWith({ rawValue: { values: ['Casual', 'Formal', 'Party'] }, encoding: { kind: 'match', field: 'category' } });
    onEmit.mockClear();
    fireEvent.pointerDown(bars()[1]!);
    fireEvent.pointerUp(svg); // press and release on one bar: no run — the click handler owns it
    expect(onEmit).not.toHaveBeenCalled();
    fireEvent.pointerDown(bars()[0]!);
    move(1);
    fireEvent.pointerLeave(svg); // the pointer left the chart: the run is abandoned
    fireEvent.pointerUp(svg);
    fireEvent.pointerDown(bars()[0]!);
    fireEvent.pointerCancel(svg); // a cancelled touch is abandoned too
    fireEvent.pointerUp(svg);
    expect(onEmit).not.toHaveBeenCalled();
  });

  it('only the first button draws a run, and the page takes no part of it: another button, or Ctrl (a Mac’s menu), selects nothing', () => {
    const onEmit = vi.fn();
    const { container, rerender } = render(<VizBar viewId="bar" data={data} field="category" onEmit={onEmit} width={360} />);
    const svg = container.querySelector('svg')!;
    // jsdom has no PointerEvent: a MouseEvent wearing the type, with a pointer's id
    const send = (el: Element, type: string, init: MouseEventInit) => {
      const ev = new window.MouseEvent(type, { bubbles: true, cancelable: true, ...init });
      Object.defineProperty(ev, 'pointerId', { value: 1 });
      fireEvent(el, ev);
    };
    const pageSelects = (): boolean => svg.dispatchEvent(new Event('selectstart', { bubbles: true, cancelable: true }));
    const drag = (init: MouseEventInit, during: () => void = () => undefined): void => {
      send(screen.getByRole('button', { name: /select Casual/ }), 'pointerdown', { clientX: 89, ...init });
      send(svg, 'pointermove', { clientX: 192, ...init });
      during();
      send(svg, 'pointerup', { clientX: 192, ...init });
    };
    for (const [other, init] of [['the right button', { button: 2 }], ['the wheel', { button: 1 }], ['Ctrl', { button: 0, ctrlKey: true }]] as const) {
      drag(init, () => expect(pageSelects(), other).toBe(true));
      expect(onEmit, other).not.toHaveBeenCalled();
    }
    // the chart's own drag: the page starts no selection until the release, and the run lands
    drag({ button: 0 }, () => expect(pageSelects()).toBe(false));
    expect(pageSelects()).toBe(true);
    expect(onEmit.mock.calls).toEqual([[{ rawValue: { values: ['Casual', 'Formal'] }, encoding: { kind: 'match', field: 'category' } }]]);
    // a chart nobody can act on reads no drag, so the page keeps its own
    rerender(<VizBar viewId="bar" data={data} field="category" width={360} />);
    const bar = container.querySelector('.vzf-mark, rect')!;
    send(bar, 'pointerdown', { button: 0, clientX: 89 });
    expect(pageSelects()).toBe(true);
  });

  it('a run whose bars vanished under it (the data changed mid-drag) selects nothing rather than guessing', () => {
    const onEmit = vi.fn();
    const { container, rerender } = render(<VizBar viewId="bar" data={data} field="category" onEmit={onEmit} width={360} />);
    const svg = container.querySelector('svg')!;
    fireEvent.pointerDown(screen.getByRole('button', { name: /select Casual/ }));
    const ev = new window.MouseEvent('pointermove', { clientX: 300, bubbles: true });
    Object.defineProperty(ev, 'pointerId', { value: 1 });
    fireEvent(svg, ev);
    rerender(<VizBar viewId="bar" data={data.slice(1)} field="category" onEmit={onEmit} width={360} />);
    fireEvent.pointerUp(svg);
    expect(onEmit).not.toHaveBeenCalled();
  });

  it('a plain click on a member of an EXCLUDE-set removes it from the set — the polarity never flips from a click', () => {
    const onEmit = vi.fn();
    const excluded = selectionForView([{ viewId: 'bar', field: 'category', kind: 'match', value: { values: ['Casual', 'Formal'], exclude: true } }], 'bar');
    render(<VizBar viewId="bar" data={data} field="category" selection={excluded} onEmit={onEmit} />);
    fireEvent.click(screen.getByRole('button', { name: /select Casual/ }));
    expect(onEmit).toHaveBeenLastCalledWith({ rawValue: { values: ['Formal'], exclude: true }, encoding: { kind: 'match', field: 'category' } });
    fireEvent.click(screen.getByRole('button', { name: /select Party/ })); // not a member: a plain point select
    expect(onEmit).toHaveBeenLastCalledWith({ rawValue: 'Party', encoding: { kind: 'point', field: 'category' } });
    expect(screen.getByRole('button', { name: /select Casual/ }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole('button', { name: /select Casual/ }).getAttribute('aria-label')).toMatch(/— excluded$/);
  });

  it('with a measured chart (a real layout) the pointer x is scaled from screen to viewBox units, and a real drag captures the pointer ONCE', () => {
    const onEmit = vi.fn();
    const { container } = render(<VizBar viewId="bar" data={data} field="category" onEmit={onEmit} width={360} />);
    const svg = container.querySelector('svg')! as SVGSVGElement & { setPointerCapture: (id: number) => void; hasPointerCapture: (id: number) => boolean };
    // the chart is drawn twice as wide as its viewBox, 10px in from the left of the screen
    svg.getBoundingClientRect = () => ({ left: 10, top: 0, width: 720, height: 680, right: 730, bottom: 680, x: 10, y: 0, toJSON: () => ({}) });
    let captured = 0;
    svg.setPointerCapture = () => {
      captured += 1;
    };
    svg.hasPointerCapture = () => captured > 0;
    const move = (viewBoxX: number) => {
      const ev = new window.MouseEvent('pointermove', { clientX: 10 + viewBoxX * 2, bubbles: true });
      Object.defineProperty(ev, 'pointerId', { value: 7 });
      fireEvent(svg, ev);
    };
    fireEvent.pointerDown(screen.getByRole('button', { name: /select Casual/ }));
    move(38 + 1.5 * ((360 - 38 - 14) / 3)); // the second band, in viewBox units — scaled back from screen px
    move(38 + 2.5 * ((360 - 38 - 14) / 3)); // the third: the pointer is already captured, no second capture
    fireEvent.pointerUp(svg);
    expect(captured).toBe(1);
    expect(onEmit).toHaveBeenLastCalledWith({ rawValue: { values: ['Casual', 'Formal', 'Party'] }, encoding: { kind: 'match', field: 'category' } });
  });

  it('a highlight draws each named bar’s part solid over its muted total; a bar it does not name, or names over its total, is not known; none when no highlight is given', () => {
    const { container, rerender } = render(<VizBar viewId="bar" data={data} field="category" highlight={[{ category: 'Formal', count: 3 }, { category: 'Party', count: 99 }]} width={360} height={340} />);
    const totals = [...container.querySelectorAll('rect.vzf-barrect')].map((r) => Number(r.getAttribute('height')));
    const contexts = [...container.querySelectorAll('rect.vzf-share-context')];
    expect(contexts).toHaveLength(3); // one per bar: the total stays, muted
    expect(contexts.map((r) => Number(r.getAttribute('height')))).toEqual(totals);
    // Casual: not named while others are — not known, never zero. Party: 99 of 2 — not known, never clamped to 2
    expect(contexts.map((r) => r.parentElement!.querySelector('path.vzf-share-unknown') !== null)).toEqual([true, false, true]);
    const parts = [...container.querySelectorAll('rect.vzf-share-part')];
    expect(parts).toHaveLength(1); // Formal alone has a known part: 3 of 9, a third of its total
    expect(Number(parts[0]!.getAttribute('height'))).toBeCloseTo(totals[1]! / 3, 9);
    expect([...container.querySelectorAll('text.vzf-barval')].map((t) => t.textContent)).toEqual(['? of 4', '3 of 9', '? of 2']);
    rerender(<VizBar viewId="bar" data={data} field="category" width={360} height={340} />);
    expect(container.querySelectorAll('[class^="vzf-share"]')).toHaveLength(0);
    expect([...container.querySelectorAll('text.vzf-barval')].map((t) => t.textContent)).toEqual(['4', '9', '2']);
  });
});

describe('the accessible name (the prose plane\'s altShort)', () => {
  it('takes ariaLabel over its own construction line', () => {
    const { container } = render(<VizBar data={data} field="category" ariaLabel="Cases by report state" />);
    expect(container.querySelector('[role="group"]')!.getAttribute('aria-label')).toBe('Cases by report state'); // a group: its marks are buttons, and must stay reachable
  });
});

describe("VizBar — its own COUNT axis, the FIRST scale of a two-scale frame (axes: 'y')", () => {
  /** The vertical stroke of the count axis — the element the stylesheet paints with the scale's hue. */
  const axisLineOf = (container: Element): Element | undefined =>
    [...container.querySelectorAll('line.vzf-axis')].find((l) => l.getAttribute('x1') === l.getAttribute('x2'));
  /** A baseline is a HORIZONTAL axis stroke running across the plot (a 4px tick is not one). */
  const baselinesOf = (container: Element): Element[] =>
    [...container.querySelectorAll('line.vzf-axis')].filter((l) => l.getAttribute('y1') === l.getAttribute('y2') && Math.abs(Number(l.getAttribute('x2')) - Number(l.getAttribute('x1'))) > 4);
  const ticksOf = (container: Element): (string | null)[] => [...container.querySelectorAll('text.vzf-tick')].map((t) => t.textContent);

  it("draws the count axis on the LEFT, ticked from ZERO to the ceiling the bars are drawn against — and no category axis, no label, no baseline of its own", () => {
    const { container } = render(<VizBar data={data} field="category" width={360} height={340} axes="y" />);
    const axis = axisLineOf(container)!;
    // at the plot's left edge — this chart's own margin, which the frame aligns every layer's plot by
    expect(axis.getAttribute('x1')).toBe(String(PAD.l));
    expect(Number(axis.getAttribute('y1'))).toBeLessThan(Number(axis.getAttribute('y2')));
    // round values from zero up to the tallest bar's count (9), placed by the bars' own scale
    expect(ticksOf(container)).toEqual(['0', '2', '4', '6', '8']);
    expect([...container.querySelectorAll('text.vzf-tick')].every((t) => t.getAttribute('text-anchor') === 'end')).toBe(true);
    // the zero tick sits on the plot floor and a tick of 8 stands 8/9 of the way to its top — the bars' own geometry
    const at = (label: string): number => Number([...container.querySelectorAll('text.vzf-tick')].find((t) => t.textContent === label)!.getAttribute('y'));
    expect(at('0')).toBeGreaterThan(at('8'));
    const [top, floor] = [Number(axis.getAttribute('y1')), Number(axis.getAttribute('y2'))];
    expect(at('0') - 3).toBeCloseTo(floor, 6);
    expect(at('8') - 3).toBeCloseTo(floor - ((floor - top) * 8) / 9, 6);
    expect(at('0')).toBeCloseTo(Number(axis.getAttribute('y2')) + 3, 5);
    // the category axis is the FRAME's: no baseline, no category ticks, no interactive axis label
    expect(baselinesOf(container)).toHaveLength(0);
    expect(container.querySelectorAll('.vzf-axis-group')).toHaveLength(0);
    expect(ticksOf(container)).not.toContain('Casual');
  });

  it("a bar on its own draws NO count axis — `axes: true` is the picture it always drew, and `axes: 'y'` only ADDS the edge a two-scale frame needs", () => {
    const own = render(<VizBar data={data} field="category" width={360} height={340} />).container;
    expect(axisLineOf(own)).toBeUndefined(); // its numbers ride ON the bars (`showValues`); the plot is theirs
    expect(baselinesOf(own)).toHaveLength(1); // its own category baseline, as ever
    expect(own.querySelectorAll('.vzf-axis-group')).toHaveLength(1);
    cleanup();
    // …and `false` still draws neither: the frame's merged guide is the whole stack's
    const none = render(<VizBar data={data} field="category" width={360} height={340} axes={false} />).container;
    expect(axisLineOf(none)).toBeUndefined();
    expect(baselinesOf(none)).toHaveLength(0);
  });

  it("gives up no plot room for category labels it does not draw: with axes: 'y' the bars are the ones axes={false} draws, slanted labels or not", () => {
    // long names that WOULD slant (and take 40px of plot) if this chart were drawing its category ticks
    const long = [{ category: 'Extremely Formal Wear', count: 4 }, { category: 'Weekend Casual Wear', count: 9 }];
    const bars = (container: Element): string[] => [...container.querySelectorAll('rect.vzf-barrect')].map((r) => `${r.getAttribute('y') ?? ''}/${r.getAttribute('height') ?? ''}`);
    const own = render(<VizBar data={long} field="category" width={240} height={340} axes="y" />).container;
    const withY = bars(own);
    cleanup();
    const bare = render(<VizBar data={long} field="category" width={240} height={340} axes={false} />).container;
    expect(withY).toEqual(bars(bare));
  });
});

describe('VizBar — the ink of its scale (the left edge of a two-scale frame)', () => {
  const HUE = 'var(--vzf-scale-left)';
  /** Every element the hue is meant to reach: the count axis line and each of its ticks' groups. */
  const hued = (container: Element): string[] => [...container.querySelectorAll('[style*="--vzf-scale-hue"]')].map((el) => el.getAttribute('style') ?? '');

  it('absent: byte-identical to the chart before hues existed — and a hue reaches EXACTLY the axis and the bars, nothing else', () => {
    const withHue = render(<VizBar data={data} field="category" width={360} height={340} axes="y" scaleHue={HUE} />).container.innerHTML;
    cleanup();
    const plain = render(<VizBar data={data} field="category" width={360} height={340} axes="y" />).container.innerHTML;
    // take the hue back out — off the axis parts, and the brand back on the bars — and the markup IS the
    // markup this chart drew before the prop existed: the hue moved no pixel and no attribute
    const stripped = withHue.replaceAll(` style="--vzf-scale-hue: ${HUE};"`, '').replaceAll(HUE, 'var(--vzf-brand)');
    expect(stripped).toBe(plain);
  });

  it('present: the count axis line, every one of its ticks AND the bars are drawn in it', () => {
    const { container } = render(<VizBar data={data} field="category" width={360} height={340} axes="y" scaleHue={HUE} />);
    const axis = [...container.querySelectorAll('line.vzf-axis')].find((l) => l.getAttribute('x1') === l.getAttribute('x2'))!;
    expect(axis.getAttribute('style')).toBe(`--vzf-scale-hue: ${HUE};`);
    // the axis line plus one hued group per tick (5) — the stylesheet spends the variable per element
    expect(hued(container)).toHaveLength(1 + 5);
    expect([...container.querySelectorAll('rect.vzf-barrect')].map((r) => r.getAttribute('fill'))).toEqual([HUE, HUE, HUE]);
  });

  it('a chart whose bars are already NAMED by a colour keeps those colours and takes the hue on its axis alone — identity is never colour-alone', () => {
    const colorOf = (category: string): string => (category === 'Casual' ? '#111111' : '#222222');
    const { container } = render(<VizBar data={data} field="category" width={360} height={340} axes="y" scaleHue={HUE} colorOf={colorOf} />);
    expect([...container.querySelectorAll('rect.vzf-barrect')].map((r) => r.getAttribute('fill'))).toEqual(['#111111', '#222222', '#222222']);
    const axis = [...container.querySelectorAll('line.vzf-axis')].find((l) => l.getAttribute('x1') === l.getAttribute('x2'))!;
    expect(axis.getAttribute('style')).toBe(`--vzf-scale-hue: ${HUE};`);
  });
});

describe('VizBar — A SLOT IS A NAME FOR A VALUE: a band over a column that is not text', () => {
  /**
   * The bar is the named twin of the band line's gestures: `slotPress`/`slotValues` are the ONE owner
   * both ask, so one pixel over one band cannot mean two things. The defect is the same one measured
   * on the line — a clause spelled from the labels lands on the record and keeps no row.
   */
  const NUMBERS = [
    { category: '1', cell: 1, count: 4 },
    { category: '2', cell: 2, count: 9 },
    { category: '3', cell: 3, count: 2 },
  ];
  const ROWS = [{ resnum: 1 }, { resnum: 2 }, { resnum: 3 }];
  /** Move the pointer into band `i` of `count` — the file's own positioned-move helper, in viewBox units. */
  const mover = (svg: Element, count: number, width = 360) => (i: number) => {
    const ev = new window.MouseEvent('pointermove', { clientX: PAD.l + (i + 0.5) * ((width - PAD.l - PAD.r) / count), bubbles: true });
    Object.defineProperty(ev, 'pointerId', { value: 1 });
    fireEvent(svg, ev);
  };

  it('A CLICK lands the slot\'s own value — a number, not its spelling — and the ROWS narrow to it', () => {
    const onEmit = vi.fn();
    render(<VizBar data={NUMBERS} field="resnum" onEmit={onEmit} />);
    fireEvent.click(screen.getByRole('button', { name: /select 2/ }));
    expect(onEmit).toHaveBeenLastCalledWith({ rawValue: 2, encoding: { kind: 'point', field: 'resnum' } });
    const keeps = clausePredicate('point', 'resnum', 2);
    expect(ROWS.filter(keeps)).toEqual([{ resnum: 2 }]);
    // …and the clause the chart used to land keeps NOTHING, which is the defect in one line
    expect(ROWS.filter(clausePredicate('point', 'resnum', '2'))).toEqual([]);
  });

  it('A SHIFT-CLICK keeps the set TYPED as it grows — the value added is the column\'s own', () => {
    const onEmit = vi.fn();
    render(<VizBar viewId="bar" data={NUMBERS} field="resnum" selection={selectionForView([{ viewId: 'bar', field: 'resnum', kind: 'point', value: 1 }], 'bar')} onEmit={onEmit} />);
    fireEvent.click(screen.getByRole('button', { name: /select 2/ }), { shiftKey: true });
    expect(onEmit).toHaveBeenLastCalledWith({ rawValue: { values: [1, 2] }, encoding: { kind: 'match', field: 'resnum' } });
  });

  it('A DRAG-RUN lands the run\'s own values, and it is BYTE-IDENTICAL to what the band line lands for the same slots', () => {
    const onEmit = vi.fn();
    const { container } = render(<VizBar viewId="bar" data={NUMBERS} field="resnum" onEmit={onEmit} width={360} />);
    const svg = container.querySelector('svg')!;
    const move = mover(svg, 3);
    fireEvent.pointerDown(screen.getAllByRole('button', { name: /^select / })[0]!);
    move(1);
    fireEvent.pointerUp(svg);
    expect(onEmit).toHaveBeenLastCalledWith({ rawValue: { values: [1, 2] }, encoding: { kind: 'match', field: 'resnum' } });
    const keeps = clausePredicate('match', 'resnum', { values: [1, 2] });
    expect(ROWS.filter(keeps)).toHaveLength(2);
  });

  it('A SLOT THIS LAYER HAS NO ROW FOR IS NOT PRESSABLE AT ALL, which is why the click has no nothing-named arm: no mark, no target (the pointer-target law). A DRAG can still ride over one — and it is skipped rather than guessed at', () => {
    const onEmit = vi.fn();
    const { container } = render(<VizBar viewId="bar" data={NUMBERS} field="resnum" domain={{ categories: ['1', '2', '9', '3'] }} onEmit={onEmit} width={360} />);
    expect(screen.queryByRole('button', { name: /select 9/ })).toBeNull();
    const svg = container.querySelector('svg')!;
    const move = mover(svg, 4);
    fireEvent.pointerDown(screen.getAllByRole('button', { name: /^select / })[0]!);
    move(3); // across all four declared slots, "9" among them
    fireEvent.pointerUp(svg);
    expect(onEmit).toHaveBeenLastCalledWith({ rawValue: { values: [1, 2, 3] }, encoding: { kind: 'match', field: 'resnum' } });
  });

  it('A SLOT NAMING TWO VALUES is refused by name — the honest answer when a host breaks the one-row-per-category contract, instead of a clause keeping half the bar it drew', () => {
    // `BarDatum` is host-AGGREGATED (one row per category), so this is a contract the host broke; the
    // chart says which slot and which values rather than picking one of them
    const mixed = [
      { category: '1', cell: 1, count: 4 },
      { category: '1', cell: '1', count: 2 },
      { category: '2', cell: 2, count: 9 },
    ];
    const onEmit = vi.fn();
    render(<VizBar viewId="bar" data={mixed} field="resnum" onEmit={onEmit} width={360} />);
    fireEvent.click(screen.getAllByRole('button', { name: /^select 1/ })[0]!);
    expect(onEmit).not.toHaveBeenCalled();
    expect(document.querySelector('.vzf-live-region')!.textContent!.trim()).toBe(ambiguousSlotNote('1', [1, '1']));
  });

  it('BYTE IDENTITY: a band over a STRING column is untouched, cells or no cells — including the EMPTY slot a drag rides over', () => {
    const withCell = vi.fn();
    render(<VizBar data={data.map((d) => ({ ...d, cell: d.category }))} field="category" onEmit={withCell} />);
    fireEvent.click(screen.getByRole('button', { name: /select Formal/ }));
    cleanup();
    const withoutCell = vi.fn();
    render(<VizBar data={data} field="category" onEmit={withoutCell} />);
    fireEvent.click(screen.getByRole('button', { name: /select Formal/ }));
    expect(JSON.stringify(withCell.mock.calls[0]![0])).toBe(JSON.stringify(withoutCell.mock.calls[0]![0]));
    expect(withCell.mock.calls[0]![0]).toEqual({ rawValue: 'Formal', encoding: { kind: 'point', field: 'category' } });
    cleanup();
    // `endRun`'s own law, kept: a drag across a slot this layer has no row for still means that
    // category, because on a name band the name IS the value and there is nothing to guess
    const declared = vi.fn();
    const { container } = render(<VizBar viewId="bar" data={data} field="category" domain={{ categories: ['Casual', 'Smart', 'Formal', 'Party'] }} onEmit={declared} width={360} />);
    const svg = container.querySelector('svg')!;
    const move = mover(svg, 4);
    fireEvent.pointerDown(screen.getAllByRole('button', { name: /^select / })[0]!);
    move(2);
    fireEvent.pointerUp(svg);
    expect(declared).toHaveBeenLastCalledWith({ rawValue: { values: ['Casual', 'Smart', 'Formal'] }, encoding: { kind: 'match', field: 'category' } });
  });
});
