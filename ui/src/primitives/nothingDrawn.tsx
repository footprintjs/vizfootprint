/**
 * A CHART WITH NOTHING TO DRAW INVENTS NO SCALE, AND SAYS WHY IT IS EMPTY.
 *
 * With no mark to place, an axis that sizes itself has no span to size by. Every chart used to fall back to
 * `[0, 1]` and tick it ("0, 0.2, … 1.0"), which reads as data on that range. d3 has the honest answer:
 * `d3.extent([])` is `[undefined, undefined]`, and an axis over a scale with no domain draws no ticks. So
 * here, with nothing drawn, an axis is ticked only over a span the HOST gave (a `domain` pair, a recorded
 * window): that range is the host's statement. The chart keeps its frame and its axis titles, and the
 * placeholder span stays only as the geometry the frame is drawn in.
 *
 * WHY IT IS EMPTY is said in the chart's accessible name and in visible text in the plot (Highcharts'
 * no-data message stands in the same place), one sentence for both, in the words the library already counts rows in:
 *   - the host's count from a marks door (`undrawn`, `../contract/marks`): "every row is filtered out" when
 *     the filter took them all, else that door's own sentence (`undrawnWords`);
 *   - the chart's own count of what it was handed and could not place ("1 value is not drawn: …"), or of the
 *     rows whose cell has no value or cannot be placed, counted apart, in the doors' words;
 *   - "no rows" when it was handed none.
 */
import type { JSX } from 'react';
import type { UndrawnRows } from '../contract/marks/types.js';
import { undrawnWords, type AxisTakes } from '../contract/marks/words.js';
import { numberText } from './amount.js';
import { TICK_CHAR_PX, type ScaleKind } from './scales.js';

/**
 * MAY THIS AXIS BE TICKED? Always while the chart draws a mark. With none, only over a span the host gave
 * (`given`: a `domain` pair or a recorded window), and only when it is a span: two finite numbers that differ
 * (in either order, as `domainOr` reads them), both above zero on a logarithmic axis (`kind: 'log'`). A
 * zero-width span such as `[5, 5]` is a point, and the chart would have to invent the width it ticks.
 */
export function ticksOn(drawn: number, given: readonly [number, number] | undefined, kind?: ScaleKind): boolean {
  if (drawn > 0) return true;
  if (given === undefined || !Number.isFinite(given[0]) || !Number.isFinite(given[1]) || given[0] === given[1]) return false;
  return kind !== 'log' || Math.min(given[0], given[1]) > 0;
}

/** What a chart tells {@link nothingDrawn}. */
export interface EmptyAsk {
  /** How many marks the chart places. */
  readonly drawn: number;
  /** How many data items it was handed. */
  readonly given: number;
  /** The host's count of the rows that draw nothing (`PreparedMarks.undrawn`, from a marks door). */
  readonly undrawn?: UndrawnRows;
  /** The kinds the axis places, for the door's `notANumber` clause. */
  readonly takes?: AxisTakes;
  /**
   * The chart's own counts of what it was handed and could not place, as it appends them to its name while it
   * draws (`excludedNote`, `undatedNote`, `noValueNote` — each with its leading " — "), or empty strings for
   * none. An empty chart's sentence carries them, so the chart leaves them out of its name.
   */
  readonly said?: readonly string[];
  /** A count of what it could not place that none of `said` covers, in the doors' words. */
  readonly unsaid?: string;
}

/**
 * What an empty chart says: one sentence, `text`, drawn in its plot and added to its accessible name as
 * `name` (the same words after the name's " — "). The sentence carries the chart's own counts (`said`), so a
 * chart that is empty leaves those out of its name rather than saying them twice.
 */
export interface Empty {
  readonly name: string;
  readonly text: string;
}

const LEAD = ' — ';

/** Why the chart is empty, or `undefined` while it draws a mark. */
export function nothingDrawn(ask: EmptyAsk): Empty | undefined {
  if (ask.drawn > 0) return undefined;
  const own = (ask.said ?? []).filter((note) => note !== '').map((note) => (note.startsWith(LEAD) ? note.slice(LEAD.length) : note));
  const counted = ask.undrawn === undefined ? 0 : ask.undrawn.filtered + ask.undrawn.noValue + ask.undrawn.notANumber + ask.undrawn.outside;
  const host = counted === 0 ? undefined : ask.undrawn!.filtered === counted ? 'every row is filtered out' : undrawnWords(ask.undrawn!, ask.takes === undefined ? {} : { takes: ask.takes });
  // the reasons: the host's count, the chart's own counts, or "no rows" when there is none
  const named = [host, ...own, ask.unsaid].filter((why): why is string => why !== undefined);
  if (named.length === 0) named.push(ask.given === 0 ? 'no rows' : `${numberText(ask.given)} ${ask.given === 1 ? 'row draws' : 'rows draw'} nothing`);
  const text = `nothing is drawn: ${named.join('; ')}`;
  return { name: `${LEAD}${text}`, text };
}

/** The height of one line of the empty note, in svg units. */
const LINE = 14;

/** `text` broken at spaces into lines of at most `room` units, a word longer than a line on its own line. */
export function wrapWords(text: string, room: number): readonly string[] {
  const most = Math.max(1, Math.floor(room / TICK_CHAR_PX));
  const lines: string[] = [];
  for (const word of text.split(' ')) {
    const last = lines[lines.length - 1];
    if (last !== undefined && last.length + 1 + word.length <= most) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/** The plot an empty note is centred in, in svg units. */
export interface NotePlot {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/**
 * THE VISIBLE WORDS OF AN EMPTY CHART, centred in its plot and wrapped to its width. The lines that do not
 * fit the plot's height are left out and the last one shown ends in "…"; the whole sentence is kept in a
 * `<title>`. Hidden from assistive technology: the chart's accessible name says the same.
 */
export function EmptyNote({ text, plot }: { readonly text: string; readonly plot: NotePlot }): JSX.Element {
  const every = wrapWords(text, plot.right - plot.left);
  const fit = Math.max(1, Math.floor((plot.bottom - plot.top) / LINE));
  const lines = every.length <= fit ? every : [...every.slice(0, fit - 1), `${every[fit - 1]!}…`];
  const x = (plot.left + plot.right) / 2;
  const first = (plot.top + plot.bottom) / 2 - ((lines.length - 1) * LINE) / 2;
  return (
    <text className="vzf-empty-note" x={x} y={first} textAnchor="middle" aria-hidden="true" data-empty="">
      <title>{text}</title>
      {lines.map((line, at) => <tspan key={at} x={x} dy={at === 0 ? 0 : LINE}>{line}</tspan>)}
    </text>
  );
}
