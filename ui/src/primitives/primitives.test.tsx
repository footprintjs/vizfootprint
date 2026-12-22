// @vitest-environment jsdom
/**
 * The primitives tier's own contract, tested at the primitive level (the
 * charts exercise them end to end; these pin the API semantics a consumer
 * composes against): the brush's completion discipline (clear vs tap vs
 * snap-or-nothing), point-select's click-again-clears three-way split, the
 * selection-consumption helpers, the re-encode two-mode dispatch, and the
 * shared date handling.
 */
import { describe, it, expect, vi, afterEach, beforeAll } from 'vitest';
import { act, render, fireEvent, cleanup } from '@testing-library/react';

beforeAll(() => {
  if (typeof window.PointerEvent === 'undefined') {
    class PE extends MouseEvent {
      pointerId: number;
      constructor(type: string, params: PointerEventInit = {}) {
        super(type, params);
        this.pointerId = params.pointerId ?? 1;
      }
    }
    (window as unknown as { PointerEvent: typeof PE }).PointerEvent = PE;
  }
});

import type { ChartEmission } from 'vizfootprint/selection';
import { useHorizontalBrush, BrushOverlay, type HorizontalBrush, type HorizontalBrushOptions } from './brush.js';
import { pointEmission, togglePointEmission, keyActivates, matchEmission, toggleInSetEmission, walkEmission, toggleWalkEmission } from './pointSelect.js';
import { selectedSet, markClass } from './useSelection.js';
import { useKeepPredicate, selectedValue, dimClass } from './useSelection.js';
import { useReencodePicker } from './reencode.js';
import { epochOf, dayOf } from './scales.js';
import { selectionForView } from '../contract/selection.js';

afterEach(cleanup);

// ── a minimal probe chart: the brush primitive on a bare svg ───────────────────

function Probe(props: Partial<HorizontalBrushOptions> & { onState?: (brushW: number | null) => void; onHook?: (hook: HorizontalBrush) => void }): JSX.Element {
  const hook = useHorizontalBrush({
    plotLeft: 10,
    plotRight: 110,
    width: 120,
    field: 'price',
    snap: props.snap ?? ((lo, hi) => [lo, hi]),
    onTap: props.onTap,
    onEmit: props.onEmit,
  });
  const { svgRef, brush, handlers } = hook;
  props.onState?.(brush ? brush.w : null);
  props.onHook?.(hook);
  return (
    <svg ref={svgRef} viewBox="0 0 120 60" {...handlers}>
      <g className="vzf-axis-group">
        <text x={60} y={55}>
          price
        </text>
      </g>
      <BrushOverlay brush={brush} y={5} height={40} />
    </svg>
  );
}

