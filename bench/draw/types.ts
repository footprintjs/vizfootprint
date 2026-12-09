/**
 * DRAW BENCH — THE SHAPES the page, the runner and the table share.
 *
 * A run ends in exactly one outcome, and only `drawn` carries timings for every
 * phase: a refusal, a page error, a wrong mark count, a crash or a timeout is
 * said as what it is and never folded into a number.
 */

/**
 * The charts the bench draws: two big-mark kinds, the line again as MANY SHORT
 * series (`line-series`: the same count of points dealt over `Settings.series`
 * series), and the binned control.
 */
export type ChartKind = 'scatter' | 'line' | 'line-series' | 'histogram';

export const CHART_KINDS: readonly ChartKind[] = ['scatter', 'line', 'line-series', 'histogram'];

/** One timed phase: a mount, a hover, the same rows pushed again, or a selection change. */
export interface Phase {
  /** From the state change to React's first commit returning (ms). A chart that draws in one pass has every mark in the DOM here; one that draws in slices has its first. */
  readonly domMs: number;
  /** From the state change to the first task after the next animation frame: the first frame's style, layout and paint included (ms). */
  readonly paintMs: number;
  /**
   * From the state change to the first task after the frame in which the chart no longer says it is
   * drawing (`aria-busy` on its svg): the whole change painted (ms). Equal to `paintMs` for a chart
   * that drew in one pass.
   */
  readonly settledMs: number;
  /** The animation frames waited until settled: 1 for a chart that drew in one pass. */
  readonly frames: number;
  /** The longest main-thread long task (50 ms or more) seen from the state change until settled, or null when none was. */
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
      /** The host's hover set on one row of a settled chart. */
      readonly hover: Phase;
      /** The hover moved to another row: one mark loses the look and one gains it. */
      readonly hoverMove: Phase;
      /** The same rows and the same everything pushed once more: a host update that changes nothing. */
      readonly again: Phase;
      /** One selection clause handed to the chart, the hover still standing. */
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
  /** How many series `line-series` deals its points over. */
  readonly series: number;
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

/** The longest long task of one phase, over the drawn runs that saw one; `runs` says how many did. */
export interface LongTasks {
  readonly longest: Spread | null;
  readonly runs: number;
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
  /** The first frame painted. */
  readonly firstDrawPaint: Spread | null;
  /** Every mark painted. */
  readonly firstDrawSettled: Spread | null;
  /** The longest task in the first draw, until every mark was painted. */
  readonly longestTask: LongTasks;
  readonly hoverPaint: Spread | null;
  readonly hoverLongestTask: LongTasks;
  readonly hoverMovePaint: Spread | null;
  /** The same rows pushed again: until the update returned (`domMs`), which is the work the push itself costs. */
  readonly againDom: Spread | null;
  readonly selectionPaint: Spread | null;
  readonly selectionLongestTask: LongTasks;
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
