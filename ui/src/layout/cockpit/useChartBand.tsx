import {
  useEffect,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type UIEvent,
} from 'react';
import type { LayoutChange, LayoutPreset } from '../../adapter/types.js';
import { Icon } from '../../primitives/icons.js';
import { heldByAnother, startsDrag } from '../../primitives/takeDrag.js';
import { useLayoutMorph } from '../layoutMorph.js';
import { flowRows } from '../flowRows.js';
import { gridColumns } from '../gridColumns.js';
import { useFlowRoom } from '../useFlowRoom.js';
import type { VizCockpitProps } from './props.js';
import { PRESETS, PRESET_LABELS, reorderIds, flowCellStyles } from './geometry.js';
import { SEEK_ONLY, ACTIVATION_KEYS, cellAt } from './events.js';
import type { useCockpitControls } from './useCockpitControls.js';

export function useChartBand(props: VizCockpitProps, cockpitControls: ReturnType<typeof useCockpitControls>) {
  const {
    layout, readOnly, reports, preset, charts, focusedId,
    slots, canArrange, stripRef, setPage, openId,
  } = cockpitControls;

  const [drag, setDrag] = useState<{ readonly id: string; readonly grip: Element; readonly pointer: number } | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const activeReport = reports.find((r) => r.id === openId) ?? null;

  // the flow band wraps onto rows when a chart's declared least width does not fit its weighted share
  const flowRoom = useFlowRoom(stripRef, (preset === 'flow' || preset === 'grid') && charts.some((c) => c.minWidth !== undefined));
  const rows = preset === 'flow' ? flowRows(charts, flowRoom) : [charts.length];
  const flowStyles = flowRoom !== undefined && rows.length > 1 ? flowCellStyles(charts, rows, flowRoom) : undefined;
  /** The layout a cell's chart frame is in: a change makes the frame measure before it draws again (`ChartFrame` · `layout`). */
  const frameLayout = `${preset}|${focusedId ?? ''}|${rows.join(',')}|${preset === 'grid' ? String(gridColumns(charts, flowRoom).cols) : ''}`;

  // morph on arrangement change ONLY (transform/opacity — chart internals never re-render per frame)
  useLayoutMorph(stripRef, `${preset}|${focusedId ?? ''}|${charts.map((c) => c.id).join(',')}`);

  const emitLayout = (change: LayoutChange): void => {
    /* v8 ignore next 2 -- every arrangement control (switcher button, thumb overlay, drag handle) renders enabled only under canArrange, which requires onLayoutChange — the undefined arm is unreachable */
    props.onLayoutChange?.(change);
  };

  // ── the layout switcher (radiogroup, roving tabindex, select-follows-arrow) ──
  const pick = (p: LayoutPreset): void => emitLayout({ preset: p });
  const onSwitchKey = (e: ReactKeyboardEvent<HTMLButtonElement>): void => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const i = PRESETS.indexOf(preset);
    pick(PRESETS[(i + (e.key === 'ArrowRight' ? 1 : PRESETS.length - 1)) % PRESETS.length]!);
  };
  const hasBelow = props.topBelow !== undefined && props.topBelow !== null && props.topBelow !== false;
  const switcher =
    layout !== undefined ? (
      <div className="vzf-layout-switch vzf-segmented" role="radiogroup" aria-label="Cockpit layout" data-vzf="layout-switch">
        {PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            role="radio"
            aria-checked={preset === p}
            tabIndex={preset === p ? 0 : -1}
            disabled={!canArrange}
            className={`vzf-layout-option${preset === p ? ' vzf-active' : ''}`}
            data-preset-option={p}
            title={PRESET_LABELS[p]}
            onClick={() => pick(p)}
            onKeyDown={onSwitchKey}
          >
            <Icon name={p} />
            <span className="vzf-sr-only">{PRESET_LABELS[p]}</span>
          </button>
        ))}
      </div>
    ) : null;

  // ── drag-to-reorder (pointer-based; the drop lands ONE order change) ──
  const beginDrag = (id: string) => (e: ReactPointerEvent<HTMLDivElement>): void => {
    if (!startsDrag(e) || heldByAnother(drag?.grip ?? null, drag?.pointer, e)) return;
    e.preventDefault(); // no text selection under the drag
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDrag({ id, grip: e.currentTarget, pointer: e.pointerId });
    setOverId(null);
  };
  // The drag outlives the render it began in, and an agent may arrange the charts meanwhile. So each render listens
  // anew, and the drop moves the chart in the order that is on the screen by then.
  useEffect(() => {
    if (drag === null) return;
    // a chart that was moved in the page let go of the pointer: its grip takes it again, so a second finger still carries nothing
    try {
      drag.grip.setPointerCapture?.(drag.pointer);
    } catch {
      // the grip has left the page, or the pointer has lifted: there is nothing to hold
    }
    /** Another chart of this cockpit. None once the grip has left the screen: a read-only cockpit has no grips, nor has a chart that was taken away. */
    const over = (ev: PointerEvent): string | null => {
      const cell = cellAt(ev);
      if (cell === null || cell.contains(drag.grip) || !drag.grip.isConnected || !stripRef.current!.contains(cell)) return null;
      return cell.getAttribute('data-chart');
    };
    const move = (ev: PointerEvent): void => {
      if (ev.pointerId === drag.pointer) setOverId(over(ev));
    };
    const end = (ev: PointerEvent): void => {
      if (ev.pointerId !== drag.pointer) return;
      setDrag(null);
      setOverId(null);
      const target = ev.type === 'pointerup' ? over(ev) : null; // a drag the browser takes back lands nothing
      if (target !== null) emitLayout({ order: reorderIds(charts.map((c) => c.id), drag.id, target) });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
  });

  // ── mobile carousel: keep the active dot in sync with the snap position ──
  // Each snap page spans one full strip width PLUS the flex gap between cells,
  // so page↔scrollLeft conversions must include the gap or every swipe lands
  // one gap short. (jsdom reports no computed gap → 0, which matches its layout.)
  const pageSpan = (el: HTMLElement): number => {
    const gap = Number.parseFloat(getComputedStyle(el).columnGap) || 0;
    return el.clientWidth + gap;
  };
  const onStripScroll = (e: UIEvent<HTMLDivElement>): void => {
    const el = e.currentTarget;
    if (el.clientWidth === 0) return; // no layout yet (jsdom / display:none)
    setPage(Math.max(0, Math.min(charts.length - 1, Math.round(el.scrollLeft / pageSpan(el)))));
  };
  const goToChart = (index: number): void => {
    const el = stripRef.current;
    /* v8 ignore next -- the dots render only alongside the strip in this same tree, so the strip ref is attached before any dot can be clicked */
    if (el === null) return;
    const left = index * pageSpan(el);
    if (typeof el.scrollTo === 'function') el.scrollTo({ left, behavior: 'smooth' });
    else el.scrollLeft = left; // jsdom has no Element.scrollTo
    setPage(index);
  };

  /**
   * Explicit grid placement for the focus preset: the hero spans row 1, and
   * every other cell sits in ITS OWN HOME on row 2.
   *
   * The home is `slots.homes[id]` — a pure function of the recorded ORDER, with
   * the focus nowhere in it. That is the whole of the law (`./arrangement.ts`):
   * the rail used to be re-derived by skipping the focused cell, so every cell
   * after it shifted a column and a focus change moved up to all of them.
   */
  const cellStyle = (id: string): CSSProperties | undefined => {
    if (preset !== 'focus' || charts.length <= 1) return undefined;
    return id === slots.focus ? { gridRow: '1', gridColumn: '1 / -1' } : { gridRow: '2', gridColumn: `${slots.homes[id]!}` };
  };

  /**
   * In read-only, an ACT aimed at the charts band never reaches its handler —
   * belt and braces with the tab-order sweep, because a screen reader can
   * still click a control that has no tab stop.
   *
   * What it must NOT swallow: a control marked {@link SEEK_ONLY} (navigation,
   * which this mode exists for), and — from the keyboard — anything that is
   * not an activation key. Swallowing every keydown made Present mode a
   * KEYBOARD TRAP: Tab and Shift+Tab could not leave the chart, the arrows
   * could not walk the bookmarks, and Escape could not close the slideshow (a
   * React `stopPropagation` stops the native event too, so the window-level
   * handler never ran).
   */
  const pausedTarget = (e: ReactMouseEvent | ReactKeyboardEvent): Element | null => {
    if (!readOnly) return null;
    // a React DOM event inside this band always targets an element in it
    const target = e.target as Element;
    return target.closest(SEEK_ONLY) === null ? target : null;
  };
  const pauseClick = (e: ReactMouseEvent): void => {
    if (pausedTarget(e) === null) return;
    e.preventDefault();
    e.stopPropagation();
  };
  const pauseKey = (e: ReactKeyboardEvent): void => {
    if (!ACTIVATION_KEYS.has(e.key)) return; // Tab / Shift+Tab / Escape / arrows are never an act
    if (pausedTarget(e) === null) return;
    e.preventDefault();
    e.stopPropagation();
  };

  return {
    drag, overId, activeReport, flowRoom, rows, flowStyles,
    frameLayout, emitLayout, hasBelow, switcher, beginDrag, onStripScroll,
    goToChart, cellStyle, pauseClick, pauseKey,
  };
}
