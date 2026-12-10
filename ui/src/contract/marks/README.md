# marks — one door per chart kind: rows and the reaching selection in, prepared marks out

The renderers beside this folder receive PREPARED rows: a bar takes one row per
category carrying its count, a histogram one row per bin. Something has to fold
a table's rows under the selections that reach a view into those marks, and
before this folder only the studio's wizard did it, privately, for three kinds.
Every other host wrote the same fold again, and each could get it differently
wrong (a missing value drawn as a category called "null", a bin edge counted on
the wrong side, a row dropped with nothing said).

So each built-in kind has one door here. A host mounts a declared view without
writing a fold, and the studio's wizard calls the same doors.

```ts
import { barMarks, histogramMarks, selectionForView, undrawnWords } from 'vizfootprint-ui';

const selection = selectionForView(state.selections, 'prices', 'intersect', state.links, state.clearedSelections);
const { marks, drawn, undrawn } = histogramMarks({ rows, encodings: { x: 'price' }, selection, idField: 'id' });
// marks: [{ x0: 0, x1: 10, count: 3, rowIds: ['r1', 'r4', 'r9'] }, …]
// undrawn: { filtered: 12, noValue: 2, notANumber: 1, outside: 0 }
undrawnWords(undrawn, { without: ['filtered'], takes: 'number' }); // → "3 rows draw nothing: 2 have no value to draw, 1 holds a value that cannot be placed as a number"
<VizHistogram data={marks} field="price" hover={hoverPort(hovered, setHover)} />;
```

