# Name benchmark

The benchmark measures the cost of naming UTF-8 text and bytes with the library’s synchronous SHA-256 implementation.

    npm run bench:name              # writes results.json + table.md here
    node bench/name/run.mjs /tmp    # …or the report anywhere else

It times the same input as text and as bytes at 1 KB, 100 KB and 10 MB. Each input includes multibyte characters. The report gives the median and maximum after warm-up.

**The control comes first.** Before a size is timed, both doors must equal
the SHA-256 `node:crypto` computes over the kind, U+0000 and the same bytes; a
fast wrong answer is not a measurement.

**The machine.** `table.md` is one run at `661a301` (the three doors, bytes
known from any realm), on a shared darwin arm64 machine whose load average was
about 20 while it ran; a row can move by up to 1.5x between runs, so compare
arms within one run, not runs with each other. What the runs show, and no more:

- **1 KB: about the same.** A few microseconds either way (text 5.5 against
  3.8 µs, bytes 3.9 against 4.0 in this run).
- **Bytes: faster from 100 KB up**, about 2.5x at 100 KB and 3x at 10 MB.
- **Text: faster at 100 KB** (0.57 against 0.73 ms), **about the same at
  10 MB**: 64.3 against 71.0 ms here, and across runs it goes both ways (a
  reviewer's three runs, 69.6–72.4 ms against 67.4–70.0; one run of mine on
  this code under load 7, 90.5 against 77.9).

One run of this code under load 22 to 29 was discarded: every arm was about
twice as slow, and its order was the same.

The checked-in comparison includes the retired 3.x check. New runs measure the content name alone.
