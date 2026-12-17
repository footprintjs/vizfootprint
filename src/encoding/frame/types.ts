import type { ColumnType } from '../../data/types.js';
import type { ResolvedDomain } from '../domains.js';
import type { YTarget } from '../../def/yTarget.js';

// ── what a fold is given ──────────────────────────────────────────────────────

/** One channel's raw material on one layer: what the column IS, and the cells as they came off the rows. */
export interface ChannelValues {
  readonly type: ColumnType;
  /** Borrowed cells — read, never mutated (the repo-wide rows law). */
  readonly values: readonly unknown[];
}

/** One layer as the fold sees it: which channels it binds, with what values, and the mark kind that decides the zero default. */
export interface FrameLayer {
  readonly layerId: string;
  /** The layer's mark (`'bar'`, `'line'`, …). Read for ONE thing: whether its magnitude channel is anchored at zero. */
  readonly chartKind?: string;
  readonly channels: Readonly<Record<string, ChannelValues>>;
}

// ── what a fold answers ───────────────────────────────────────────────────────

/**
 * A SHARED CHANNEL WITH NO SPAN TO FOLD, kept because its definition DECLARED
 * something a picture must answer to: a curve, a zero line, bounds.
 *
 * The fold has no span when no cell could be read: the read was refused, every
 * cell was a silence, `basis: 'rows'` read no rows, or a logarithm could place
 * none of them. It used to answer NOTHING for such a channel, and then every
 * key declared on it reached no picture, with no word: a view that declared a
 * logarithmic axis drew a linear one on its own extent. An invented span would
 * be a drawn lie, so none is invented. The entry carries the declared keys,
 * `unfolded: true` where the span would be, and `scaleKind`: what the column
 * would have folded as (read off the column's type, not its cells; where the
 * type is unknown too, a declared logarithm or declared bounds say it is a
 * number, because the definition door lets neither stand on anything else). A
 * renderer draws the mark's own extent on the declared curve, with the
 * declared zero line, or on the declared bounds.
 *
 * `scale` IS ABSENT ON PURPOSE. Every reader that asks `scale === 'temporal'`
 * (or another kind) before it reads `domain` keeps working unchanged: this arm
 * never matches, so no reader is handed a span that is not there.
 *
 * ONLY WHERE SOMETHING WAS DECLARED. A channel that declared none of the three
 * still gets no entry, so a frame that declares nothing is byte for byte the
 * answer it always was.
 */
export interface UnfoldedDomain {
  readonly unfolded: true;
  /** What the column would have folded as, had a cell been readable. Ask {@link scaleKindOf}, which answers for a folded channel too. */
  readonly scaleKind: ResolvedDomain['scale'];
  readonly scale?: undefined;
  readonly domain?: undefined;
}

/** A shared channel, folded or not: the arm of {@link ResolvedChannel} that is one scale across the layers. */
type SharedResolvedChannel = Extract<ResolvedChannel, { readonly mode: 'shared' }>;

/**
 * WHAT A SHARED CHANNEL'S COLUMN IS — a number, a date or a category — whether
 * or not a span could be folded for it: the fold's `scale`, or an unfolded
 * entry's `scaleKind`. One owner, so no reader re-derives it. A question about
 * the COLUMN asks here (is this x a band? which guide is drawn?); a question
 * about the SPAN reads `domain`, after narrowing by `scale`.
 */
export function scaleKindOf(channel: SharedResolvedChannel): ResolvedDomain['scale'] {
  return channel.scale ?? channel.scaleKind;
}

/**
 * One channel, resolved: the mode, who draws the guide, and — when the channel
 * is shared and something could be folded — the domain with its scale kind.
 * An `independent` channel carries no domain by definition: each layer keeps
 * its own scale, and each draws its own guide.
 */
export type ResolvedChannel =
  | ({
      readonly mode: 'shared';
      /** Which rows the caller folded — echoed from the declaration, never decided here. */
      readonly basis: 'table' | 'rows';
      readonly guide: 'merged' | 'per-layer';
      /** WHICH SCALE A RENDERER MUST BUILD. Echoed from the declaration and absent unless one was declared, so a linear axis carries no key at all (`scaleFor`, `ui/src/primitives/scales.ts`, is the one owner of the answer on the chart side). */
      readonly transform?: 'linear' | 'log';
      /** WHETHER A LINE IS DRAWN WHERE THIS AXIS CROSSES ZERO. Echoed from the declaration, exactly as `transform` is, and absent unless one was declared — see {@link ChannelResolution.zeroGuide} for why the fold does not decide it. */
      readonly zeroGuide?: boolean;
      /** A reference value or interval, carried independently of the domain fold. */
      readonly target?: YTarget;
      /**
       * WHAT THE QUANTITY CAN BE — the declared extent this axis is read on
       * ({@link ChannelResolution.bounds}), echoed and NEVER folded. It sits
       * beside `domain` rather than replacing it because the two are different
       * claims: `domain` is what this data reaches, `bounds` is what the
       * quantity can reach, and a reader that has both can see a table covering
       * a third of its own axis. The CHART prefers it when it draws (`spanOf`,
       * `ui/src/contract/renderers.tsx`).
       */
      readonly bounds?: readonly [number, number];
      /**
       * A DECLARED `zero` THE FOLD COULD NOT APPLY. `zero` asks a number span to
       * reach zero (or not to). The fold applies it to the span and says nothing
       * more, so on a number axis this key is ABSENT. Where the column folded as
       * a category or a date there is no zero to reach: the declaration is
       * echoed here, untouched, so a renderer can refuse it in words where it
       * used to reach no picture with no word. (The definition door refuses it
       * for a column whose type is declared; this is how the same refusal
       * reaches a column whose type is known only from its cells, or one bound
       * after the build.)
       */
      readonly zero?: boolean;
    } & (ResolvedDomain | UnfoldedDomain))
  | { readonly mode: 'independent'; readonly guide: 'per-layer'; readonly transform?: 'linear' | 'log'; readonly target?: YTarget; readonly zeroGuide?: boolean };