| door | marks | what a mark stands for |
|---|---|---|
| `barMarks` | `BarDatum` (`VizBar`'s data); `barRows` turns them into the bar renderer's rows | the kept rows holding one category |
| `histogramMarks` | `HistogramBinDatum` (`VizHistogram`'s data); `histogramRows` types them as the histogram renderer's rows | the kept rows whose value falls in the bin |
| `pointMarks` | `ScatterDatum` (`VizScatter`'s data) | one kept row with a number on x and on y |
| `lineMarks` | `LinePoint` (`VizLine`'s data) | one kept row, or with `combine: 'sum'` every kept row in one bucket of x (and series) |
| `tableMarks` | `TableMark` (`{ row, rowIds }`) | one kept row |

## The rules

1. **Every row is accounted for.** Each row handed in is inside exactly one
   mark or counted under exactly one reason it draws nothing, so
   `drawn + filtered + noValue + notANumber + outside` is the number of rows.
   The reasons, in the order they are asked: a filter that reaches the view
   keeps the row out (`filtered`); the row has no value on a channel the mark is
   drawn from (`noValue`: `null`, `undefined`, or no such cell); its value
   cannot be placed where a number (or, on a date axis, a date) is needed
   (`notANumber`: no coercion, so `'5'` is neither 5 nor a date); it lies outside the axis the
   caller fixed (`outside`). The counts are part of the answer, never dropped,
   and `undrawnWords` says them. Its `notANumber` clause names only the kinds
   the axis takes, so the caller passes them (`takes`): `'number'` for
   `pointMarks`, `'number or date'` for a line's run, and for a histogram the
   kind of its domain. Without `takes` the clause names no kind.
2. **Each mark lists its rows** (`rowIds`, one entry per row, by `idField`,
   default `'id'`), so the shared hover and the locate port work from the
   marks with no second pass. A cell is an id by the one rule (`rowIdText`
   from `vizfootprint/data`, the hover's own reader, `../../charts/hover`): a
   text as written, a number no further than 2^53 - 1 from zero as its
   shortest decimal, a bigint as its decimal; a row with any other id cell (a
   number past 2^53 - 1 among them) is still listed, as a row with no id, so its mark is never
   "all hovered".
3. **The selection is the reaching one.** The rows kept are the rows
   `keepPredicate` keeps: the filters that reach the view through the link
   graph, never the view's own clause (crossfilter). A highlight does not drop
   a row here; it is a chart's look over the rows it draws.
4. **The bin a value is counted in is the record library's.** It is
   `vizfootprint/data` · `binLocator`, the edge rule stated once: d3-array's
   `bin` convention, a bin holds `[x0, x1)` and the last bin `[x0, x1]`, so the
   top value lands in a bin. `equalWidthBins` and `recountBins` count through
   the same owner, and the door lists a bin's rows by it, so a bin's listed
   rows equal its count. The edges are read off ALL the rows, kept or not,
   unless the caller fixes them (`edges`): a filter repaints the bins and
   leaves the axis. The domain is numbers when the column holds a finite
   number anywhere, else dates when it holds a date (a valid `Date`, or an ISO
   date that exists), else numbers.
   **A pressed or brushed bin selects by that rule too.** The chart lands a
   bin as `[x0, { exclusive: x1 }]`, leaving out the top edge the next bin
   counts, and the last bin as `[x0, x1]` (`binRange` in the data library).
   Rows `0, 5, 10` in two bins: the first bar counts 1 row, hovering it lights
   1 row, pressing it selects 1 (`limits.test.tsx`, with a generated check
   that each bar's rows are the rows its press keeps). A heatmap cell's press
   lands the same range on its binned side (`VizHeatmap.press.test.tsx`).
   **A date is text that names a moment**, by the library's one reader of a
   date cell (`momentOf`, the rule a range compares its ends by): the locate
   port's own rule (`../../charts/locate/dateValue.ts`). `'5'`, `'2026-02-30'`,
   `'Jan 5 2020'` and `'hello 5'` are not dates, and are counted
   `notANumber` ("cannot be placed as a date"). A `Date` cell is a date too,
   placed at its ISO instant (`toISOString`); an invalid one, or one outside the
   years 0001 to 9999, is not placed. The line door reads it by `walk.ts` ·
   `dateTextOf` and the histogram by the library's `binCells`, each over the
   one reader, `momentOf`. A date-time with no offset is UTC, so a
   histogram's edges, counts and the rows its press selects are the same in
   every zone.
5. **A bar counts; its order is the rows'.** One bar per category a kept row
   holds, in the order the rows first hold it, named by the band's own rule
   (`slotName`, `String(cell)`) with the cell beside it, so a click selects the
   column's value. A bar over several distinct cells (`7` and `'7'`, one slot
   `"7"`) keeps them all (`cells`), so its press is refused out loud by the slot
   law (`../../primitives/slotValues.ts`) rather than landing one value. Pass
   `categories` to fix the bars (all drawn, empty ones
   included, in that order; an unlisted category is `outside`). A bar's cells
   are the ones its rows hold: a fixed category's own value stands in only
   when no row is behind the bar, so `categories: [7]` over a row holding `'7'`
   lands `'7'`, the value that row holds.
6. **A line keeps its quantity.** On a run, a number stays a number (`at`) and an
   date is its text (`date`, the rule in 4); on a band (`x: 'band'`) a point sits in its
   cell's slot. Summed, numbers are in numeric order (10 after 9), dates in the
   order of their text, bands in the order the rows bring them.
7. **Cells are read by the cell law** (`vizfootprint/data` · `cellReader`): a
   column named `constructor`, `__proto__` or `toString` is a column like any
   other, and a row without it has no value there.
8. **Pure and headless.** No file here reaches React or a component
   (`headless.test.ts` follows every value import to be sure), so a worker or a
   test can fold a view. The React mount is a thin caller.

## Following the known libraries

The binning is the record library's, every step (`vizfootprint/data` ·
`binCells`): the domain the cells decide, the edges, and why a row is in no
bin; the histogram door adds only which rows a selection keeps and each row's
id. The bin rule is d3-array's `bin` (`x0` inclusive, `x1` exclusive, the last bin
inclusive of its upper edge), which this repository's `bins.ts` already stated.
d3-array's `bin` also returns each bin as the array of the input elements that
fall in it, with `x0` and `x1` on that array, so a bin's members and its count
are one thing. A mark here keeps that: it lists its members, as row ids
because a hover names rows by id, and its count is their number. A pressed
bin selects by the same rule (4). Vega-Lite selects a binned field
right-exclusive on every bin, so its last bin leaves the maximum out; the
selection here keeps it, as d3-array's `bin` counts it.

## Not in this folder yet

The box plot, the heatmap, the map and the network take host-prepared rows too
(`boxSummary` per category, two-dimensional bins, a value per region, nodes and
edges); they have no door here yet. A bar's summed or averaged y, a grouped bar
or histogram, a highlighted part (`highlightCount`), and a scatter or line
point outside a declared axis (the charts draw those at their true place with a
note, so the doors do not drop them) are not folded here either. `barRows`
writes the count under `count` and the ids under `rowIds`, the renderer's
default fields, so a bar whose slot column is itself named `count` or `rowIds`
needs the renderer's `countField` or `rowIdsField` set to another name. A bar
renderer row carries one cell, so `barRows` writes a mixed bar's first cell
only: through the renderer, a press on a bar over `7` and `'7'` still lands `7`
(mounted directly, `VizBar` takes `cells` and refuses).
