# `charts/refusal` — a chart that cannot draw says why

A chart that cannot draw its picture truthfully draws a sentence in its place instead (`ChartRefusal.tsx`). The same sentence goes to the warning collection above the chart when there is one (`LayerWarnings`), so a plain view or a frame lists it with its other warnings. Nothing is drawn half-right, and nothing is left blank.

```tsx
if (grouping?.refused !== undefined) return <ChartRefusal sentence={grouping.refused} />;
```

The sentence is the caller's: it says what was given and what to do so the chart draws. The grouped bar and the overlaid histogram refuse this way (`../groups`).

## Room for the plot (`plotRoom.ts`)

Every chart with a plot box (histogram, bar, scatter, line, box plot, heatmap) reserves room around its plot for its axis, its notes and its key or legend, and draws the plot in what its height leaves. Given too little height, that is nothing or less than nothing. A chart that drew anyway put every mark at no height or at a negative one, which a browser rejects (`<rect> attribute height: A negative value is not valid`) and a reader sees as an empty box. So each chart asks one owner, `plotRoomRefusal(chart, height, reserved)`, before it draws. A plot shorter than `MIN_PLOT_HEIGHT` (1 px) is refused in words that name the height that draws:

```
this histogram is 68 px tall, which leaves its plot no room inside its margins — give it a height of at least 69 px.
```

A fractional height is said rounded down and the height named is rounded up, so the sentence never claims more room than there is, and following it always draws. The chart's other warnings still go to the collection beside the refusal, so a plain view whose list takes room settles at once. The edges, with no notes: histogram and bar 69 px, scatter and line 63 px, box plot 65 px, heatmap 81 px; a chart drawing more than one note line itself, or a key or legend, needs that much more. A chart given room draws exactly as before.

| File | One job |
| --- | --- |
| `ChartRefusal.tsx` | the sentence in the chart's place and in the warning collection |
| `plotRoom.ts` | whether a chart's height leaves its plot room, and the words when it does not |
