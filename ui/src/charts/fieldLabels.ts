/**
 * WHAT A HOST PUTS ON `RenderState.fieldLabels` (protocol 2.3): the label and
 * the unit a person declared for each field a view draws, read off the
 * session's column projection (`SessionViewState.columns`) for the view's
 * table. A chart mounted directly reads the same projection (`columns`), so a
 * view prints the same axis words whichever way it is mounted.
 *
 * ```ts
 * view.update({ ...state, ...renderHoverOn(hover, table), ...renderFieldLabelsOn(st.columns, table, encodings) });
 * // a layer of a frame: the same call against the layer's own table
 * const layer = { layerId, table, rows, encodings, ...renderFieldLabelsOn(st.columns, table, encodings) };
 * ```
 *
 * LEAST DATA. Only the fields `encodings` names, each once, and only the label
 * and the unit, each key present only when declared. A field with neither is
 * left out, and when no drawn field has either the answer is `{}`, so the
 * state of a view with nothing declared is what it was before 2.3.
 *
 * ANY NAME. The table is read from the projection by the cell law
 * (`vizfootprint/data` · `cellOf`): a table named `constructor` is found only
 * where one is listed. A field is found by `column.field === field`, and the
 * answer is a list, never a record keyed by field, for the same reason.
 */
import { cellOf } from 'vizfootprint/data';
import type { TitledColumn } from 'vizfootprint/def';

/**
 * `{ fieldLabels }` for the fields `encodings` names on `table`, or `{}` when nothing is declared for any of them.
 * `columns` takes the part of a column this reads, a subset of the store's `ColumnView`, so
 * `SessionViewState.columns` is passed straight in.
 */
export function renderFieldLabelsOn(
  columns: Readonly<Record<string, readonly TitledColumn[]>>,
  table: string | undefined,
  encodings: Readonly<Record<string, string>>,
): { readonly fieldLabels?: readonly TitledColumn[] } {
  const listed = table === undefined ? undefined : cellOf(columns, table);
  if (!Array.isArray(listed)) return {};
  const of = listed as readonly TitledColumn[];
  const seen = new Set<string>();
  const labels: TitledColumn[] = [];
  for (const field of Object.values(encodings)) {
    if (seen.has(field)) continue;
    seen.add(field);
    const column = of.find((c) => c.field === field);
    if (column === undefined || (column.label === undefined && column.unit === undefined)) continue;
    labels.push({ field, ...(column.label === undefined ? {} : { label: column.label }), ...(column.unit === undefined ? {} : { unit: column.unit }) });
  }
  return labels.length === 0 ? {} : { fieldLabels: labels };
}
