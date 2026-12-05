# Gesture benchmark

Run `bench/x4/x4.test.ts` as a suite. A detector control and two pairs of gestures share one browser. Each pair runs logging disabled first and logging enabled second, using a fresh page for each gesture. The final case compares all four checksums and both arms’ mean long-task counts and blocking times. The CLI in `run.mjs` uses the same runner and summary.
