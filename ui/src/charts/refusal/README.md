# `charts/refusal` — a chart that cannot draw says why

A chart that cannot draw its picture truthfully draws a sentence in its place instead (`ChartRefusal.tsx`). The same sentence goes to the warning collection above the chart when there is one (`LayerWarnings`), so a plain view or a frame lists it with its other warnings. Nothing is drawn half-right, and nothing is left blank.

```tsx
if (grouping?.refused !== undefined) return <ChartRefusal sentence={grouping.refused} />;
```

The sentence is the caller's: it says what was given and what to do so the chart draws. The grouped bar and the overlaid histogram refuse this way (`../groups`).

## Room for the plot (`plotRoom.ts`)

Every chart with a plot box (histogram, bar, scatter, line, box plot, heatmap) reserves room around its plot for its axes, its notes and its key or legend, and draws the plot in what its size leaves. Given too little, that is nothing or less than nothing: a chart that drew anyway put its marks at no size, at a negative one (`<rect> attribute height: A negative value is not valid`) or mirrored outside the drawing (a histogram 20 px wide drew its bins backwards). Given a little more, the plot has a size and its axis labels are drawn on top of each other. So each chart asks one owner, `plotRoomRefusal(chart, { width, height }, room, view)`, before it draws. The chart hands its `ChartRoom`:

- `layoutAt(size)` — its plot at a size and the entries its notices add to the warning list there (`useMarkWarnings` · `linesAt`): the chart's own layout, so a margin, key, legend or notice that comes, goes or grows with the size (the crowded-marks sentence, a group key that wraps, a slant's room, the heatmap's label gutter) is counted at that size;
- `labelsFit.width` / `labelsFit.height` — whether the labels it draws along that axis keep the gap the axes keep between labels (`labelsFit`, `edgeLabelsFit` in `../edgeTicks.ts`), asked of the chart's own tick rule on a plot that long. Absent when the chart draws no labels it fits there (`axes={false}`; a band's labels, which slant and shorten to their slots and whose crowding the chart already says, `crowdedMarksNote`).

An axis has room when its plot is at least `MIN_PLOT_LENGTH` long (24 px: two lines of tick text and the gap between them) and its labels fit. Otherwise the chart is refused in words naming what is missing, the width, the height or both, and the least whole size that draws:

```
this scatter plot is 320 px wide and 63 px tall, too short to draw its plot readably — give it a height of at least 86 px at this width.
this histogram is 1 px wide and 1 px tall, too small to draw its plot readably — give it a width of at least 104 px and at that width a height of at least 92 px.
```

**Measured on the layout that will draw.** Every size is judged with the chart's own layout at it, inside the view's, and never with the refusal's own lines: they go away once the size is met. The least width is found first (the height held at the host's), then the least height at that width. Only a side that is short is named; a side the host already gave enough room is not. So the size named draws, one pixel less on a named side does not (the other side at its named value), and a side not named already had room (pinned over 18 shapes × 7 sizes in `plotRoomGrid.test.tsx`).

**The size named is the host's.** Inside a view, the chart is not drawn at the view's size: a plain view's warning list takes its room from the chart (`ViewWarnings`), and a frame hands each layer a box of its own around the frame's plot (`VizFrame`). So whatever lays a chart out says so once, through `viewRoom.tsx` · `ViewRoomLayer`: the size the host gave the view, and `chartAt(view, entries)`, the chart's size at any view size when it keeps that many entries in the list, computed by the same layout that draws (the list's rule `listRoom`; the frame's `frameLayout` and `frameLayerBox`). The owner settles the chart's entries and the chart's size together (a narrower chart can say one more notice), and the sentence names the view's size. A chart used directly has no layout: its own size is the host's, and what a list would hold is drawn in its own top margin.

A fractional size is said rounded down. The chart's other warnings still go to the collection beside the refusal, so a plain view whose list takes room settles at once. The floors, with no notes and the other side 320 px: histogram 104 × 92, bar 76 × 92, scatter 94 × 86, line over two dates 194 × 86 (its two date labels), box plot 88 × 88, heatmap over two rows 100 × 108 (a row is at least a line of text and its gap); a chart drawing more than one note line itself, or a key or legend, needs that much more height. A chart given room draws exactly as before.

Named, not fixed: a line's first and last x labels are judged as the run spanning the plot; a declared x axis much wider than the run places them by the data, close together at any size. The heatmap's label gutter narrows below 300 px, so its plot is a little wider at 299 px than at 300; the floor search assumes the room only grows, which holds for every floor these charts reach.

| File | One job |
| --- | --- |
| `ChartRefusal.tsx` | the sentence in the chart's place and in the warning collection |
| `plotRoom.ts` | whether a chart's size leaves its plot room to draw readably along both axes, and the words when it does not |
| `viewRoom.tsx` | the size a host set and the chart's size within it, provided by whatever lays a chart out inside a view |
