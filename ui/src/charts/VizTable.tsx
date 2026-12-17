/**
 * `<VizTable>` — a sortable HTML table over the crossfiltered rows, row click
 * → point selection by the table's id field. Controlled like its siblings.
 *
 * SELECTION SEMANTICS (design call): DIM, never hide. `selection` is the SAME
 * clause-addressable crossfilter fold {@link VizScatter} takes (RP-1 — it
 * replaced the old flat keep-predicate): a row failing the non-self clauses
 * gets `.vzf-dim`, not removed — the two row-level (non-aggregated) charts
 * in this library share the rule. VizBar/VizMap instead RECOMPUTE their data
 * (a count per category/region) under a crossfilter; a table has no
 * aggregate to recompute, it has actual rows, so it follows VizScatter's
 * precedent, not theirs. Hiding would also make sorted row POSITIONS jump as
 * an unrelated view's selection changes — surprising for a component whose
 * whole point is a stable, scannable order. Dimming keeps every row
 * addressable (a dimmed row is still clickable, still sortable) while making
 * "what's currently included" visually honest. The table's OWN point
 * selection (row outline) also derives from the same fold when `selected`
 * is not explicitly given.
 *
 * Row click emits the R3 point shape `{ rawValue: id, encoding: { kind:
 * 'point', field: idField } }` on the id field; clicking the selected row
 * again clears it (`rawValue: undefined`) — exactly {@link VizBar} /
 * {@link VizMap}'s click-again-clears gesture.
 *
 * Column headers cycle a per-column sort: none -> ascending -> descending ->
 * none; clicking a DIFFERENT column starts fresh at ascending. `aria-sort`
 * reflects the live state so assistive tech reads it as a real sortable
 * table, not just styled markup. Numeric cells render with the shared
 * `.vzf-mono` token (monospace + tabular-nums) so digits align in a column.
 *
 * A standalone table keeps its sort locally. A host can pass the recorded
 * sort and listen to header changes. Restoring that sort only draws rows.
 *
 * A RECORDED ORDER OF SEVERAL KEYS (TanStack Table's sorting state, in the
 * library's names: an ordered list of `{ field, dir, absent? }`) is drawn
 * whole — the next key breaks the ties of the one before — or not at all: a
 * key no row carries leaves the rows in source order and says why. `aria-sort`
 * sits on the first key's header only (WAI-ARIA asks for one sorted header at
 * a time), every keyed header draws its arrow, and a line above the table says
 * the whole order in the session's words (`sortOrderWords`). A header click
 * asks for that one column, as a plain TanStack click does.
 *
 * ONE TAB STOP FOR THE WHOLE TABLE (the WAI-ARIA grid's roving `tabindex`,
 * `../primitives/rovingFocus.ts`). The rows are one list: Up and Down move
 * between them, Home and End go to the first and the last, Page Up and Page
 * Down move ten. A sortable header is a second list beside it: Left and Right
 * move between its cells, Down goes to the first row, Up from the first row
 * goes back to it. Exactly one row or header cell is in the tab order, the one
 * that last held focus, so Tab passes the table in one press and comes back
 * to where the person was. Enter and Space still select a row and sort a
 * column. Every row is still drawn; only the tab order changed.
 *
 * THE SHARED HOVER (`hover`, the charts' own port, `./hover`): a row whose id
 * is hovered wears the hover look and says so in its name, and pointing at a
 * row or focusing it says its id on the `hover` verb. A row is one row, so it
 * is hovered wholly, or only in part when the port says so.
 *
 * The consumer supplies which fields to show (`columns`) — the chart never
 * guesses a "sane" column count; that restraint lives at the call site,
 * where the actual data shape is known.
 */
export type { TableRow, VizTableProps } from './VizTable/types.js';
export { VizTable } from './VizTable/chart.js';

export type { SortDirection, TableSortOrder, TableSortState } from './VizTable/useTableSort.js';
