# bench/inside: how long a person waits for the map inside a box

[bench/boxes](../boxes/README.md) times what one map costs to work out, with no drawing in it. This one times the whole way in a real browser, on a real session: a press on a box, its line in the record, the rows read, the places found and the new map on the page, up to the frame after it was drawn.

    npm run bench:inside              # writes results.json + table.md here
    node bench/inside/run.mjs /tmp    # or the report anywhere else

It needs Playwright's Chromium, or `VZF_CHROME` with the path of a Chrome. [table.md](table.md) is the last run, on one shared laptop, headless. With 5,000 nodes in 400 boxes and 10,000 edges, a press on a box took 28.4 ms until the map inside it was on the page. 16.6 ms of that is the wait for the page to draw at all, which the first row of the table times alone.

The places are the ones of `layered`. The page says under the table how many places and lines each map draws. A chart that refuses a map draws nothing, so the bench stops and prints the reason.

Two controls void the page: a clock that misreads a block of 40 ms, and a chart on twice the rows that does not take longer to open.

| file | one job |
|---|---|
| `page-entry.ts` | the measurements, in the page |
| `table.mjs` | results in, page out |
| `run.mjs` | bundle, open the browser, run, write |
| `inside.test.ts` | the page was measured at the size it names, and a dead control voids it |

The shop is the one of [bench/boxes](../boxes/shop.ts).
