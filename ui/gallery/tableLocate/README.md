# A table row's place is a cell in view, in a real browser

`locate.smoke.test.ts` mounts a `VizTable` far wider and taller than its frame (`page.fixture.tsx`: 12 columns, 30 rows, a 360 × 220 frame) in headless Chromium, and asks the locate port where a row is. jsdom lays out nothing, so only a browser shows what a person would see there:

- scrolled to the far right, a row below the frame: asking answers `scrolled-out` and moves nothing (locate is a pure read); after the port's `reveal`, the frame has scrolled down to it and not sideways, and the point at the middle of the answer is a cell of that row (`elementFromPoint`), inside the frame and below its sticky header cells;
- scrolled back to the left: the answer is the row's first cell;
- a press at the middle of the answer selects that row, and only that row;
- scrolled down, where the `thead`'s own box has scrolled out of the frame but its sticky `th` cells have not: a row wholly under those cells is `scrolled-out`, a row partly under them is answered by its part below them, the point there is that row's cell (never a `th`), and a press there selects the row and sorts nothing.

A failure names the row asked, the answer and the element found at its middle. It runs only where Chromium can start (`VZF_CHROME` names another browser).