describe('useHorizontalBrush — the completion discipline', () => {
  it('a drag ≥4px emits the snapped interval and keeps the brush rectangle', () => {
    const onEmit = vi.fn();
    const { container } = render(<Probe onEmit={onEmit} />);
    const svg = container.querySelector('svg')!;
    fireEvent.pointerDown(svg, { clientX: 20, pointerId: 1 });
    fireEvent.pointerMove(svg, { clientX: 80, pointerId: 1 });
    fireEvent.pointerUp(svg, { clientX: 80, pointerId: 1 });
    expect(onEmit).toHaveBeenCalledWith({ rawValue: [20, 80], encoding: { kind: 'interval', field: 'price' } });
    expect(container.querySelector('rect.vzf-brush')).toBeTruthy(); // the drawn range persists
  });

  it('a sub-4px release emits the CLEARED interval by default and drops the rectangle', () => {
    const onEmit = vi.fn();
    const { container } = render(<Probe onEmit={onEmit} />);
    const svg = container.querySelector('svg')!;
    fireEvent.pointerDown(svg, { clientX: 50, pointerId: 1 });
    fireEvent.pointerUp(svg, { clientX: 52, pointerId: 1 });
    expect(onEmit).toHaveBeenCalledWith({ rawValue: null, encoding: { kind: 'interval', field: 'price' } });
    expect(container.querySelector('rect.vzf-brush')).toBeNull();
  });

  it.each([['the wheel', 1], ['the right button', 2]])('a click with %s is none of the chart\'s: the range stays', (_, button) => {
    const onEmit = vi.fn();
    const { container } = render(<Probe onEmit={onEmit} />);
    const svg = container.querySelector('svg')!;
    fireEvent.pointerDown(svg, { clientX: 20, pointerId: 1 });
    fireEvent.pointerUp(svg, { clientX: 80, pointerId: 1 });
    fireEvent.pointerDown(svg, { clientX: 50, pointerId: 1, button });
    fireEvent.pointerUp(svg, { clientX: 50, pointerId: 1, button });
    expect(onEmit.mock.calls.map(([emission]) => emission.rawValue)).toEqual([[20, 80]]);
    expect(container.querySelector('rect.vzf-brush')!.getAttribute('width')).toBe('60');
  });

  it('a chart-supplied onTap replaces the clear arm (the histogram gesture)', () => {
    const onEmit = vi.fn();
    const onTap = vi.fn();
    const { container } = render(<Probe onEmit={onEmit} onTap={onTap} />);
    const svg = container.querySelector('svg')!;
    fireEvent.pointerDown(svg, { clientX: 50, pointerId: 1 });
    fireEvent.pointerUp(svg, { clientX: 50, pointerId: 1 });
    expect(onTap).toHaveBeenCalledWith(50);
    expect(onEmit).not.toHaveBeenCalled();
  });

  it('snap returning null clears the brush and emits NOTHING (never fabricate)', () => {
    const onEmit = vi.fn();
    const { container } = render(<Probe onEmit={onEmit} snap={() => null} />);
    const svg = container.querySelector('svg')!;
    fireEvent.pointerDown(svg, { clientX: 20, pointerId: 1 });
    fireEvent.pointerUp(svg, { clientX: 90, pointerId: 1 });
    expect(onEmit).not.toHaveBeenCalled();
    expect(container.querySelector('rect.vzf-brush')).toBeNull();
  });

  it('drag coordinates clamp into [plotLeft, plotRight]', () => {
    const onEmit = vi.fn();
    const { container } = render(<Probe onEmit={onEmit} />);
    const svg = container.querySelector('svg')!;
    fireEvent.pointerDown(svg, { clientX: -40, pointerId: 1 });
    fireEvent.pointerUp(svg, { clientX: 400, pointerId: 1 });
    expect(onEmit).toHaveBeenCalledWith({ rawValue: [10, 110], encoding: { kind: 'interval', field: 'price' } });
  });

  it('a pointer-down inside .vzf-axis-group never starts a brush; stray moves/ups are inert', () => {
    const onEmit = vi.fn();
    const { container } = render(<Probe onEmit={onEmit} />);
    const svg = container.querySelector('svg')!;
    fireEvent.pointerDown(container.querySelector('.vzf-axis-group text')!, { clientX: 60, pointerId: 1 });
    expect(container.querySelector('rect.vzf-brush')).toBeNull();
    fireEvent.pointerMove(svg, { clientX: 80, pointerId: 1 }); // no drag in flight
    fireEvent.pointerUp(svg, { clientX: 80, pointerId: 1 });
    expect(onEmit).not.toHaveBeenCalled();
  });

  it.each([['a drag', 60], ['a press', 21]])('a pointer the browser takes back in the middle of %s selects nothing and clears nothing', (_, clientX) => {
    const onEmit = vi.fn();
    const onTap = vi.fn();
    const { container } = render(<Probe onEmit={onEmit} onTap={onTap} />);
    const svg = container.querySelector('svg')!;
    fireEvent.pointerDown(svg, { clientX: 20, pointerId: 1 });
    fireEvent.pointerMove(svg, { clientX, pointerId: 1 });
    fireEvent.pointerCancel(svg, { clientX, pointerId: 1 });
    expect(container.querySelector('rect.vzf-brush')).toBeNull();
    fireEvent.pointerUp(svg, { clientX, pointerId: 1 }); // late: the drag is gone
    expect(onEmit).not.toHaveBeenCalled();
    expect(onTap).not.toHaveBeenCalled();
  });

  it('a range that is still in force is drawn again when the drag over it is taken back', () => {
    const onEmit = vi.fn();
    const { container } = render(<Probe onEmit={onEmit} />);
    const svg = container.querySelector('svg')!;
    const band = (): (string | null)[] => ['x', 'width'].map((name) => container.querySelector('rect.vzf-brush')!.getAttribute(name));
    fireEvent.pointerDown(svg, { clientX: 20, pointerId: 1 });
    fireEvent.pointerUp(svg, { clientX: 80, pointerId: 1 });
    expect(onEmit).toHaveBeenCalledTimes(1);
    fireEvent.pointerDown(svg, { clientX: 50, pointerId: 2 });
    fireEvent.pointerMove(svg, { clientX: 60, pointerId: 2 });
    expect(band()).toEqual(['50', '10']);
    fireEvent.pointerCancel(svg, { clientX: 60, pointerId: 2 });
    expect(band()).toEqual(['20', '60']);
    expect(onEmit).toHaveBeenCalledTimes(1);
  });

  it('`drop` takes back the drag another gesture took over, and changes nothing between drags', () => {
    const onEmit = vi.fn();
    let hook!: HorizontalBrush;
    const { container } = render(<Probe onEmit={onEmit} onHook={(latest) => { hook = latest; }} />);
    const svg = container.querySelector('svg')!;
    const band = (): (string | null)[] => ['x', 'width'].map((name) => container.querySelector('rect.vzf-brush')!.getAttribute(name));
    fireEvent.pointerDown(svg, { clientX: 20, pointerId: 1 });
    fireEvent.pointerUp(svg, { clientX: 80, pointerId: 1 });
    act(() => hook.drop());
    expect(band()).toEqual(['20', '60']); // in force: no drag holds it
    fireEvent.pointerDown(svg, { clientX: 50, pointerId: 1 });
    fireEvent.pointerMove(svg, { clientX: 60, pointerId: 1 });
    act(() => hook.drop());
    expect(band()).toEqual(['20', '60']);
    fireEvent.pointerUp(svg, { clientX: 60, pointerId: 1 });
    expect(onEmit).toHaveBeenCalledTimes(1);
  });

  it('a second finger that lands during a drag does not become the range to go back to', () => {
    const onEmit = vi.fn();
    const { container } = render(<Probe onEmit={onEmit} />);
    const svg = container.querySelector('svg')!;
    const band = (): (string | null)[] => ['x', 'width'].map((name) => container.querySelector('rect.vzf-brush')!.getAttribute(name));
    fireEvent.pointerDown(svg, { clientX: 20, pointerId: 1 });
    fireEvent.pointerUp(svg, { clientX: 80, pointerId: 1 }); // in force: 20 … 80
    fireEvent.pointerDown(svg, { clientX: 30, pointerId: 2 });
    fireEvent.pointerMove(svg, { clientX: 45, pointerId: 2 });
    fireEvent.pointerDown(svg, { clientX: 90, pointerId: 3 }); // the drag 30 … 45 was never landed
    fireEvent.pointerCancel(svg, { clientX: 90, pointerId: 3 });
    expect(band()).toEqual(['20', '60']);
    fireEvent.pointerUp(svg, { clientX: 45, pointerId: 2 }); // late: the drag is gone
    expect(band()).toEqual(['20', '60']);
    expect(onEmit).toHaveBeenCalledTimes(1);
  });

  describe('a press with Ctrl, which opens the menu on a Mac', () => {
    const ctrl = { pointerId: 1, ctrlKey: true };
    const stage = () => {
      const onEmit = vi.fn();
      const onTap = vi.fn();
      const { container } = render(<Probe onEmit={onEmit} onTap={onTap} />);
      const svg = container.querySelector('svg')!;
      const band = (): (string | null)[] | null => {
        const rect = container.querySelector('rect.vzf-brush');
        return rect && ['x', 'width'].map((name) => rect.getAttribute(name));
      };
      return { onEmit, onTap, svg, band };
    };

    it('is a click like any other where no menu opens', () => {
      const { onEmit, onTap, svg, band } = stage();
      fireEvent.pointerDown(svg, { ...ctrl, clientX: 50 });
      expect(band()).toBeNull();
      fireEvent.pointerUp(svg, { ...ctrl, clientX: 52 });
      expect(onTap.mock.calls).toEqual([[52]]);
      expect(onEmit).not.toHaveBeenCalled();
    });

    it('draws no range and, once it has moved, lands nothing: the range that stood is in force still', () => {
      const { onEmit, onTap, svg, band } = stage();
      fireEvent.pointerDown(svg, { clientX: 20, pointerId: 1 });
      fireEvent.pointerUp(svg, { clientX: 80, pointerId: 1 });
      expect(onEmit).toHaveBeenCalledTimes(1);
      fireEvent.pointerDown(svg, { ...ctrl, clientX: 40 });
      fireEvent.pointerMove(svg, { ...ctrl, clientX: 70 });
      expect(band()).toEqual(['20', '60']);
      fireEvent.pointerUp(svg, { ...ctrl, clientX: 70 });
      expect(band()).toEqual(['20', '60']);
      expect(onEmit).toHaveBeenCalledTimes(1);
      expect(onTap).not.toHaveBeenCalled();
      // the next press is a press of its own
      fireEvent.pointerUp(svg, { clientX: 70, pointerId: 1 });
      expect(onTap).not.toHaveBeenCalled();
    });

    it('leaves the page its own selection of text, which a drag the chart reads holds back', () => {
      const { svg } = stage();
      const pageSelects = (): boolean => svg.dispatchEvent(new Event('selectstart', { bubbles: true, cancelable: true }));
      fireEvent.pointerDown(svg, { ...ctrl, clientX: 40 });
      expect(pageSelects()).toBe(true);
      fireEvent.pointerUp(svg, { ...ctrl, clientX: 70 });
      fireEvent.pointerDown(svg, { clientX: 40, pointerId: 1 });
      expect(pageSelects()).toBe(false);
      fireEvent.pointerUp(svg, { clientX: 70, pointerId: 1 });
    });

    it('is no click once it has opened the menu', () => {
      const { onEmit, onTap, svg, band } = stage();
      fireEvent.pointerDown(svg, { clientX: 20, pointerId: 1 });
      fireEvent.pointerUp(svg, { clientX: 80, pointerId: 1 });
      fireEvent.pointerDown(svg, { ...ctrl, clientX: 50 });
      fireEvent.contextMenu(svg);
      fireEvent.pointerUp(svg, { ...ctrl, clientX: 50 });
      expect(onTap).not.toHaveBeenCalled();
      expect(band()).toEqual(['20', '60']);
      expect(onEmit).toHaveBeenCalledTimes(1);
    });

    it('and a menu event in the middle of an ordinary drag does not end it (a finger that rested opens one on some phones)', () => {
      const { onEmit, svg } = stage();
      fireEvent.contextMenu(svg); // with no press at all
      fireEvent.pointerDown(svg, { clientX: 20, pointerId: 1 });
      fireEvent.contextMenu(svg);
      fireEvent.pointerMove(svg, { clientX: 80, pointerId: 1 });
      fireEvent.pointerUp(svg, { clientX: 80, pointerId: 1 });
      expect(onEmit.mock.calls).toEqual([[{ rawValue: [20, 80], encoding: { kind: 'interval', field: 'price' } }]]);
    });
  });

  it('says which way a finger draws on it, and says nothing where no drag can land', () => {
    const svg = render(<Probe onEmit={vi.fn()} />).container.querySelector('svg')!;
    expect(svg.getAttribute('data-vzf-drag')).toBe('x');
    cleanup();
    expect(render(<Probe />).container.querySelector('svg')!.hasAttribute('data-vzf-drag')).toBe(false);
  });
});

