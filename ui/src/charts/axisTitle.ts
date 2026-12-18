/**
 * THE WORDS A BUILT-IN CHART TITLES A CHANNEL WITH: the column's declared label
 * and unit, "label (unit)", read off what the chart is handed — the column
 * projection when it is mounted directly (`ColumnView`, carried from the facet
 * the library built), or the declared words a contract renderer is handed
 * (`RenderState.fieldLabels`, protocol 2.3). Both are a list of
 * `{ field, label?, unit? }`, so one rule reads either. The title's rule is the
 * library's (`columnTitle`, which keeps an invisible label out); this only
 * finds the column, by `field`, so no column name can be mistaken for another.
 *
 * PER FIELD, in this order: a caller's own words (`xLabel`, `label`) win, the
 * caller chose them; then the field's entry in `fieldLabels`; then its entry in
 * `columns`; then the field's own name. A chart handed both lists loses no
 * declared title: a field `fieldLabels` does not name is still read off
 * `columns`.
 * With nothing declared the title is the field, exactly as before, and
 * `declared` is false so the chart draws its axis title as it always did.
 */
import { columnTitle, titleIsDeclared, type TitledColumn } from 'vizfootprint/def';

export interface AxisTitle {
  /** The words to print. */
  readonly text: string;
  /** True when they carry a declared label or unit — the case in which a long title is cut to its axis. */
  readonly declared: boolean;
}

/** The title for `field`: the caller's words when given, else the declared label and unit off `fieldLabels`, else off `columns`, else the field. */
export function axisTitleOf(field: string, columns: readonly TitledColumn[] | undefined, given?: string, fieldLabels?: readonly TitledColumn[], measuredUnit?: string): AxisTitle {
  if (given !== undefined) return { text: given, declared: false };
  const column = fieldLabels?.find((c) => c.field === field) ?? columns?.find((c) => c.field === field);
  if (column === undefined && measuredUnit === undefined) return { text: field, declared: false };
  const unit = measuredUnit ?? column?.unit;
  const titled = { field, ...(column?.label === undefined ? {} : { label: column.label }), ...(unit === undefined ? {} : { unit }) };
  return { text: columnTitle(titled), declared: titleIsDeclared(titled) };
}

/** What a bar measures, in its host's words: the label, else the field. A bar counts when the host says nothing, or nothing a reader can see (`columnTitle`'s rule). */
export function measureTitle(measure: TitledColumn | undefined): string {
  const said = [measure?.label, measure?.field].find((words) => titleIsDeclared({ field: '', label: words }));
  return columnTitle({ field: said ?? 'count' });
}
