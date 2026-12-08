/**
 * DRAW BENCH — THE SHAPES the page, the runner and the table share.
 *
 * A run ends in exactly one outcome, and only `drawn` carries timings for every
 * phase: a refusal, a page error, a wrong mark count, a crash or a timeout is
 * said as what it is and never folded into a number.
 */

/** The three first-party charts the bench draws: two big-mark kinds and the binned control. */
export type ChartKind = 'scatter' | 'line' | 'histogram';

export const CHART_KINDS: readonly ChartKind[] = ['scatter', 'line', 'histogram'];

/** One timed phase: a mount, a hover or a selection change. */
export interface Phase {
  /** From the state change to React's commit returning, with the chart's marks in the DOM (ms). */
  readonly domMs: number;
  /** From the state change to the first task after the next animation frame: style, layout and paint included (ms). */
  readonly paintMs: number;
  /** The longest main-thread long task (50 ms or more) seen in the phase's window, or null when none was. */
  readonly longestTaskMs: number | null;
  /** How many long tasks the window held. */
  readonly longTasks: number;
  /** How many marks wear the phase's look afterwards (drawn marks on a mount, hovered marks, selected or dimmed marks). */
  readonly marks: number;
}

/** What the page answers for one run. */
export type PageRun =
  | {
      readonly outcome: 'drawn';
      /** Generating the seeded data in the page, before any timer — reported, never part of a phase. */
      readonly prepareMs: number;
      readonly firstDraw: Phase;
      readonly hover: Phase;
      readonly selection: Phase;
      /** Elements in the document after the first draw. */
      readonly domNodes: number;
      /** `performance.memory.usedJSHeapSize` after the first draw (a Chromium-only reading), or null where the browser has none. */
      readonly heapBytes: number | null;
    }
  | { readonly outcome: 'refused'; readonly sentence: string; readonly prepareMs: number; readonly firstDraw: Phase }
  | { readonly outcome: 'wrong'; readonly reason: string }
  | { readonly outcome: 'error'; readonly message: string };

/** What the runner adds: the browser could not answer at all. */
export type HostRun =
  | { readonly outcome: 'timed-out'; readonly afterMs: number }
  | { readonly outcome: 'crashed'; readonly message: string }
  | { readonly outcome: 'not-attempted'; readonly because: string };

export type RunOutcome = (PageRun | HostRun)['outcome'];

/** One run as the results file keeps it. */
export type RunRecord = { readonly chart: ChartKind; readonly rows: number; readonly rep: number } & (PageRun | HostRun);

/** The positive control: a deliberate 80 ms block must come back as a long task, or the long-task column is void. */
export interface DetectorControl {
  readonly longTasks: number;
  readonly maxDurationMs: number;
  readonly live: boolean;
}

export interface Machine {
  readonly cpu: string;
  readonly cores: number;
  readonly memoryBytes: number;
  readonly platform: string;
  readonly release: string;
  readonly arch: string;
  readonly node: string;
  readonly chromium: string;
  readonly playwrightCore: string;
}

export interface Settings {
  readonly seed: number;
  readonly plan: readonly PlanStep[];
  readonly charts: readonly ChartKind[];
  readonly timeoutMs: number;
  readonly chart: { readonly width: number; readonly height: number };
  readonly viewport: { readonly width: number; readonly height: number; readonly deviceScaleFactor: number };
  readonly buckets: number;
}

export interface PlanStep {
  readonly rows: number;
  readonly runs: number;
}

/** The middle and the ends of a set of readings. */
export interface Spread {
  readonly n: number;
  readonly median: number;
  readonly min: number;
  readonly max: number;
}

/** One chart at one size, summarized. Timings come from `drawn` runs only. */
export interface PointSummary {
  readonly chart: ChartKind;
  readonly rows: number;
  readonly planned: number;
  readonly outcomes: Readonly<Partial<Record<RunOutcome, number>>>;
  /** The words for every run that did not draw, one per distinct reason. */
  readonly notes: readonly string[];
  readonly firstDrawDom: Spread | null;
  readonly firstDrawPaint: Spread | null;
  /** Over the drawn runs that saw a long task in their first draw; `withLongTask` says how many did. */
  readonly longestTask: Spread | null;
  readonly withLongTask: number;
  readonly hoverPaint: Spread | null;
  readonly selectionPaint: Spread | null;
  readonly heapBytes: Spread | null;
  readonly domNodes: Spread | null;
}

export interface Results {
  readonly generatedAt: string;
  readonly machine: Machine;
  readonly settings: Settings;
  readonly detectorControl: DetectorControl;
  readonly runs: readonly RunRecord[];
  readonly points: readonly PointSummary[];
}
