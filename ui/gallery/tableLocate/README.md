# A table row's place is a cell in view, in a real browser

`locate.smoke.test.ts` mounts a `VizTable` far wider and taller than its frame (`page.fixture.tsx`: 12 columns, 30 rows, a 360 × 220 frame) in headless Chromium, and asks the locate port where a row is. jsdom lays out nothing, so only a browser shows what a person would see there:

- scrolled to the far right, a row below the frame: the frame scrolls down to it and not sideways; the point at the middle of the answer is a cell of that row (`elementFromPoint`), inside the frame and below its sticky header;
- scrolled back to the left: the answer is the row's first cell;
- a press at the middle of the answer selects that row, and only that row.

A failure names the row asked, the answer and the element found at its middle. It runs only where Chromium can start (`VZF_CHROME` names another browser).
