# Line series selection

Enable `lineRenderer({ selectSeries: true })` for a view, or set the option on a stock line layer. A direct `VizLine` uses `selectSeries`, `encoding={{color: 'team'}}`, and its `onEmit` callback. The chart uses the supplied selection on each render.

Start with `identity.ts`. It checks whether all rows grouped under a displayed series name represent one string, boolean or finite number. Direct points with a numeric or boolean identity carry that original cell in `seriesValue`. A name with conflicting cells still draws, and x gestures still work on it.

`controls.ts` resolves one typed action for the legend entry and plotted marks. A displayed legend entry takes the keyboard focus stop for its series. An unlisted drawable series keeps the focus stop on its plot. Click the legend entry, tap its plotted path or dot, or use Enter or Space on its named control to pick its original value. Picking the same own point again clears it. A blank tap uses the chart’s normal x gesture. A drag starting on a line still brushes x and emits once. The session keeps one active selection per view or layer, so a later selection there replaces the previous one. A saved point identifies the series by field and value; it carries no legend-origin evidence.

`selection.ts` reads the current selection on the bound field. The source series is outlined and the others dim under its point selection. A linked highlight dims series excluded by the effective clause. A mirror can outline its incoming values. Changing the legend never changes series identity.