describe('BrushOverlay', () => {
  it('renders nothing for a null or zero-width brush, the shared rect otherwise', () => {
    const none = render(<svg>{BrushOverlay({ brush: null, y: 0, height: 10 })}</svg>);
    expect(none.container.querySelector('rect')).toBeNull();
    cleanup();
    const zero = render(<svg>{BrushOverlay({ brush: { x: 5, w: 0 }, y: 0, height: 10 })}</svg>);
    expect(zero.container.querySelector('rect')).toBeNull();
    cleanup();
    const live = render(<svg>{BrushOverlay({ brush: { x: 5, w: 20 }, y: 2, height: 10 })}</svg>);
    const rect = live.container.querySelector('rect.vzf-brush')!;
    expect(rect.getAttribute('x')).toBe('5');
    expect(rect.getAttribute('width')).toBe('20');
  });
});

describe('pointSelect — the point language', () => {
  it('pointEmission is the plain R3 point shape', () => {
    expect(pointEmission('category', 'Formal')).toEqual({
      rawValue: 'Formal',
      encoding: { kind: 'point', field: 'category' },
    });
  });

  it('togglePointEmission: a new value selects; the selected value CLEARS (rawValue null — the one spelling)', () => {
    expect(togglePointEmission('region', 'North', null)).toEqual({
      rawValue: 'North',
      encoding: { kind: 'point', field: 'region' },
    });
    const cleared = togglePointEmission('region', 'North', 'North');
    expect(cleared.rawValue).toBeNull(); // `null` clears every kind — the only spelling that survives JSON
    expect(cleared.encoding).toEqual({ kind: 'point', field: 'region' });
  });

  it('keyActivates fires on Enter and Space (with preventDefault), ignores other keys', () => {
    const activate = vi.fn();
    const { container } = render(
      <button onKeyDown={keyActivates(activate)} type="button">
        probe
      </button>,
    );
    const el = container.querySelector('button')!;
    fireEvent.keyDown(el, { key: 'Enter' });
    fireEvent.keyDown(el, { key: ' ' });
    fireEvent.keyDown(el, { key: 'Escape' });
    fireEvent.keyDown(el, { key: 'a' });
    expect(activate).toHaveBeenCalledTimes(2);
  });
});

