# markLayers — a chart's marks as three drawings

One job: let a chart with many marks **answer a hover and a selection without drawing its marks again, and draw its marks over several frames, so the page gets its turn between them**. `VizScatter` and `VizLine` use it; nothing in it knows what a point or a line is.

A chart used to build every mark's element on every render, so a hover over one point of 100,000 rebuilt 100,000 elements. Here the marks are three drawings, each kept until what it is made from changes:

| drawing | made from | made again when |
|---|---|---|
| 1. all the marks | the data, the encoding, the plot's size | one of those changes (the chart's `MarkBuilder` is a new function) |
| 2. the selection | the selection, over ALL marks | the selection changes; only the marks it lays something on are built |
| 3. the hover | the hovered row ids, through an index of row id → marks | the hover changes; only the hovered marks are built |

## One element a mark, not three stacked pictures

The three drawings are three layers of memory, not three layers of nodes. A mark is still ONE element, in data order, carrying its own look: `circle.vzf-dot` with `vzf-dim`, `vzf-hovered`, `data-hovered` and its `<title>`, exactly the markup a chart drew before. Tests, stylesheets and hosts read that markup, so it does not change.

What makes it three drawings is which elements are handed to React again. A mark with nothing laid on it is handed over as the SAME element object it was last time, and React leaves an unchanged element alone: no diff, no DOM write. This is D3's general update pattern (marks are kept by key and only what changed is updated) spelled the way React spells it. So:

- a hover re-renders only the slices that hold a hovered mark, and builds only those marks, on top of the selection's elements as they were;
- a selection change evaluates the selection over all marks (one byte a mark), re-renders only the slices whose bytes changed, and builds only the marks it lays something on;
- a mark of drawing 1 is built once, and again only for another picture.

A line's path is not one element a mark: it joins many. `PathSlices` draws, for each slice, the stretch of path that reaches its marks (`pathPieces`: a later piece starts one point before its slice, so the line has no gap). The paths wear their series' hover, which is the sum of its points' hovers (`../hover` · `joinedHover`); a series nobody hovers keeps its paths as they are.

## Drawing in slices

Up to `WHOLE_DRAW_MARKS` (10,000) marks a chart draws in one pass and its markup is byte for byte what it was: no wrapper, no attribute, no scheduler loaded. Past it the draw is cut two ways, and the two are different things:

