# Read chart observations

`observationReader` reads named columns, keys and numeric measurements using the data layer's row rules. `aggregateChartRows` combines repeated categories in first-seen order. Both are plain JavaScript exports of `vizfootprint/data`.

With only `x`, count rows. With `y`, take the mean unless the caller requests a sum or a count of finite readings. Numeric strings, absent cells and nonfinite readings do not become zero. The result includes the original row IDs.

A row that is behind no bar is counted, never dropped quietly. `omitted` is every such row. `leftOut` says why:

| `leftOut` | what it counts |
|---|---|
| `noValue` | rows with a missing category or a missing measurement |
| `notANumber` | rows whose measurement is there but is not a finite number, such as the text `'7'` |
| `ambiguous` | rows under a label that stands for more than one value. `1` and `"1"` would both be drawn as "1", so neither is drawn and nobody merges them. Two lists that print alike are two values too. Give the column one type to draw them |
| `overflow` | sums, not rows, too large for a number. Their rows are in `omitted`. Choose a smaller unit to draw them |

[labels.ts](labels.ts) owns the label rule: `cellLabels` gives each value its label, or none where two values would share it. A bar asks it for its categories and a line for its series and its slots. Two cells are one value as a JavaScript `Map` compares its keys: a number, a text or a boolean by type and value, any other object only by itself. A date is the exception and is compared by its moment.

Date cells group by the moment they name, whichever objects hold them. An invalid date is a missing position. A cell of ISO text is text, so it is a category of its own beside a `Date` of the same moment. The label is `String(date)`. That text stops at the second, so when two values would share a label, every date is labelled with its full ISO text. A line with a given category order names a date by its ISO text, so there it shares a slot with a text of the same moment.

Every value has a name to see. One that prints as nothing, such as an empty list, is written in full: `[]`. An object JavaScript cannot print, such as one without a prototype, is named like any other object.

The [React adapters](../../../ui/src/charts/observations/README.md) translate the result into chart props. Lines use their existing position and series grouping so a gap remains a gap. Run `npm test -- src/data/chartRows ui/src/charts/observations`.
