import type { YTarget } from '../yTarget.js';

/**
 * HOW ONE CHANNEL'S SCALE IS RESOLVED ACROSS A VIEW'S LAYERS — the frame's
 * half of "layers on one frame".
 *
 * A view is an ordered stack of LAYERS over ONE FRAME, and the frame owns the
 * scales, the axes and the legends. Per channel it declares a RESOLUTION and
 * nothing else:
 *
 * - `mode: 'shared'` — one domain folded across every layer that binds the
 *   channel, so equal values sit at equal pixels in every layer.
 * - `mode: 'independent'` — each layer keeps its own scale, and each draws its
 *   own guide. Never available on the quantitative channel of a `bar`,
 *   `histogram` or `boxplot`: a bar measured against a second axis is a lie
 *   about its own height.
 *
 * **`domain` IS A WORD AND NEVER NUMBERS.** `domain: 'union'` says how LAYERS
 * combine their extents; the numbers it produces are folded from the rows by
 * `frameDomains` (`vizfootprint/def` — the door that re-exports the encoding
 * plane, PACKAGING.md, Law 1) at every update, so an axis can never disagree
 * with the data under it.
 *
 * The ONE numeric pair this type carries is {@link ChannelResolution.bounds},
 * and it is the opposite idea rather than an exception to that one: a fact
 * about what the QUANTITY can be (a torsion angle is −180…180 by definition),
 * which no fold over rows can know and no fold may overwrite.
 *
 * ```ts
 * frame: {
 *   x: { mode: 'shared', basis: 'table' },   // the axis does not move when a filter elsewhere lands
 *   y: { mode: 'shared', zero: true },       // one zero policy for the whole stack
 *   color: { mode: 'independent' },          // each layer legends its own categories
 * }
 * ```
 */