- A **slice** is a stretch of marks inside ONE run (a line's series; a scatter is one run), drawn and kept as one: its own memoised `<g class="vzf-mark-slice">` (the visx `<Group>` shape: a plain `g`), so a new slice is one node appended. A slice never crosses from one series into the next, because a mark's element lives in its series' group.
- A **batch** is what ONE commit adds to the picture: one slice of a long series, or the slices of many whole short series. A batch is `BATCH_MARKS` (1,000) marks, and a draw is `MOST_BATCHES` (32) batches at most, so past 32,000 marks the batches grow instead of their number (a million points are 32 batches of 31,250).

The marks are cut at every multiple of the batch size, counted over ALL the chart's marks, and at every run's end. So the number of commits does not grow with the number of series: a line of 2,000 series of 6 points is 2,000 small slices in 12 batches, about 167 whole series a commit. (Cut a series at a time, that draw was 2,000 commits, a frame each; `bench/draw`'s `line-series` chart is there so that is seen.)

The first batch is in the first render. The rest are a `draw` job on the frame scheduler (`../../scheduler`), loaded with a dynamic `import()` on first need (`drawScheduler.ts`), one scheduler a page. The job's step commits batches, each its own commit (`flushSync`), until the next would pass the frame's deadline; it always commits one.

**Why the batches are capped, and what that costs.** A frame that adds marks to an SVG costs the browser time for every mark already in it: it paints the plot again. So a draw in batches costs frames × marks, not marks. On the bench machine (`bench/draw/results/`, each chart mounted as a host mounts it unless said otherwise):

| a million points (scatter / line) | time to the last mark | longest task while drawing |
|---|---:|---:|
| one pass | 4.8 s / 12.6 s | 3.0 s / 10.6 s |
| 32 batches at most | 7.6 s / 17.3 s | 0.35 s / 0.90 s |
| batches of 1,000, as many as it takes (an earlier run, the chart mounted by hand with no voice) | 76 s / 140 s | 0.37 s / 0.52 s |

| a line of 2,000 series | 12,000 points | 100,000 points |
|---|---:|---:|
| one pass | 101 ms | 0.53 s |
| a slice a commit, cut a series at a time (as this folder first did) | 7.6 s | 42.7 s |
| batches over all the marks | 187 ms (first frame 63 ms) | 1.45 s (first frame 109 ms) |

So **a draw in batches finishes later than one pass would** (at 100,000 points too: 0.78 s and 0.98 s against 0.48 s and 0.63 s), and what it buys is the first frame (76 ms and 131 ms at 100,000 points; 0.49 s and 1.3 s at a million) and a page that gets its turn between batches. The price of the cap: from about 80,000 marks one batch takes longer than the scheduler's 8 ms budget to commit, so the page is held for that batch, and the scheduler says so with an `overrun` line in its log; at a million points every batch is a long task (the 0.35 s and 0.90 s above). The reasons are written at the three constants in `slices.ts`.

How the marks are cut is a real choice (a host may want one batch a screen tile), so it is a port, `SliceRule`, with one adapter, `evenSlices({ whole, size, most })`. The scheduler a draw runs on is a port too (`DrawScheduler`, the frame scheduler's own `startJob`). A chart takes both, and a clock, through its `draw` prop (`MarkDrawOptions`).

## What a chart says while it draws, and when it stops

A chart that is not finished never looks finished:

- **While it draws** its accessible name ends `— drawing: 40,000 of 120,000 points`, it is `aria-busy`, and the same words stand at the top of the picture (`DrawingNote`, hidden from a screen reader, which has the name). A screen reader is told once at the start (`drawing 120,000 points`) and once at the end (`all 120,000 points are drawn`) through the library's one live region; every batch would be noise.
- **It is whole only in the commit that holds its last batch.** A line's end labels come with that commit, never before.
- **Counts, words, selection and hover come from ALL the data.** The selection's bytes and the row index cover marks that are not drawn yet, so a slice that arrives later is drawn in the look it already has, and a series' path lights for a hovered row whose point is still to come.
- **A point that is not drawn yet cannot be pointed at.** It has no element, so there is nothing to hover or press there, and the chart says in its name and in the picture that it is still drawing. A hover a host pushes for its row is answered: the mark is lit the moment it is drawn. The chart's voice (`../hover` · `useHoverVoice`) does not hold a mark the draw has not reached: asked for one (`DrawnMarks`), the chart answers "not drawn" and a hover it said for that mark is taken back.
- **A draw that fails, or is cancelled by anyone but its own chart, stops where it is and says so** in the chart's warnings (`the drawing failed at 3,000 of 120,000 points: <why>`): in the warning list above it where there is one, else in its own notes and its name. The marks it has stay. Nothing is retried and nothing falls back to one pass: a second attempt in the same render loop could fail the same way for ever, silently. The sentence stays until a draw of that chart finishes.
- **A superseded draw leaves no stale mark.** Other data, another encoding or another size is a new picture: its first slice is drawn in the render that brings it, the old picture's later slices are never drawn, and the old job is cancelled through its owner's signal. Unmounting cancels the same way. A selection or a hover is not a new picture, so the draw goes on.
- **With no browser** (a server render, and the first render over server markup) there are no frames to spread a draw over, so every mark is drawn. A sliced plan keeps its groups there.
- **A thumbnail** (an inert picture, `ChartFrame`'s `thumbnail`) draws the same and shows its progress line, and announces nothing: it is out of the accessibility tree.
- **A chart refused for room** draws no mark, so it has no draw; one that is refused while it draws cancels its job.
- **Reduced motion changes nothing**, because nothing moves: a slice appears in place, and the stylesheet gives it no transition.
- **A page the browser is not showing gets no animation frames**, so a chart drawing there waits, saying it is drawing, until the page is shown again.

## What a chart must do

- Memoise its `MarkBuilder` on what the marks are made from, and nothing else. A new `data` array, or a new function for a label, is a new picture and starts the draw again. Colours are compared by value, so a `colorOf` made anew on every render that answers the same colours is the same picture.
- Hand the voice a lookup (`useHoverVoice(port, drawn)`): its marks are not all noted on every render any more.
- Call `useDrawEnd()` before it lays out its notes (a stopped draw's sentence takes a line like any warning), and `useMarkDraw(plan, picture, end, …)` before any early return, with `null` for the plan when it draws no marks.

Through the contract, a renderer hands the chart the same data for rows that read the same (`../../contract/rowData.ts`: every host update reads the cells again and compares them with the last reading, and derives the data again only when they differ), so a hover from a host keeps the marks too, and rows a host changed where they stand are drawn as they now are.

A line's series lists its row ids only when it has to say them (`../hover` · `wholeHover`, and the voice's `pointerAsked` / `focusAsked`): listing a million ids while the chart was first drawn took most of that render.

## What it does NOT do

- **No canvas.** Every mark is still an SVG element; past a few hundred thousand the DOM itself is the cost (memory, style, paint), and slicing spreads that cost over frames without removing it.
- **No arrow-key path through the points.** These two charts had none before and have none now; `gallery/markLayers` pins the keyboard path as it is.
- **It does not slice the selection.** A selection change over a million marks still evaluates every mark in one pass and writes every mark it lays something on.
- **It does not make a big draw finish sooner.** A draw in batches ends later than one pass would (the tables above); it shows a first frame early and gives the page back between batches.
- **It does not keep a batch inside the frame budget on a big chart.** Past about 80,000 marks a batch holds the page for longer than 8 ms, and at a million for a third of a second or more; the scheduler logs each as an overrun.
- **It does not window or cull.** Every mark is drawn, on or off screen.

## Files

| file | owns |
|---|---|
| `slices.ts` | `SliceRule` (the port), `evenSlices`, slices and batches, the three counts and their reasons, reading a plan |
| `MarkSlices.tsx` | drawing 1 with 2 and 3 laid on: one memoised group a slice, one element a mark |
| `PathSlices.tsx`, `pathPieces.ts` | the paths that join a run's marks, a piece a slice |
| `rowIndex.ts` | row id → marks, and the hover by slice |
| `useSliceLooks.ts` | drawings 2 and 3 as a chart holds them (`useSliceSelections`, `useSliceHovers`) |
| `useMarkDraw.ts` | the draw: how many slices are in the picture, a batch a commit, the job, its end |
| `drawScheduler.ts` | `DrawScheduler` (the port) and the page's one lazily loaded scheduler |
| `words.ts`, `DrawingNote.tsx` | what a chart says about its own drawing |
| `index.ts` | the one door |
