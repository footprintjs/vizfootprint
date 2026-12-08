/**
 * WHAT A CHART SAYS ABOUT ITS OWN DRAWING. A chart that draws in slices is
 * not finished until its last slice is in, and it says so for as long as that
 * takes; a draw that stopped short says where it stopped and why. The counts
 * are of the chart's marks (all of them, and the ones in the picture so far):
 * never a claim about the data, whose counts, selection and hover are always
 * taken from all of it.
 */

/** What a chart's marks are called in its sentences: one, and many. */
export type MarkNoun = readonly [one: string, many: string];

export const POINTS: MarkNoun = ['point', 'points'];

/** A count for a reader, thousands separated the same way on every machine. */
export const counted = (n: number): string => n.toLocaleString('en-US');

const of = (drawn: number, total: number, noun: MarkNoun): string => `${counted(drawn)} of ${counted(total)} ${total === 1 ? noun[0] : noun[1]}`;

/** While it draws: `drawing: 40,000 of 120,000 points`. */
export function drawingWords(drawn: number, total: number, noun: MarkNoun = POINTS): string {
  return `drawing: ${of(drawn, total, noun)}`;
}

/** How a draw ended when it did not finish. */
export type DrawStop = 'failed' | 'cancelled';

/** A draw that stopped short: `the drawing failed at 3,000 of 120,000 points: <why>`. */
export function stoppedWords(stop: DrawStop, drawn: number, total: number, why: string, noun: MarkNoun = POINTS): string {
  return `the drawing ${stop === 'failed' ? 'failed' : 'was cancelled'} at ${of(drawn, total, noun)}: ${why}`;
}

/** Said once to a screen reader when a sliced draw starts, and once when its last slice is in. */
export function startedWords(total: number, noun: MarkNoun = POINTS): string {
  return `drawing ${counted(total)} ${noun[1]}`;
}

export function finishedWords(total: number, noun: MarkNoun = POINTS): string {
  return `all ${counted(total)} ${noun[1]} are drawn`;
}
