# bench/boxes: what one map of a network with boxes costs

A chart that goes inside a box works out one map each time a person opens one: it joins the two tables, finds the boxes in the level columns, reads the open box from the pick and draws up the lines ([the rules](../../src/network/README.md#boxes-inside-boxes-one-map-at-a-time)). This bench times each step and all of them together. No drawing is in it.

    npm run bench:boxes               # writes results.json + table.md here
    node bench/boxes/run.mjs /tmp     # or the report anywhere else

[table.md](table.md) is the last run, on one shared laptop. With 5,000 nodes in 400 boxes and 10,000 edges, all of it took 7.4 ms at the median. Four times the nodes, the boxes and the edges took 26.81 ms, so the cost does not grow with rows times boxes.

Two controls void the page: a clock that misreads a block of 40 ms, and four times the rows that do not cost more.

| file | one job |
|---|---|
| `shop.ts` | an invented shop of any size, the same each time |
| `boxes-entry.ts` | the measurements; prints one JSON object |
| `table.mjs` | results in, page out |
| `run.mjs` | bundle, run, write |
| `boxes.test.ts` | the shop has the size asked for, and a dead control voids the page |
