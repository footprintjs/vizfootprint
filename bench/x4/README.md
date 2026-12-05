# Gesture benchmark

Run `bench/x4/x4.test.ts` as a suite. A detector control and two pairs of gestures share one browser. Each pair runs logging disabled first and logging enabled second, using a fresh page for each gesture. The final case compares all four checksums and both arms’ mean long-task counts and blocking times. The CLI in `run.mjs` uses the same runner and summary.

Setup and each browser operation take their wait from the same deadline. If a page stalls, the pending wait ends and later gestures cannot open a page. The runner stops only its disposable loopback Playwright browser server and waits for process and temporary-profile cleanup.
