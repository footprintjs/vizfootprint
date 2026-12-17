import type { ScaleKind } from './log.js';

// ── the frame's scales (protocol 1.5) — a chart's domain is swappable ─────────

/**
 * A CHART'S SCALES ARE SWAPPABLE. Every 2D chart takes a `domain` and an
 * `axes` prop: it draws its OWN extent by default and is byte-identical to the
 * chart that existed before these props, and given a `domain` it scales to THAT
 * instead — the numbers folded by `frameDomains` over every layer of a frame,
 * so two charts stacked on one frame put equal values at equal pixels. With
 * `axes={false}` a chart draws no guide at all, because the frame is drawing
 * one for the whole stack (`guide: 'merged'`).
 *
 * WHY props and not a context: a chart with a domain prop is still a standalone
 * chart, testable and usable with no frame in sight — and the host that folded
 * the domain is the one that knows which rows it folded.
 */
/**
 * The scale domains a frame hands a chart, in the DATA UNITS that chart's axis
 * already reads — which is per chart, and each says so at its own prop:
 * `VizLine`'s x is epoch milliseconds, `VizBar` has no quantitative x at all
 * (its x is a band per category), `VizHeatmap`'s x is epoch milliseconds and
 * its rows are categories. A chart ignores an axis it has no quantitative
 * scale for; it never invents one to fit the prop.
 *
 * NUMBERS, so a TEMPORAL domain is converted by the caller: `frameDomains`
 * folds a date channel to a pair of ISO strings (`ResolvedDomain`), and a chart
 * that positions dates on a linear scale reads epoch milliseconds — `epochOf`
 * (this module, exported) is the bridge, and it is the same function the charts
 * use on their own rows, so a converted domain and the marks agree. A
 * CATEGORICAL domain rides on `categories` instead of `x`: a band chart has no
 * quantitative x to scale, and what a frame can honestly give it is the ORDER
 * its slots sit in ({@link bandOrder}).
 *
 * ONE LAW ACROSS EVERY CHART, for a value outside the domain: it is DRAWN, at
 * its true position, and nothing is dropped or clamped. A domain says what the
 * axis MEANS; a row outside it is a data fact, not an overflow, and a chart
 * that silently rescaled or hid it would be answering a question nobody asked.
 * The only clip is the SVG viewport itself, so a mark far outside simply falls
 * outside the picture — which is what a shared frame is FOR: the reader sees
 * that this layer runs past what the frame was folded over.
 */
