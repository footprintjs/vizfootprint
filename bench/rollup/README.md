# bench/rollup: what a rollup costs

    npm run bench:rollup              # writes results.json + table.md here
    node bench/rollup/run.mjs /tmp    # the same report somewhere else

A `rollup` puts a number from another table on each row of this one ([src/calculations/derived/rollup/README.md](../../src/calculations/derived/rollup/README.md)). The bench asks one question: can a hundred thousand rows roll up onto a thousand without a pause a person feels? It times the whole act through a session, from `declareAnalysis` to landed columns, because that is what a person waits for.

The recorded run is [table.md](table.md). Its rows are an invented library, from a fixed seed: loans that each name a book, one in ten naming a book the library no longer has. Six measures are the six reducers over one column.

- **100,000 rows onto 1,000 take about 0.11 s for one count and 0.12 s for six measures** in the recorded run, and 0.3 s onto 50,000.
- The cost follows the rows read, then the columns landed, then the rows written. It never follows the two multiplied: each row over there is looked up once.

Two controls void the page, and the run then exits 3: a clock that misreads a block of 40 ms, and an act that does not cost more over ten times the rows.

| file | one job |
|---|---|
| `bench-entry.ts` | builds the library, times the act, prints one JSON object |
| `run.mjs` | bundles and runs it, writes `results.json` and `table.md` |