describe('useSelection — consumption helpers', () => {
  const selection = selectionForView(
    [
      { viewId: 'bar', field: 'category', kind: 'point', value: 'Formal' },
      { viewId: 'scatter', field: 'price', kind: 'interval', value: [10, 20] },
    ],
    'bar',
  );

  function KeepProbe(props: { selection?: typeof selection }): JSX.Element {
    const keep = useKeepPredicate(props.selection);
    return <div data-keep={keep === null ? 'null' : String(keep({ category: 'Formal', price: 15 }))} />;
  }

  it('useKeepPredicate memoizes the self-excluded fold; null without a selection', () => {
    const without = render(<KeepProbe />);
    expect(without.container.querySelector('div')!.getAttribute('data-keep')).toBe('null');
    cleanup();
    const withSel = render(<KeepProbe selection={selection} />);
    // bar's own point clause is excluded; the scatter interval keeps price 15
    expect(withSel.container.querySelector('div')!.getAttribute('data-keep')).toBe('true');
  });

  it('selectedValue: an explicit prop (even null) wins; otherwise the own point clause; else null', () => {
    expect(selectedValue('Party', selection)).toBe('Party');
    expect(selectedValue(null, selection)).toBeNull();
    expect(selectedValue(undefined, selection)).toBe('Formal');
    expect(selectedValue(undefined, undefined)).toBeNull();
  });

  it('dimClass — dim, never hide', () => {
    expect(dimClass(true)).toBe('');
    expect(dimClass(false)).toBe(' vzf-dim');
  });
});

