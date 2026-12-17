# Table header sorting

`useTableSort.ts` owns the header cycle. A standalone table draws its local order. A bound table draws the order supplied by the host and uses outstanding requests to interpret subsequent gestures. A frame matching the last request closes the sequence. An intermediate match consumes the prefix through that order. A frame outside the sequence resets the cycle to the supplied order. A saved table without a writer exposes the column name and its sort direction.

The [renderer wiring](../../contract/arrangement/README.md) shows how the host records each request. [The component](chart.tsx) draws the headers and delegates ordering to [sortRows.ts](sortRows.ts).

A header uses the memory provider’s cell order. For example, after switching a numeric column to descending, its blank rows still come last. A table showing a saved order it cannot apply describes the reason alongside the rows and associates it with the table for screen readers.

A saved sort may refer to a hidden column. The table still sorts if any supplied row carries that field, even when individual values are blank. An ID-only projection that omits the saved field from every row keeps its supplied order and explains why.

## A recorded order of several keys

`sort` takes one key or the whole order, first key first (`{ field, dir, absent? }[]`, TanStack Table's sorting state in the library's names). The next key breaks the ties of the one before; equal rows keep source order. `aria-sort` is on the first key's header only (WAI-ARIA: one sorted header at a time), every keyed header draws its arrow, and a line above the table says the whole order in the session's words for an order (`sortOrderWords`: `rows sorted by kind, lowest first, missing last, then by price, …`), each label isolated in its own direction, named in the table's accessible description. One key draws no such line, as before. A key no row carries leaves the rows in source order and says why: a sort is applied whole or not at all. A header click asks for that one column.

## One tab stop

The table is one stop in the tab order, the WAI-ARIA grid's roving `tabindex` ([`useRovingFocus`](../../primitives/rovingFocus.ts)). The rows are one list and a sortable header is a second: Up and Down, Home and End, and Page Up and Page Down move between rows; Up from the first row reaches the header, where Left, Right, Home and End move and Down returns to the first row. Enter and Space select a row and sort a column, as before. The row or header cell that last held focus keeps the stop, by its key, so a re-sort keeps it on the same row and a row that leaves hands it to the row now at its place. If that row held focus as it left, focus moves to the row that takes the stop (the Authoring Practices' rule); focus outside the table is never taken. Every row is still drawn, and exactly one row is the stop whatever the rows are.

Unique row ids stay the caller's duty, as they are for React's keys, the selection and the hover: rows sharing an id are one stop, held by the first of them, and the arrows move past them as one row.

## Rows stay addressable

The host chooses the visible `columns`. A linked selection dims rows that fail the other views' clauses. Keeping those rows in place preserves sorted positions and leaves them available for interaction. When `selected` is omitted, the table's own point clause supplies the outline. A click emits a point on `idField`. Clicking the selected row again clears it with `rawValue: undefined`.

A header cycles from unsorted to ascending, descending and unsorted. A different key starts ascending. Restoring a recorded order draws it without sending a new request. Numeric cells use tabular digits. Hover and keyboard focus report the row ID, and incoming hover updates the row's appearance and accessible name.

Run `node_modules/.bin/vitest run ui/src/charts/VizTable.test.tsx` from the repository root.