export interface ChartDomain {
  /** Declared reference on this mark’s numeric y scale. */
  readonly yTarget?: import('vizfootprint/def').YTarget;
  readonly x?: readonly [number, number];
  readonly y?: readonly [number, number];
  /**
   * WHICH OF THE TWO PAIRS ABOVE IS A DECLARATION — what the quantity CAN be
   * (`ChannelResolution.bounds`), and not a span folded from the rows.
   *
   * A chart needs to know to speak truly about a mark outside its span. Past
   * DECLARED bounds, either the bounds are wrong or the data is, and the chart
   * says so. Past a FOLDED span nothing was claimed: a fold is not always a
   * union that holds every mark (it is taken over one bound column, and may
   * read a cell differently from the chart), so the chart says only that the
   * mark stands outside the span it was given. Absent = not declared, which is
   * the honest reading of a pair handed over with no word about where it came
   * from ({@link declaredOn}).
   */
  readonly declared?: { readonly x?: boolean; readonly y?: boolean };
  /** The frame's BAND ORDER for a shared categorical channel — see {@link bandOrder}. A chart with no band ignores it. */
  readonly categories?: readonly string[];
  /**
   * THE GROUPS' ORDER for a mark bound on `group` (`../charts/groups` ·
   * `groupOrder`): group n takes sub-slot n and hue n. The frame hands every
   * grouped layer the same list — its fold of the channel over the table (a
   * list whatever the column's type: `frameDomains`), then the groups its
   * layers hold that the fold does not name, sorted — so a group keeps its
   * place and colour across filters, updates and layers. Absent (rows passed
   * by hand with no domain), a grouped chart sorts its own groups; a chart
   * with no `group` ignores it.
   */
  readonly groups?: readonly string[];
  /**
   * WHICH CURVE EACH AXIS IS DRAWN ON (protocol 1.6) — the renderer's half of
   * the library's `ChannelResolution.transform`, read through {@link scaleFor}.
   * Absent (or `'linear'`) is the axis every chart drew before this key, so a
   * chart with no transform is byte-identical to the one that existed before.
   *
   * ONE KEY PER CHANNEL, grouped under `transform` rather than spelled as two
   * more flat siblings, because it is the AXIS'S OWN NATURE and not a bound of
   * it: `x` says what the axis spans, `transform.x` says how the span is
   * traversed, and the two are read at different moments (the domain is folded
   * over the data, the curve is declared once and never folded).
   *
   * THE SAME LAW `x`/`y`/`categories` already keep: a chart ignores the entry
   * for a channel it has no quantitative scale for, and never invents one to
   * fit the prop. Per chart, the channels that honour it — `VizScatter` x and
   * y, `VizLine` y (its x is a date, and a date has no logarithm),
   * `VizHistogram` and `VizHeatmap` x (their bin edges, so log-spaced bins are
   * legitimate). `VizBar`, `VizBoxPlot` and `VizNetwork` honour NEITHER
   * channel: a bar's x is a band and its y is a count read from a baseline, a
   * box's y is that SAME shape (its extent read whisker-to-whisker, which is
   * why the def door refuses `'boxplot'` right alongside `'bar'` in law 11c —
   * `zeroAnchorsChannel` treats the two identically), and a node-link's x and
   * y are one spatial substrate with one px-per-unit, which a factor axis
   * would turn into a spiral.
   *
   * A COUNT AXIS (VizBar's and VizHistogram's y, VizHeatmap's colour ramp) is
   * drawn from zero and is deliberately NOT logarithmic here: it is a magnitude
   * read as a length, and on a logarithmic axis a bar four times as long is not
   * four times the value.
   */
  readonly transform?: { readonly x?: ScaleKind; readonly y?: ScaleKind };
  /**
   * DRAW THE LINE WHERE THIS AXIS CROSSES ZERO (law 12) — the renderer's half
   * of the library's `ChannelResolution.zeroGuide`, answered by
   * {@link zeroGuideFor} (`./zeroGuide.ts`, the one owner of both the verdict
   * and the words). Absent is the picture every chart drew before this key, so
   * a chart with no zero guide is byte-identical to the one that existed before.
   *
   * ONE KEY PER CHANNEL, grouped the way `transform` is and for the same
   * reason: it is the AXIS'S OWN NATURE and not a bound of it. It is the ASK
   * and never the verdict — whether zero is actually ON the axis is decided
   * where the numbers are, by the chart, against the domain it drew on (which
   * is its OWN extent when no frame handed it one, and only the chart has
   * that).
   *
   * NAMED FOR ZERO AND NOT FOR THE CENTRE: the middle of a domain is not zero
   * unless the domain happens to be symmetric, and a line down the middle of an
   * all-positive axis would be a quiet lie. DECLARED AND NOT AUTOMATIC: a guide
   * that appeared by itself whenever a domain happened to include zero would
   * draw the same view differently at two cursors with nothing in the record
   * saying why.
   *
   * THE SAME LAW `x`/`y`/`categories`/`transform` already keep: a chart ignores
   * the entry for a channel it has no axis for, and never invents one to fit
   * the prop. Per chart, the channels that honour it — `VizScatter` x and y (a
   * Ramachandran plot's φ and ψ are the figure that asked for it), `VizLine` y
   * (its x is a run of dates or a band of categories, and neither has a zero),
   * and `VizFrame` on each axis of the merged guide it draws. Every other chart
   * draws NONE, and a def that asks one of them is refused BY NAME at the def
   * door and by the frame (`drawsZeroGuide` / `zeroGuideKindRefusal`,
   * `vizfootprint/def`) rather than quietly ignored.
   *
   * A COUNT AXIS (VizBar's and VizHistogram's y) and a box's whisker-to-whisker
   * extent are read from a baseline that IS zero, so the line would be drawn
   * over the axis that already says it — which is why those marks refuse the
   * key instead of drawing furniture twice.
   */
  readonly zeroGuide?: { readonly x?: boolean; readonly y?: boolean };
}

