# markLayers — a chart's marks as three drawings

One job: let a chart with many marks **answer a hover and a selection without drawing its marks again, and draw its marks without holding the page**. `VizScatter` and `VizLine` use it; nothing in it knows what a point or a line is.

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

Up to `WHOLE_DRAW_MARKS` (10,000) marks a chart draws in one pass and its markup is byte for byte what it was: no wrapper, no attribute, no scheduler loaded. Past it the marks are cut into slices of `SLICE_MARKS` (1,000), a run (a line's series) at a time, and each slice is its own memoised `<g class="vzf-mark-slice">` (the visx `<Group>` shape: a plain `g`), so a new slice is one node appended. A draw is cut into `MOST_SLICES` (32) slices at most, so past 32,000 marks the slices grow instead of their number (a million points are 32 slices of 31,250).

The first slice is in the first render. The rest are a `draw` job on the frame scheduler (`../../scheduler`), loaded with a dynamic `import()` on first need (`drawScheduler.ts`), one scheduler a page. The job's step commits slices, each its own commit (`flushSync`), until the next would pass the frame's deadline; it always commits one.

**Why the slices are capped, and what that costs.** A frame that adds marks to an SVG costs the browser time for every mark already in it: it paints the plot again. So a sliced draw costs frames × marks, not marks. On the bench machine (`bench/draw/results/`, 8 December 2026):

| a million points | time to the last mark | longest task while drawing |
|---|---:|---:|
| one pass (scatter / line) | 4.5 s / 7.6 s | 2.7 s / 6.1 s |
| slices of 1,000, as many as it takes | 76 s / 140 s | 0.37 s / 0.52 s |
| 32 slices at most | 6.8 s / 11.9 s | 0.40 s / 0.71 s |

So a sliced draw finishes later than one pass would (at 100,000 points too: 0.68 s and 0.83 s against 0.41 s and 0.52 s), and what it buys is the first frame (48 ms and 112 ms at 100,000 points) and a page that is never held for the whole draw. The price of the cap: from about 80,000 marks one slice is longer than the scheduler's 8 ms budget, so the page is held for that slice, and the scheduler says so with an `overrun` line in its log. The reasons are written at the three constants in `slices.ts`.

How the marks are cut is a real choice (a host may want one slice a screen tile), so it is a port, `SliceRule`, with one adapter, `evenSlices({ whole, size, most })`. The scheduler a draw runs on is a port too (`DrawScheduler`, the frame scheduler's own `startJob`). A chart takes both, and a clock, through its `draw` prop (`MarkDrawOptions`).

## What a chart says while it draws, and when it stops

A chart that is not finished never looks finished:

- **While it draws** its accessible name ends `— drawing: 40,000 of 120,000 points`, it is `aria-busy`, and the same words stand at the top of the picture (`DrawingNote`, hidden from a screen reader, which has the name). A screen reader is told once at the start (`drawing 120,000 points`) and once at the end (`all 120,000 points are drawn`) through the library's one live region; every slice would be noise.
- **It is whole only in the commit that holds its last slice.** A line's end labels come with that commit, never before.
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

Through the contract, a renderer hands the chart the same data for the same rows array (`../../contract/rowData.ts`), so a hover from a host keeps the marks too.

## What it does NOT do

- **No canvas.** Every mark is still an SVG element; past a few hundred thousand the DOM itself is the cost (memory, style, paint), and slicing spreads that cost over frames without removing it.
- **No arrow-key path through the points.** These two charts had none before and have none now; `gallery/markLayers` pins the keyboard path as it is.
- **It does not slice the selection.** A selection change over a million marks still evaluates every mark in one pass and writes every mark it lays something on.
- **It does not make a big draw finish sooner.** A sliced draw ends later than one pass would (the table above); it shows a first frame early and gives the page back between slices.
- **It does not window or cull.** Every mark is drawn, on or off screen.

## Files

| file | owns |
|---|---|
| `slices.ts` | `SliceRule` (the port), `evenSlices`, the three counts and their reasons, reading a plan |
| `MarkSlices.tsx` | drawing 1 with 2 and 3 laid on: one memoised group a slice, one element a mark |
| `PathSlices.tsx`, `pathPieces.ts` | the paths that join a run's marks, a piece a slice |
| `rowIndex.ts` | row id → marks, and the hover by slice |
| `useSliceLooks.ts` | drawings 2 and 3 as a chart holds them (`useSliceSelections`, `useSliceHovers`) |
| `useMarkDraw.ts` | the draw: how many slices are in the picture, the job, its end |
| `drawScheduler.ts` | `DrawScheduler` (the port) and the page's one lazily loaded scheduler |
| `words.ts`, `DrawingNote.tsx` | what a chart says about its own drawing |
| `index.ts` | the one door |
