# layout — the cockpit

`<VizCockpit>` is the shell: the time-travel strip pinned on top, the charts band filling the rest, report chips and a status readout on the bottom, an aside that pushes the charts rather than covering them.

## The laws

- **The cockpit fills the window and never scrolls.** The band's rows are `1fr`; a dashboard that does not fit is a layout bug to find, not a scrollbar to hide it behind. The top strip is a fixed number of rows, so the charts never jump.
- **A chart is never given less width than it draws in.** A host that knows a chart's least width (its refusal names it) declares `CockpitChart.minWidth`. The desktop flow band then searches every split of its charts, in order, into contiguous rows (`flowRows.ts`, measured by `useFlowRoom.ts`), and takes: the fewest charts short of their width (none whenever some split fits); then the fewest rows; then the largest smallest slack (a declared chart's share less its least width); then, on an exact tie, the split whose last row starts latest. Each row is shared by weight, and the rows share the band's height. It is one row whenever one row already fits, and a band of more than 32 charts is not searched. Named, not fixed: only the width is asked, so at a narrow or short window (702 × 640, 900 × 500 in the gallery) the rows can leave a chart too short, and that chart then says so itself. The grid and focus presets do not wrap.
- **A focus thumbnail is a picture of the live chart.** Each rail chart is drawn at a size it draws in, scaled down to its slot with a CSS transform (`ChartFrame` · `thumbnail`): the slot's shape, grown until it holds the chart's `minWidth` and `THUMBNAIL_DRAW_HEIGHT` (160 px). The picture is inert: no brush or tap reaches the scaled drawing, which would read the wrong data coordinates, and no tab stop is inside it. The rail's overlay button is the control: a click swaps the hero. The chart rides the same wrapper either way, so it never remounts.
- **The menu (☰)** holds the host's acts in the host's words (`menu`): one popover, Escape or a click outside closes it, disabled items carry a hint that says why.
- **Every editable chart wears its own ✎** (`CockpitChart.onEdit`), shown on hover and focus, always on touch — never a floating button over the cockpit. Present mode hides it.
- **Present mode as a slideshow** (`slideshow`): the dashboard itself is the slide. The host seeks the session to each named bookmark and hands the cockpit the bookmark's title and the dashboard's words at that moment; the cockpit takes the screen (fullscreen when the browser allows; the show still runs in the window when it refuses), hides every strip but a slim slide bar, and walks prev/next on the arrow keys and space, leaving on Escape. Nothing is recorded in a slideshow: the host keeps the cockpit read-only.
- **Arrangement is a commit.** Flow, grid and focus, drag-to-reorder and the focused chart land through `onLayoutChange` as layout notes on the log, so a bookmark reproduces the arrangement a person saw.

## Not here, on purpose

The cockpit renders no chart and knows no data: charts are render props sized by their cell; reports are the host's panels; the menu's items are the host's.
