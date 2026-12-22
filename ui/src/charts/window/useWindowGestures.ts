/**
 * A PERSON'S ZOOM: the gestures that set a chart's window, and the one act
 * each of them records (`./README.md`, "Gestures").
 *
 * WHAT IS DRAWN WHILE A GESTURE RUNS IS NOT THE RECORD. The hook keeps the
 * spans a gesture has reached (`span`), the chart draws them, and when the
 * gesture ends the whole next window goes out ONCE through `onWindow`, the
 * door the reset already uses. From then on the chart draws the record again:
 * at once when `onWindow` answers nothing, or when its promise settles when it
 * answers one (so a host that awaits its session shows no step back in
 * between; until then the chart says the window is not recorded yet,
 * `waiting`). A window the record did not take is therefore put back by the
 * chart itself. A gesture that ends where it began records nothing: the same
 * two ends within the tolerance (`./gestureSpan.ts` · `sameSpan`), because a
 * zoom in and back out differs from its start in the last bits of a float.
 *
 * WHEN A GESTURE ENDS:
 *   - a wheel or a pinch on a trackpad, and a run of keys: {@link WINDOW_SETTLE_MS}
 *     after the last one (d3-zoom's `wheelDelay`, the same 150 ms);
 *   - a pan and a pinch of two fingers: when the pointer is released (a
 *     cancelled pointer records nothing);
 *   - the `0` key and the reset control: at once (they show the whole range).
 * WHILE A BUTTON OR A FINGER IS DOWN IT IS ONE GESTURE. A key or a wheel in
 * the middle of a pan or a pinch is part of it: no timer is armed and none
 * fires, the drag goes on from the picture the key left, and the one act is
 * sent at the release, or once the keys have rested if that is later.
 *
 * THE DRAG STAYS THE BRUSH. This hook stands in front of the brush's pointer
 * handlers and takes two things: every press with Shift held (a pan, or nothing
 * where it starts none: another button, or Ctrl), and a second finger (a pinch,
 * which drops the drag the first finger began). Everything else is handed on
 * untouched.
 *
 * A CHART THAT IS MOVED IN THE PAGE LETS GO OF ITS POINTERS (the browser's rule:
 * a node taken out and put back holds none), and may never hear them lift. A pan
 * or a pinch it was in is dropped, as the place it was measured from is gone, and
 * its fingers are forgotten.
 *
 * THE WHEEL IS THE PAGE'S unless Ctrl or ⌘ is held (a pinch on a trackpad
 * arrives as a wheel with Ctrl). The listener is the element's own, not
 * React's, because a wheel must be refused (`preventDefault`) and React
 * listens passively; a chart that takes no gesture has no listener at all.
 */
