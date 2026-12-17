import type { CSSProperties, ReactNode } from 'react';
import type { ThemeMode, ThemeTokens } from 'vizfootprint/theme';
import type { LayoutChange, LayoutView } from '../../adapter/types.js';
import type { ChartSize } from '../../primitives/ChartFrame.js';

/** One chart cell — rendered at its measured size so it fills its share of the middle band. */
export interface CockpitChart {
  readonly id: string;
  /** Spoken name for controls. Id remains the stable address. */
  readonly label?: string;
  /** Relative width on the desktop grid (default 1 — e.g. 3 vs 2 gives a wider scatter). */
  readonly weight?: number;
  /**
   * The least width, in px, this chart draws in: the width its chart frame (the `size` `render` receives)
   * must have, as the chart's own refusal names it. On the desktop flow band, a chart that would get less
   * makes the band wrap onto the fewest rows that give every chart its width (`./flowRows.ts`); the rows
   * share the height, so nothing scrolls. Omitted: the chart takes its weighted share, whatever it is.
   */
  readonly minWidth?: number;
  /**
   * The least height, in px, this chart draws in, as its own refusal names it (at the width it is drawn at).
   * A focus-rail thumbnail draws its chart at least `minWidth` × max(`minHeight`, {@link THUMBNAIL_DRAW_HEIGHT})
   * before scaling it to the slot, so a chart taller than the default (a heatmap of many rows) is still drawn.
   * The flow and grid bands do not read it: a chart's least height changes with its width, and the rows share
   * the band's height, so a short window can still leave a chart too short, which it then says itself.
   */
  readonly minHeight?: number;
  /** A one-line caption under the chart. */
  readonly caption?: ReactNode;
  /** Render the chart; pass `size.width`/`size.height` straight to the chart's props. */
  readonly render: (size: ChartSize) => ReactNode;
  /** SET-1: true when this chart's view holds a live selection — shows the ✕ clear affordance (needs `onClear`). */
  readonly active?: boolean;
  /** SET-1: clear this chart's OWN selection — a real commit with a cause. Rendered as a ✕ pill beside the chart when `active`. */
  readonly onClear?: () => void;
  /** Open the editor for THIS chart — rendered as a ✎ on the cell (shown on hover and focus), never a floating button over the cockpit. */
  readonly onEdit?: () => void;
}

/** One entry of the cockpit's menu (⋯): the host's acts, in the host's words. */
export interface CockpitMenuItem {
  readonly id: string;
  readonly label: ReactNode;
  readonly icon?: ReactNode;
  readonly onSelect: () => void;
  readonly disabled?: boolean;
  /** One line under the label, when the act needs a word of explanation. */
  readonly hint?: string;
}

/**
 * PRESENT MODE AS A SLIDESHOW — the story layer's live lens. The dashboard
 * itself is the slide: the host seeks the session to each named bookmark
 * and hands the cockpit the bookmark's words; the cockpit takes the screen
 * (fullscreen when the browser allows), hides every strip but a slim slide
 * bar, and walks prev/next on the arrow keys and space. Interactions stay
 * off: nothing is recorded in a slideshow (the cockpit is read-only).
 */
export interface CockpitSlideshow {
  readonly active: boolean;
  /** The bookmark's label. */
  readonly title: string;
  /** The dashboard's words at this bookmark (its caption), when it has any. */
  readonly words?: string;
  /** 0-based position and the count of bookmarks on the presented lineage. */
  readonly index: number;
  readonly count: number;
  readonly onPrev: () => void;
  readonly onNext: () => void;
  readonly onExit: () => void;
}

/** One report chip on the status strip — opens a large modal hosting `content`. */
export interface CockpitReport {
  readonly id: string;
  /** Chip label AND modal title. */
  readonly title: ReactNode;
  readonly icon?: ReactNode;
  /** Live badge on the chip (a count) — glanceable while the modal is closed. */
  readonly badge?: ReactNode;
  /** The panel the modal hosts (an existing component, unchanged). */
  readonly content: ReactNode;
}

/** The cockpit's push-aside panel. */
export interface CockpitAside {
  readonly open: boolean;
  readonly title: string;
  readonly onClose?: () => void;
  readonly children?: ReactNode;
  /** Width in CSS pixels when open. Default 380. */
  readonly width?: number;
}

export interface VizCockpitProps {
  /** The time-travel strip (pinned top). */
  readonly top?: ReactNode;
  /**
   * A second row inside the top strip, under the time bar, the layout choice
   * and the menu (the desk's "In force" chips). Omitted or null, no row is
   * drawn: a row that is always there stops being read.
   */
  readonly topBelow?: ReactNode;
  readonly charts?: readonly CockpitChart[];
  readonly reports?: readonly CockpitReport[];
  /**
   * A side panel that PUSHES the dashboard aside (the arrangement plane's
   * drawer): it reserves its width inside the cockpit instead of floating over
   * it, animates open and closed (no motion under prefers-reduced-motion), and
   * never blocks the charts — so an edit made in it is seen happening. Use it
   * for the chart editor; use `EditorDrawer` from `vizfootprint/ui/editor`
   * when there is no cockpit to push.
   */
  readonly aside?: CockpitAside;
  /** The left side of the status strip (rows selected, provider label …). */
  readonly status?: ReactNode;
  /**
   * A non-blocking overlay host (BR-2: the `<ForkToast>` lives here). Rendered
   * inside the themed root but position-fixed — it never takes layout space,
   * so the zero-scroll invariant holds with or without a toast showing.
   */
  readonly toast?: ReactNode;
  /**
   * LY-1: the arrangement at the cursor — the adapter's `state.layout`.
   * Providing it turns on the switcher, drag-to-reorder, and the focus rail.
   * Omitted → the original weighted flow band, no arrangement chrome.
   */
  readonly layout?: LayoutView;
  /** LY-1: every arrangement gesture lands here — wire to `view.setLayout`. */
  readonly onLayoutChange?: (change: LayoutChange) => void;
  /** The cockpit's menu (⋯) at the top right: the host's acts. Omitted → no menu. */
  readonly menu?: readonly CockpitMenuItem[];
  /** Present mode as a fullscreen slideshow over the bookmarks (see {@link CockpitSlideshow}). */
  readonly slideshow?: CockpitSlideshow;
  /** Present mode: dim + block the charts, show the note. */
  readonly readOnly?: boolean;
  readonly readOnlyNote?: ReactNode;
  /** The cockpit's own theme: a whole token set or the part to override. Declared on the cockpit's root, so it reaches everything inside. */
  readonly theme?: ThemeTokens;
  /** Force the shipped light or dark values; omitted, the operating system's preference decides. */
  readonly mode?: ThemeMode;
  readonly className?: string;
  readonly style?: CSSProperties;
}