describe('useReencodePicker — the two-mode dispatch', () => {
  function PickerProbe(props: { onReencodeRequest?: (c: string) => void }): JSX.Element {
    const { pickerChannel, openPicker, closePicker } = useReencodePicker(props.onReencodeRequest);
    return (
      <div>
        <button type="button" data-open onClick={() => openPicker('x')} />
        <button type="button" data-close onClick={closePicker} />
        <span data-channel>{pickerChannel ?? 'closed'}</span>
      </div>
    );
  }

  it('contract mode: the HOST is asked and the built-in picker never opens', () => {
    const onReencodeRequest = vi.fn();
    const { container } = render(<PickerProbe onReencodeRequest={onReencodeRequest} />);
    fireEvent.click(container.querySelector('[data-open]')!);
    expect(onReencodeRequest).toHaveBeenCalledWith('x');
    expect(container.querySelector('[data-channel]')!.textContent).toBe('closed');
  });

  it('convenience mode: openPicker sets the channel, closePicker clears it', () => {
    const { container } = render(<PickerProbe />);
    fireEvent.click(container.querySelector('[data-open]')!);
    expect(container.querySelector('[data-channel]')!.textContent).toBe('x');
    fireEvent.click(container.querySelector('[data-close]')!);
    expect(container.querySelector('[data-channel]')!.textContent).toBe('closed');
  });
});

