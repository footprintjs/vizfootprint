# bench/session-record: what a record of a path costs

`sessionRecord` ([`src/record`](../../src/record/README.md)) makes a record of one path that foottrace can read. It is made anew at every call. This bench measures one call, by the number of steps on the path.

    npm run bench:session-record                       # writes results.json + table.md here
    node bench/session-record/run.mjs /tmp/out         # …or the report anywhere else
    SESSION_RECORD_STEPS=1000 npm run bench:session-record    # other lengths (default 1000,2000,4000,8000)
    SESSION_RECORD_REPS=20 npm run bench:session-record       # more repetitions (default 7, and 3 for the slowest arms)

**The shape.** One turn of eight steps is taken from a real session: a pick, a new column, a pick on that column, a correlation, an axis, a title that cites the correlation, a clear and a table of means. The turn is repeated until the path is long enough. With the **same names** every turn makes the same column and the same answers again. With **new names** every turn makes a column and an answer under names of its own, so the record holds more and more keys.

**The arms.** A record from the records of the log, a record from the text that `serializeLog` wrote, the reading of the log alone, foottrace's own writer handed the same entries, and foottrace's walk back from the last answer. The writer's arm must write the same record byte for byte, or the run stops. The clock is `bench/step0-wasm`'s one harness (`measure.ts` · `createHarness`, the 40 ms control read first); the spread is the max under 20 samples.

CI does not run benches.