import {
  type WindowGestureOptions, type WindowGestures, type Running, NOWHERE, type Spans,
  type GestureChannel, type Point, WINDOW_SETTLE_MS, WHEEL_STEP, onAxisControl, KEY_ZOOM,
  type WindowChannelName, KEY_PAN,
} from './useWindowGestures/gestures.js';
import { useState, useRef, useEffect, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { sameSpan, type Span, type SpanMove, gestureSpan } from './gestureSpan.js';
import { dayMove, dayStep, dayZoom, instantSpan, instantBounds } from './instantWindow.js';
import type { ChartWindow } from './chartWindow.js';
import { svgPoint, validPoint } from '../../primitives/svgPoint.js';
import type { BrushHandlers } from '../../primitives/brush.js';
import { heldByAnother, startsDrag, takeDrag } from '../../primitives/takeDrag.js';
export {
  WINDOW_SETTLE_MS, type WindowChannelName, type GestureChannel, zoomable, type PlotBox,
  type WindowGestureOptions, type WindowGestures,
} from './useWindowGestures/gestures.js';

export function useWindowGestures(options: WindowGestureOptions): WindowGestures {
  const { channels, windowed, onWindow } = options;
  const on = onWindow !== undefined && channels.length > 0;
  const [, redraw] = useState(0);
  const g = useRef<Running>({ live: null, exact: null, turnedFrom: null, start: null, sent: null, awaiting: 0, acts: 0, running: false, timer: undefined, restsAt: 0, pan: null, pinch: null, touches: new Map(), place: NOWHERE, wheelOn: null, record: '' }).current;

  const recordedSpans = (): Spans => Object.fromEntries(channels.map((c) => [c.channel, c.recorded ?? c.full]));
  /** Spans over the same channels, each the same two ends within the tolerance (`sameSpan`, the shared rule). */
  const sameSpans = (a: Spans, b: Spans | null): boolean =>
    b !== null && Object.keys(a).join() === Object.keys(b).join() && channels.every((c) => sameSpan(a[c.channel]!, b[c.channel]!, c.full, c.kind));
  /** Does a span show its channel's whole range? */
  const whole = (c: GestureChannel, span: Span): boolean => sameSpan(span, c.full, c.full, c.kind);
  /** Is a button or a finger down in a pan or a pinch? The gesture cannot end before it is released. */
  const held = (): boolean => g.pan !== null || g.pinch !== null;
  const show = (next: Spans): void => {
    g.live = next;
    g.exact = next;
    redraw((n) => n + 1);
  };
  /** Whatever ran or was held is gone, and nothing is recorded. */
  const forget = (): void => {
    clearTimeout(g.timer);
    g.timer = undefined;
    g.restsAt = 0;
    g.pan = null;
    g.pinch = null;
    g.live = null;
    g.start = null;
    g.running = false;
    g.awaiting = 0;
  };
  /** Back to the record, drawn again. */
  const drop = (): void => {
    const drawn = g.live !== null;
    forget();
    if (drawn) redraw((n) => n + 1);
  };
  /** Forgets every pointer the chart no longer holds, and the pan or the pinch it was part of. */
  const forgetLost = (svg: Element): void => {
    const lost = (id: number): boolean => svg.hasPointerCapture?.(id) === false;
    for (const id of [...g.touches.keys()].filter(lost)) g.touches.delete(id);
    if ((g.pan === null ? (g.pinch?.ids ?? []) : [g.pan.pointerId]).some(lost)) drop();
  };

  // THE RECORD MOVED under a gesture or a held picture (read here, in the render that brings it, so no frame is drawn
  // from spans of another record): this chart's own act landing lets a running gesture go on from it; anything else
  // (an agent's act, a step back, another column) is the record's, and the record is drawn
  const record = JSON.stringify(channels.map((c) => [c.channel, c.kind, c.full, c.recorded, c.instants]));
  if (g.record !== record) {
    g.record = record;
    if (g.live !== null) {
      const recorded = recordedSpans();
      if (g.running && sameSpans(recorded, g.sent)) g.start = recorded;
      else forget();
    }
  }
  /** A gesture begins on the picture as it stands: the held one when an act is still unanswered, else the record. */
  const begin = (): Spans => {
    if (g.live === null) g.live = recordedSpans();
    if (!g.running) {
      g.start = g.live;
      g.exact = g.live;
    }
    g.running = true;
    return g.live;
  };
  /** Draw the moved spans, a window of days on the nearest ones or, for a zoom from `zoomedFrom`, where `dayZoom` puts it. The answer is where they stood before they were rounded to days. */
  const move = (from: Spans, moveOf: (c: GestureChannel) => SpanMove | undefined, zoomedFrom?: Spans): Spans => {
    const exact: Partial<Record<WindowChannelName, Span>> = {};
    show(Object.fromEntries(channels.map((c) => {
      const m = moveOf(c);
      const start = from[c.channel]!;
      const next = m === undefined ? start : gestureSpan(start, c.full, c.kind, m);
      const onDays = (): Span => (zoomedFrom === undefined ? dayMove(next, start, c.full) : dayZoom(next, zoomedFrom[c.channel]!, c.full));
      const shown = c.days ? onDays() : c.instants ? instantSpan(next, c.full) : next;
      exact[c.channel] = c.days ? next : shown;
      return [c.channel, shown];
    })));
    return exact;
  };
  /** The whole window the chart should show next: a channel on its whole range is left out. */
  const windowOf = (spans: Spans): ChartWindow => Object.fromEntries(channels.flatMap((c) => {
    const span = spans[c.channel]!;
    return whole(c, span) ? [] : [[c.channel, c.instants ? instantBounds(span, c.days) : span]];
  }));
  /** The gesture ends: one act when it ended somewhere else than it began, and the record is drawn again. */
  const end = (): void => {
    clearTimeout(g.timer);
    g.timer = undefined;
    g.restsAt = 0;
    g.running = false;
    const next = g.live!;
    if (sameSpans(next, g.start)) {
      // nothing to record; a picture still waiting for its answer keeps waiting
      if (g.awaiting === 0) drop();
      return;
    }
    g.sent = next;
    // (a chart that stopped recording while the gesture ran has no door: nothing lands, and the record is drawn)
    const answer = onWindow?.(windowOf(next)) as Partial<PromiseLike<unknown>> | undefined | null;
    if (typeof answer?.then !== 'function') {
      drop();
      return;
    }
    const act = ++g.acts;
    g.awaiting = act;
    // the picture stays, and the chart says it is not recorded yet
    redraw((n) => n + 1);
    const answered = (): void => {
      if (g.awaiting !== act) return;
      g.awaiting = 0;
      // a gesture that began on the held picture goes on; its words no longer wait for this answer
      if (g.running) redraw((n) => n + 1);
      else drop();
    };
    answer.then(answered, answered);
  };
  const pinchOf = (ids: readonly [number, number]): { readonly middle: Point; readonly apart: number } => {
    const [a, b] = [g.touches.get(ids[0])!, g.touches.get(ids[1])!];
    return { middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, apart: Math.hypot(b.x - a.x, b.y - a.y) };
  };
  const endAfter = (ms: number): void => {
    g.timer = setTimeout(() => api.current.end(), ms);
  };
  /** A key or a wheel event came: the gesture ends when they have rested, and never while a button or a finger is down. */
  const settle = (): void => {
    clearTimeout(g.timer);
    g.timer = undefined;
    g.restsAt = Date.now() + WINDOW_SETTLE_MS;
    if (!held()) return endAfter(WINDOW_SETTLE_MS);
    // in the middle of a pan or a pinch: the drag goes on from the picture this key or wheel left, under the place the pointer stands at now
    if (g.pan !== null) g.pan = { ...g.pan, at: g.pan.now, from: g.live! };
    if (g.pinch !== null) g.pinch = { ids: g.pinch.ids, ...pinchOf(g.pinch.ids), from: g.live! };
  };
  /** The button or the finger of a pan or a pinch is released: the gesture ends now, or once the keys and the wheel in its middle have rested. */
  const release = (): void => {
    g.pan = null;
    g.pinch = null;
    // (never longer than the settle time, whatever the clock did in between)
    const wait = Math.min(g.restsAt - Date.now(), WINDOW_SETTLE_MS);
    if (wait > 0) endAfter(wait);
    else end();
  };
  const reset = (): void => {
    // an act still on its way may land a window after this: the reset is then sent too, and lands nothing if it did not
    const pending = g.awaiting !== 0;
    drop();
    if (windowed || pending) onWindow!({});
  };

  /** The share of the way along a channel a point stands at: 0 at the low value's end of the plot, 1 at the high one's. */
  const shareOf = (c: GestureChannel, at: Point): number => {
    const { box } = g.place;
    return c.channel === 'x' ? (at.x - box.left) / (box.right - box.left) : (box.bottom - at.y) / (box.bottom - box.top);
  };
  const inPlot = (share: number): number => Math.max(0, Math.min(1, share));

  const wheel = (ev: WheelEvent): void => {
    // the plain wheel is the page's; a wheel that turns sideways zooms nothing
    if (!(ev.ctrlKey || ev.metaKey) || ev.deltaY === 0) return;
    ev.preventDefault();
    // d3-zoom's `wheelDelta` (lines ×0.05, pages ×1, pixels ×0.002; ×10 under Ctrl, where a pinch's deltas are small), one event capped
    const delta = -ev.deltaY * (ev.deltaMode === 1 ? 0.05 : ev.deltaMode ? 1 : 0.002) * (ev.ctrlKey ? 10 : 1);
    const k = 2 ** Math.max(-WHEEL_STEP, Math.min(WHEEL_STEP, delta));
    const at = svgPoint({ currentTarget: g.wheelOn!, clientX: ev.clientX, clientY: ev.clientY });
    if (!validPoint(at)) return;
    begin();
    // (only the wheel goes on from between the days, so its small steps add up)
    if (g.exact === g.live) g.turnedFrom = g.live;
    g.exact = move(g.exact!, (c) => { const share = inPlot(shareOf(c, at)); return { from: share, to: share, k }; }, g.turnedFrom!);
    settle();
  };
  const api = useRef({ end, wheel });
  api.current = { end, wheel };
  const onWheel = useRef((ev: WheelEvent): void => api.current.wheel(ev)).current;

  // the wheel listener follows the svg, which comes and goes (a chart refused for room draws none), and so do the
  // fingers: the release of one that rested on an svg that is gone, or on a chart that stopped recording, is never heard
  useEffect(() => {
    const svg = on ? g.place.svg.current : null;
    if (svg === g.wheelOn) {
      if (svg !== null) forgetLost(svg);
      return;
    }
    g.wheelOn?.removeEventListener('wheel', onWheel);
    g.wheelOn = svg;
    svg?.addEventListener('wheel', onWheel, { passive: false });
    g.touches.clear();
    if (held()) drop();
  });
  useEffect(() => () => {
    g.wheelOn?.removeEventListener('wheel', onWheel);
    g.wheelOn = null;
    clearTimeout(g.timer);
  }, []);

  const over = (brush: BrushHandlers, dropBrush: () => void): BrushHandlers => (!on ? brush : {
    // two fingers are the chart's here; with no drag to read, one finger stays the page's (`ChartDrag`)
    'data-vzf-drag': brush['data-vzf-drag'] ?? 'pinch',
    onContextMenu: brush.onContextMenu,
    onPointerDown(ev) {
      if (onAxisControl(ev.target)) return brush.onPointerDown(ev);
      forgetLost(ev.currentTarget);
      // a pan is one pointer's: a finger that rests on the chart meanwhile is nobody's
      if (heldByAnother(ev.currentTarget, g.pan?.pointerId, ev)) return;
      if (ev.pointerType === 'touch') {
        // the chart hears a finger until it lifts, wherever that is: the dot it pressed may leave the picture meanwhile
        const at = svgPoint(ev);
        if (!validPoint(at)) return;
        ev.currentTarget.setPointerCapture?.(ev.pointerId);
        g.touches.set(ev.pointerId, at);
        if (g.touches.size === 2) {
          // the second finger makes it a pinch: the drag the first one began is dropped, and nothing of it lands
          dropBrush();
          const ids = [...g.touches.keys()] as [number, number];
          g.pinch = { ids, ...pinchOf(ids), from: begin() };
          clearTimeout(g.timer);
          g.timer = undefined;
        }
        // a finger past the first belongs to the pinch, or to nothing
        if (g.touches.size > 1) return;
      } else if (ev.shiftKey) {
        // a press with Shift is the pan's: where it starts none (another button, Ctrl), it is no click of the brush's either
        if (!startsDrag(ev)) return;
        const at = svgPoint(ev);
        if (!validPoint(at)) return;
        g.pan = { pointerId: ev.pointerId, at, now: at, from: begin() };
        clearTimeout(g.timer);
        g.timer = undefined;
        ev.currentTarget.setPointerCapture?.(ev.pointerId);
        takeDrag(ev);
        return;
      }
      brush.onPointerDown(ev);
    },
    onPointerMove(ev) {
      if (g.pan !== null && ev.pointerId === g.pan.pointerId) {
        const { at, from } = g.pan;
        const now = svgPoint(ev);
        if (!validPoint(now)) return drop();
        g.pan = { ...g.pan, now };
        return move(from, (c) => ({ from: shareOf(c, at), to: shareOf(c, now), k: 1 }));
      }
      if (g.touches.has(ev.pointerId)) {
        const now = svgPoint(ev);
        if (!validPoint(now)) {
          g.touches.clear();
          dropBrush();
          return drop();
        }
        g.touches.set(ev.pointerId, now);
      }
      if (g.pinch !== null && g.pinch.ids.includes(ev.pointerId)) {
        const { ids, middle, apart, from } = g.pinch;
        const now = pinchOf(ids);
        // two fingers that began on one spot have no distance to compare: the pinch then only moves
        const k = apart > 0 ? now.apart / apart : 1;
        return move(from, (c) => ({ from: shareOf(c, middle), to: shareOf(c, now.middle), k }));
      }
      brush.onPointerMove(ev);
    },
    onPointerUp(ev) {
      g.touches.delete(ev.pointerId);
      if ((g.pan !== null && ev.pointerId === g.pan.pointerId) || (g.pinch !== null && g.pinch.ids.includes(ev.pointerId))) return release();
      brush.onPointerUp(ev);
    },
    onPointerCancel(ev) {
      g.touches.delete(ev.pointerId);
      // a cancelled pan or pinch records nothing, and the record is drawn again
      if ((g.pan !== null && ev.pointerId === g.pan.pointerId) || (g.pinch !== null && g.pinch.ids.includes(ev.pointerId))) return drop();
      brush.onPointerCancel(ev);
    },
  });

  const onKeyDown = (ev: ReactKeyboardEvent<SVGElement>): void => {
    // a key with Ctrl, ⌘ or Alt is the browser's or the system's (Ctrl + is the page's zoom)
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    // a control that says it is disabled takes no key: a host that pauses acting marks it so (the cockpit's
    // read-only band takes every control out of the tab order and sets `aria-disabled`)
    if (ev.currentTarget.getAttribute('aria-disabled') === 'true') return;
    if (ev.key === '0') {
      ev.preventDefault();
      if (!held()) return reset();
      // in the middle of a pan or a pinch it is part of that gesture: the whole range is shown, and the drag goes on from it
      show(Object.fromEntries(channels.map((c) => [c.channel, c.full])));
      return settle();
    }
    const zoom = ev.key === '+' || ev.key === '=' ? KEY_ZOOM : ev.key === '-' || ev.key === '_' ? 1 / KEY_ZOOM : undefined;
    const pan: readonly [WindowChannelName, number] | undefined = ev.key === 'ArrowRight' ? ['x', KEY_PAN] : ev.key === 'ArrowLeft' ? ['x', -KEY_PAN] : ev.key === 'ArrowUp' ? ['y', KEY_PAN] : ev.key === 'ArrowDown' ? ['y', -KEY_PAN] : undefined;
    // an arrow along a channel this chart does not zoom is not its key: the page keeps it
    if (zoom === undefined && (pan === undefined || !channels.some((c) => c.channel === pan[0]))) return;
    ev.preventDefault();
    const from = begin();
    if (zoom !== undefined) move(from, () => ({ from: 0.5, to: 0.5, k: zoom }), from);
    else move(from, (c) => (c.channel === pan![0] ? { from: 0.5, to: 0.5 - pan![1], k: 1 } : undefined));
    // (only a line has days, and x is its one channel, so an arrow that reached here is x's)
    if (pan !== undefined) show(Object.fromEntries(channels.map((c) => [c.channel, c.days ? dayStep(g.live![c.channel]!, from[c.channel]!, c.full, Math.sign(pan[1])) : g.live![c.channel]!])));
    settle();
  };

  return {
    on,
    span: (channel, recorded) => {
      const live = g.live?.[channel];
      if (live === undefined) return recorded;
      return whole(channels.find((c) => c.channel === channel)!, live) ? undefined : live;
    },
    place: (svg, box) => { g.place = { svg, box }; },
    over,
    onKeyDown,
    reset,
    waiting: g.awaiting !== 0,
  };
}
