import { type ScaleKind, logDomain } from '../../../primitives/scales.js';
import type { Span } from '../gestureSpan.js';
import type { ChartWindow } from '../chartWindow.js';
import type { RefObject, KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { BrushHandlers } from '../../../primitives/brush.js';

/** How long after the last wheel event or key a gesture ends, in ms: d3-zoom's `wheelDelay`. */
export const WINDOW_SETTLE_MS = 150;
/** The most one wheel event zooms, as a power of two: a half, so never more than √2 closer or further. */
export const WHEEL_STEP = 0.5;
/** A zoom key halves or doubles the span (one zoom level of a map; d3-zoom's double-click). */
export const KEY_ZOOM = 2;
/** An arrow key moves the window a tenth of its span. */
export const KEY_PAN = 0.1;

export type WindowChannelName = 'x' | 'y';

/** One channel a gesture can zoom. */
export interface GestureChannel {
  readonly channel: WindowChannelName;
  /** The curve the axis is drawn on (`undefined` = linear). */
  readonly kind: ScaleKind | undefined;
  /** The whole range: what the axis draws with no window. A gesture never leaves it. */
  readonly full: Span;
  /** The recorded window as the axis draws it; `undefined` when it shows the whole range. */
  readonly recorded: Span | undefined;
  /** A time axis shows integer milliseconds and records UTC timestamps. */
  readonly instants?: boolean;
  /** Every position is a plain date: a window starts and ends on whole days, and is recorded in plain dates. */
  readonly days?: boolean;
}

/**
 * A channel as a gesture can zoom it, or none: a whole range with no length has nothing to zoom into
 * (the charts widen a lone value before they draw it, so theirs has one). A logarithmic axis is read as
 * the scale draws it (`logDomain`).
 */
export function zoomable(channel: WindowChannelName, kind: ScaleKind | undefined, whole: Span, recorded: Span | undefined): readonly GestureChannel[] {
  const full = kind === 'log' ? logDomain(whole[0], whole[1]) : whole;
  return full[1] > full[0] ? [{ channel, kind, full, recorded }] : [];
}

/** The plot's box and the svg's extents, in viewBox units. */
export interface PlotBox {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
}

export interface WindowGestureOptions {
  /** The channels a gesture zooms, x first. None: the chart takes no gesture. */
  readonly channels: readonly GestureChannel[];
  /** Does the record hold a window on any channel, drawn or not? A reset then records the whole range. */
  readonly windowed: boolean;
  /** Record the whole next window. A promise is awaited: the gesture's picture stays until it settles. Absent: no gesture is taken. */
  readonly onWindow: ((window: ChartWindow) => unknown) | undefined;
}

export interface WindowGestures {
  /** Does this chart take gestures now? */
  readonly on: boolean;
  /** The span a channel is drawn on: the gesture's while one runs, else the recorded one; `undefined` = the whole range. */
  span(channel: WindowChannelName, recorded: Span | undefined): Span | undefined;
  /** Tell the hook where the plot is (every render, before the handlers can run). */
  place(svg: RefObject<SVGSVGElement | null>, box: PlotBox): void;
  /** The brush's handlers with the gestures in front; `dropBrush` drops its drag in progress (a second finger made it a pinch). */
  over(brush: BrushHandlers, dropBrush: () => void): BrushHandlers;
  /** The keys of the plot's keyboard control (`./WindowKeys.tsx`). */
  onKeyDown(ev: ReactKeyboardEvent<SVGElement>): void;
  /** Show the whole range again: one act when the record holds a window or an act of this chart's is still on its way, nothing otherwise. */
  reset(): void;
  /** Is a window this chart sent still waiting for its answer? The picture is then that window, and no record holds it yet. */
  readonly waiting: boolean;
}

export type Spans = Readonly<Partial<Record<WindowChannelName, Span>>>;
export type Point = { readonly x: number; readonly y: number };

export interface Running {
  live: Spans | null;
  /** The live spans, or after a wheel where it stood before they were rounded to days: it goes on from here, so its small steps add up. */
  exact: Spans | null;
  /** Where the wheel began to turn: a window of days is shorter or longer than this one. */
  turnedFrom: Spans | null;
  /** Where the running gesture began: what it must differ from to be recorded. */
  start: Spans | null;
  /** The spans last sent to `onWindow`: the record moving to them is this chart's own act landing. */
  sent: Spans | null;
  /** The sent act still unanswered (its number), or 0. */
  awaiting: number;
  acts: number;
  running: boolean;
  timer: ReturnType<typeof setTimeout> | undefined;
  /** When the keys and the wheel will have rested, by the clock: read at the release of a pan or a pinch they came in the middle of. */
  restsAt: number;
  /** A pan: the place its pointer stood at (`at`) on the picture `from`, and where it stands now. */
  pan: { readonly pointerId: number; readonly at: Point; readonly now: Point; readonly from: Spans } | null;
  pinch: { readonly ids: readonly [number, number]; readonly middle: Point; readonly apart: number; readonly from: Spans } | null;
  readonly touches: Map<number, Point>;
  place: { readonly svg: RefObject<SVGSVGElement | null>; readonly box: PlotBox };
  wheelOn: SVGSVGElement | null;
  /** The record the picture was last read against (the channels, their whole ranges and their recorded windows). */
  record: string;
}

/** A control in the chart's own markup (an axis label, the reset): a press there is that control's, never a gesture's. */
export const onAxisControl = (target: EventTarget): boolean => (target as Element).closest('.vzf-axis-group') !== null;

export const NOWHERE: Running['place'] = { svg: { current: null }, box: { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 } };