/**
 * The domain a chart scales by: the frame's when it was given one, its own
 * extent otherwise.
 *
 * Two guards, both because a linear scale divides by the span. A FLAT domain
 * (`lo === hi`) is widened by one on each side — exactly what `extent` does
 * with data that holds one distinct value — and a domain that is not two finite
 * numbers is not a domain at all, so the chart keeps its own rather than
 * drawing marks at NaN.
 *
 * ON A LOGARITHMIC AXIS (`kind: 'log'`) a flat domain is handed on FLAT. A
 * logarithm measures in factors, so its widening is a decade each side, and
 * that rule has one owner, {@link logDomain}, which `scaleFor` applies. Widened
 * by one here first, a single value of 0.001 became −0.999 … 1.001, the clamp
 * lifted the low end to 0.1, and the value itself was drawn far outside the
 * plot with nothing said. A chart on a logarithmic channel must pass its kind.
 */
export function domainOr(given: readonly [number, number] | undefined, own: readonly [number, number], kind?: ScaleKind): [number, number] {
  if (given === undefined || !Number.isFinite(given[0]) || !Number.isFinite(given[1])) return [own[0], own[1]];
  const [lo, hi] = [Math.min(given[0], given[1]), Math.max(given[0], given[1])];
  return lo === hi && kind !== 'log' ? [lo - 1, hi + 1] : [lo, hi];
}

/**
 * THE SPAN A COUNT IS DRAWN ON: from ZERO up to its ceiling, and never a
 * ceiling below one. A bar's and a histogram bin's length is read from zero,
 * so the floor is zero whatever a frame folded, and a column of zeroes still
 * gets a plot one unit tall with its bars on the floor.
 *
 * ONE OWNER, because three things must agree to the pixel: the bars, the
 * histogram's bins, and the guide a frame draws for a stack that holds them.
 * (A mark that is not a count scales by {@link domainOr}.)
 */
export function countSpan(given: readonly [number, number] | undefined, own: readonly [number, number]): [number, number] {
  return [0, Math.max(1, domainOr(given, own)[1])];
}

// ── which side a y axis stands on — the second axis of a frame ────────────────

/** Where a chart's y axis stands: the left edge (every chart's default), or the right — the SECOND axis of a two-scale frame (`VizFrame`, law 1). */
export type AxisSide = 'left' | 'right';

/**
 * A chart's margin box with its y-axis room on the side its axis stands on.
 * A chart keeps tick-and-label room on the LEFT (`PAD.l`) and only breathing
 * room on the right; a right axis needs the same room on the right, so the two
 * horizontal margins swap and the vertical ones stand. ONE owner of that swap:
 * the chart reads it to place its own plot, and the frame reads it to place
 * the chart's svg and to union the layers' margins — so the room the frame
 * keeps and the room the chart draws in can never be two numbers. `'left'`
 * returns the very object it was given, so a chart without the prop is
 * byte-identical to the chart before sides existed.
 */
export function padOnSide<P extends { readonly l: number; readonly r: number; readonly t: number; readonly b: number }>(pad: P, side: AxisSide | undefined): P {
  return side === 'right' ? { ...pad, l: pad.r, r: pad.l } : pad;
}