describe('scales — the shared date handling', () => {
  it('epochOf parses ISO strings and answers null (never NaN) for junk', () => {
    expect(epochOf('2026-04-01')).toBe(Date.UTC(2026, 3, 1));
    expect(epochOf('not a date')).toBeNull();
  });

  it('dayOf trims a full timestamp to its day', () => {
    expect(dayOf('2026-04-01T12:30:00.000Z')).toBe('2026-04-01');
    expect(dayOf('2026-04-01')).toBe('2026-04-01');
  });
});

// the emission type stays the single vocabulary — a compile-time pin
const _pin: ChartEmission = pointEmission('f', 1);
void _pin;

describe('the walk language (protocol 1.3) — walkEmission, toggleWalkEmission', () => {
  it('a walk emission is the SEED on an endpoint column — a question, never a set', () => {
    expect(walkEmission('source', 'flu')).toEqual({ rawValue: 'flu', encoding: { kind: 'neighbourhood', field: 'source' } });
    expect(walkEmission('source', null)).toEqual({ rawValue: null, encoding: { kind: 'neighbourhood', field: 'source' } });
  });

  it('asking again for the walk already in force CLEARS it — the point\'s own rule, read against the live seed', () => {
    expect(toggleWalkEmission('source', 'flu', 'flu')).toEqual(walkEmission('source', null));
    expect(toggleWalkEmission('source', 'flu', 'cold')).toEqual(walkEmission('source', 'flu'));
    expect(toggleWalkEmission('source', 'flu', null)).toEqual(walkEmission('source', 'flu'));
    expect(toggleWalkEmission('source', 'flu', undefined)).toEqual(walkEmission('source', 'flu'));
    // a seed that is not a string on the wire still compares by its words — an agent may have landed a number
    expect(toggleWalkEmission('source', '7', 7)).toEqual(walkEmission('source', null));
    // a date is one seed however the record holds it: a saved one holds ISO text
    const at = new Date(Date.UTC(2026, 2, 1, 9, 30, 0, 250));
    for (const current of [new Date(at), at.toISOString()]) expect(toggleWalkEmission('source', at, current)).toEqual(walkEmission('source', null));
    expect(toggleWalkEmission('source', at, '2026-03-01')).toEqual(walkEmission('source', at));
  });
});

describe('SET-1 primitives — matchEmission, toggleInSetEmission, selectedSet, markClass', () => {
  it('matchEmission carries the list and its polarity as one value; null clears', () => {
    expect(matchEmission('category', ['A', 'B'])).toEqual({ rawValue: { values: ['A', 'B'] }, encoding: { kind: 'match', field: 'category' } });
    expect(matchEmission('category', ['A'], true)).toEqual({ rawValue: { values: ['A'], exclude: true }, encoding: { kind: 'match', field: 'category' } });
    expect(matchEmission('category', null)).toEqual({ rawValue: null, encoding: { kind: 'match', field: 'category' } });
  });
  it('toggleInSetEmission adds a missing value, removes a present one, keeps the polarity, and CLEARS when the last one goes', () => {
    expect(toggleInSetEmission('category', 'B', { values: ['A'], exclude: false })).toEqual(matchEmission('category', ['A', 'B']));
    expect(toggleInSetEmission('category', 'A', { values: ['A', 'B'], exclude: true })).toEqual(matchEmission('category', ['B'], true));
    expect(toggleInSetEmission('category', 'A', { values: ['A'], exclude: false })).toEqual(matchEmission('category', null));
  });
  it('selectedSet: an explicit selected prop wins (null = empty); otherwise the fold; markClass names keep vs exclude', () => {
    expect(selectedSet('A', undefined)).toEqual({ values: ['A'], exclude: false });
    expect(selectedSet(null, undefined)).toEqual({ values: [], exclude: false });
    expect(selectedSet(undefined, undefined)).toEqual({ values: [], exclude: false });
    const fold = selectionForView([{ viewId: 'bar', field: 'category', kind: 'match', value: { values: ['A'], exclude: true } }], 'bar');
    expect(selectedSet(undefined, fold)).toEqual({ values: ['A'], exclude: true });
    expect(markClass('A', { values: ['A'], exclude: false })).toBe(' vzf-selected');
    expect(markClass('A', { values: ['A'], exclude: true })).toBe(' vzf-excluded');
    expect(markClass('B', { values: ['A'], exclude: false })).toBe('');
  });
});
