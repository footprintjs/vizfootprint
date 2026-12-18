# Authorized chart reads

Run `node bench/conversation/reads.mjs` after building the core. The two runs
measure admission and ten synchronous reads of the same 100,000-row panel.
Each resolver must still be called eleven times, with access withdrawn on
the last call. The plain case validates mutable data at every read. The
prepared case reuses a detached copy. Times exclude network and drawing.
