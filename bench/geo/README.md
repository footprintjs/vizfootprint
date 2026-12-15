# Counting records and drawing regions

Run from a checkout with dependencies installed, using Node 22.16 or 24.

```sh
npm run build
npm run build:ui
NODE_ENV=production node bench/geo/run.mjs > geo-results.json
```

The script uses the package exports `vizfootprint/data` and `vizfootprint-ui/map`. It runs each case once as a warm-up and three more times, prints raw milliseconds and the median, and checks each result outside the timed interval. The inputs are synthetic. Timings depend on the machine and competing work.

## Counting

[The count cases](counts.mjs) use 10,000, 300,000 and 1,000,000 distinct text IDs. Each population spans 99 equally frequent region codes and a separate 1% without a location. All three engines must match the expected counts exactly.

Each case first asks for automatic routing by row count. It then times each adapter separately, explicitly allowing memory to read the entire fixture even above the default automatic threshold. The timed operation covers a complete aggregate read and validation. It excludes fixture construction and opening the databases. Memory starts with JavaScript records. DuckDB-WASM and in-process SQLite start with tables. SQLite simulates a host running SQL locally, so the measurement excludes a network round trip. Only the region array is included in `chartDataBytes`.

## Drawing

[The drawing cases](svg.mjs) measure React static SVG generation. One series varies the number of regions from 100 to 4,096, each with a five-position closed ring. Another holds 1,000 regions and varies ring complexity up to 257 positions. Each output must include every region and contain finite path coordinates. The reported vertex count includes the closing position.

Source rows and drawn vertices have different costs. A million records aggregated into a few regions can still yield a small chart. A small source with detailed boundaries may generate a large SVG. Use a browser test on the intended device to evaluate layout, painting and gestures before deciding whether to simplify geometry or adopt a separate tile renderer.
