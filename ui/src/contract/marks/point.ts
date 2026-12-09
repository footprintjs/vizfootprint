/**
 * A SCATTER: one point a kept row that holds a finite number on x and on y.
 *
 * The datum is the scatter's own (`ScatterDatum`): its id is the row's id
 * cell as text, or the row's place among all the rows when it has none (the
 * `pointMark` rule), and it carries the row, so the chart judges a highlight
 * against the row itself. A point is never placed at zero for a value it does
 * not have: such a row is counted, not drawn.
 */
import type { ScatterDatum } from '../../charts/VizScatter.js';
import { boundField } from '../../charts/binding.js';
import type { MarksInput, PreparedMarks } from './types.js';
import { isFiniteNumber, isNoValue, readerOf, tally, walkOf } from './walk.js';

/** The scatter's prepared marks: one `ScatterDatum` a drawn row. */
export function pointMarks(input: MarksInput): PreparedMarks<ScatterDatum> {
  const x = readerOf(boundField(input.encodings, 'x', 'x'));
  const y = readerOf(boundField(input.encodings, 'y', 'y'));
  const colorField = input.encodings['color'];
  const color = colorField === undefined ? undefined : readerOf(colorField);
  const id = readerOf(input.idField ?? 'id');
  const { keep, idOf } = walkOf(input);
  const count = tally();
  const marks: ScatterDatum[] = [];
  input.rows.forEach((row, i) => {
    if (!keep(row)) return count.skip('filtered');
    const cx = x(row);
    const cy = y(row);
    if (isNoValue(cx) || isNoValue(cy)) return count.skip('noValue');
    if (!isFiniteNumber(cx) || !isFiniteNumber(cy)) return count.skip('notANumber');
    count.draw();
    marks.push({ id: String(id(row) ?? i), x: cx, y: cy, ...(color === undefined ? {} : { category: String(color(row)) }), row, rowIds: [idOf(row)] });
  });
  return { marks, drawn: count.drawn(), undrawn: count.undrawn() };
}
