# Read chart observations

`observationReader` reads named columns, keys and numeric measurements using the data layer's row rules. `aggregateChartRows` combines repeated categories in first-seen order. Both are plain JavaScript exports of `vizfootprint/data`.

With only `x`, count rows. With `y`, take the mean unless the caller requests a sum or a count of finite readings. Numeric strings, absent cells and nonfinite readings do not become zero. The result includes omissions and the original row IDs. Reject categories such as 1 and "1" that would map different values to one label.

Date cells group by the moment they name, whichever objects hold them. An invalid date is a missing position. A cell of ISO text is text, so it is a category of its own beside a `Date` of the same moment. The label is `String(date)`. That text stops at the second, so when two dates would share it, every date is labelled with its full ISO text.

The [React adapters](../../../ui/src/charts/observations/README.md) translate the result into chart props. Lines use their existing position and series grouping so a gap remains a gap. Run `npm test -- src/data/chartRows ui/src/charts/observations`.