export type ChannelResolution =
  | {
      readonly mode: 'shared';
      /** The only fold there is — a word, never numbers. Default `'union'`. */
      readonly domain?: 'union';
      /**
       * WHICH ROWS the domain is folded over. `'table'` (the default) = the
       * table's rows at the cursor, so a filter elsewhere does not move the
       * axis (vgplot's `Fixed`); `'rows'` = only the rows this frame draws, so
       * the axis breathes with every selection.
       */
      readonly basis?: 'table' | 'rows';
      /**
       * `'merged'` (the default) = ONE axis/legend for the stack, drawn by the
       * frame; `'per-layer'` = the frame folds one domain but each layer still
       * draws its own guide.
       */
      readonly guide?: 'merged' | 'per-layer';
      /**
       * Extend the folded domain to include 0. One policy for the whole
       * channel — a stack cannot have two. Absent means the kinds decide:
       * a `bar` / `histogram` / `boxplot` layer anchors its magnitude channel
       * at zero, anything else takes the data's own union (`zeroPolicyFor`,
       * `vizfootprint/def` — the one owner of that default).
       */
      readonly zero?: boolean;
      /**
       * LINEAR OR LOGARITHMIC — the axis's own nature, and the frame is where
       * it is said. Default `'linear'`.
       *
       * NOT a `ColumnScale` (`../../data/types.ts`, `'discrete' | 'continuous'`):
       * that is the COLUMN's nature, and the same column is drawn linear on one
       * chart and logarithmic on another. NOT a second per-channel block on the
       * encoding declaration either — an axis has ONE owner, and `zero` already
       * lives here.
       *
       * `'log'` is refused with `zero: true` (a logarithmic axis has no zero),
       * on a channel whose bound column is not a number, and on the MAGNITUDE
       * channel of a `bar`/`histogram`/`boxplot` — a bar's length IS its
       * quantity, and on a log axis a bar four times as long is not four times
       * the value. A POSITION channel of those marks may still be logarithmic
       * (a histogram of log-spaced bins is legitimate). The cells a logarithm
       * cannot place — a zero, a negative — are DATA, not declaration, so they
       * are excluded and COUNTED by the fold (`ResolvedDomain.excluded`), never
       * refused at the door and never silently dropped.
       */
      readonly transform?: 'linear' | 'log';
      /**
       * ZERO IS A PLACE ON THE AXIS, AND A CHART MAY BE TOLD TO DRAW IT — one
       * line inside the plot where this channel's scale crosses zero, so
       * positive and negative read as two sides of an origin. Default: no line.
       *
       * NAMED FOR ZERO, NOT FOR THE CENTRE. The middle of a domain is not zero
       * unless the domain happens to be symmetric: a backbone angle runs
       * −180…180 and zero is the middle, a solvent-accessible area runs 0…226
       * and zero is the edge. A key named for the centre would draw a line down
       * the middle of an all-positive domain, where the middle means nothing —
       * a quiet lie, drawn.
       *
       * DECLARED, NEVER AUTOMATIC, and the reason is a correctness argument
       * rather than house style. A guide that appeared by itself whenever a
       * folded domain happened to include zero would make the SAME VIEW DRAW
       * DIFFERENTLY AT TWO CURSORS — absent before the data crossed zero,
       * present after — with nothing in the record saying why. A picture that
       * changes its own furniture for reasons the log does not carry is the one
       * thing this library refuses to ship. (An automatic default was
       * considered and refused: see `../../encoding/README.md`.)
       *
       * IT IS THE AXIS'S OWN NATURE, like {@link transform}, so it is declared
       * here — one owner per axis — and rides on both modes and on a layerless
       * view. It is not a host PROP: a prop the record never sees is a picture
       * whose provenance cannot name its own furniture.
       *
       * REFUSED AT THIS DOOR on a channel that is not positional, on a mark
       * that does not draw one (`drawsZeroGuide` — a point on x and y, a line
       * on y), and beside `transform: 'log'` in the logarithm's own words
       * (`noZeroOnALogAxis`). The ONE thing the door cannot judge is whether
       * zero is inside the domain, because no domain is typed by hand — the
       * CHART holds the numbers it drew on and refuses there, in words, in the
       * picture (`refuse on evidence, never on ignorance`).
       *
       * THE FOLD DOES NOT DECIDE IT. `frameDomains` echoes the key onto
       * `ResolvedChannel` and nothing more, because the domain the fold holds is
       * not always the domain drawn — a chart with no frame draws its own extent
       * — and the one thing that always holds both is the chart.
       */
      readonly zeroGuide?: boolean;
      readonly target?: YTarget;
      /**
       * WHAT THE QUANTITY CAN BE — the extent this axis is read on, declared
       * rather than folded. `[-180, 180]` for a backbone torsion angle,
       * `[0, 100]` for a percentage, `[0, 1]` for a probability, `[-1, 1]` for
       * a correlation. Default: the fold's own union over the rows.
       *
       * IT IS A FACT ABOUT THE QUANTITY, NOT ABOUT THE ROWS, and that is the
       * whole argument for declaring it. A torsion angle is −180…180 by
       * definition; a Ramachandran plot whose axes run the extent of the
       * residues that happen to be in the table draws a residue at 107° hard
       * against the right edge, where it reads as the edge of torsion space
       * when it is nowhere near it. The axis says what the quantity CAN be, the
       * marks say what this entry HAPPENS to be, and conflating the two is the
       * defect — so this is the one numeric pair a frame may carry, and it may
       * never be folded from the data.
       *
       * WHY NOT `domain`: that word is taken, and for the opposite idea.
       * `domain: 'union'` is a WORD naming how LAYERS combine their extents —
       * a fold, never numbers (R1) — and this is the extent a QUANTITY is read
       * on, which no fold may produce. Two ideas, two keys.
       *
       * WHY NOT `range`: taken twice already. The agent tool surface spells a
       * filter's interval `range` (`../../agent/toolMenu/dispatchSchema.ts`;
       * `range: null` clears it, `../../agent/toolCall/action.ts`), which narrows
       * the ROWS, and `linearScale` spells the PIXEL pair `range` (`ui/src/primitives/scales.ts`), which is d3's
       * meaning. A third meaning of one word, pointing the opposite way from
       * the first, is how a vocabulary stops being readable.
       *
       * REFUSED AT THIS DOOR unless it is a pair of finite numbers with the low
       * one first (a reversed pair is a typo and a flat one is not an extent),
       * on a channel bound to a column that is not a number, on an
       * `independent` channel (each layer keeps its own scale there, so there is
       * no one axis for one claim — it is refused by name with the other keys
       * an independent channel has no use for), and with a non-positive bound
       * beside `transform: 'log'`, because a logarithm cannot be read from one.
       *
       * IT NEVER HIDES A VALUE. A cell outside the declared bounds is still
       * drawn at its true position — nothing is dropped, the band axis's law —
       * and it is COUNTED and SAID, in the picture and in the accessible name
       * (`outsideNotes`, `ui/src/primitives/scales.ts`, beside the
       * sentence for what a logarithm could not place). A value outside means
       * either the data is wrong or the claim is, and either way the reader is
       * told.
       */
      readonly bounds?: readonly [number, number];
    }
  | {
      readonly mode: 'independent';
      /** Only `'per-layer'` is meaningful: there is no merged guide for scales that disagree. */
      readonly guide?: 'per-layer';
      /** Linear or logarithmic — each layer's own scale is still an AXIS, so it is said here too. Default `'linear'`. */
      readonly transform?: 'linear' | 'log';
      /** A line where this channel crosses zero — each layer's own scale is still an AXIS, so it is said here too (see the shared arm). Default: no line. */
      readonly zeroGuide?: boolean;
      readonly target?: YTarget;
    }
  | {
      /**
       * THE AXIS ALONE — the arm a view with NO LAYERS declares: every key the
       * axis has and no `mode`, because `shared` versus `independent` is a
       * question about layers and there are none (the validator refuses a
       * `mode` here by name). It is an ARM of this same union rather than a
       * type of its own, so `transform` and `zero` are declared and read
       * identically whether or not the view has layers, and the FOLD reads it
       * as shared (`resolutionFor`, `../../encoding/frame.ts`).
       *
       * A LAYERED view may not use this arm — a resolution with no mode is
       * refused at the door, which TypeScript cannot tell apart because
       * whether layers exist is a fact about a sibling key.
       */
      readonly mode?: undefined;
      readonly domain?: 'union';
      readonly basis?: 'table' | 'rows';
      readonly guide?: 'merged' | 'per-layer';
      readonly zero?: boolean;
      readonly transform?: 'linear' | 'log';
      readonly zeroGuide?: boolean;
      readonly target?: YTarget;
      /** What the quantity CAN be, on a view with no layers — see the shared arm. A plain Ramachandran scatter is the figure that asked for it. */
      readonly bounds?: readonly [number, number];
    };
