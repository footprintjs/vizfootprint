# bench/name — what the strong content name costs, beside the check it replaces

`src/name` names content with SHA-256 computed synchronously in plain
TypeScript, where the library used a 32-bit FNV-1a check. Before any caller
moves to it, this bench says what one name costs on the same input as today's
check, so a sentence about speed quotes a number this folder produced.

    npm run bench:name              # writes results.json + table.md here
    node bench/name/run.mjs /tmp    # …or the report anywhere else

**Two shapes, three sizes.** A text (`contentNameOfText` encodes it to UTF-8
as it hashes; `fnv1a` reads UTF-16 units) and the same content as bytes
(`contentNameOfBytes` and `fnv1aBytes` read them as they are), at 1 KB, 100 KB and
10 MB. The text is ASCII JSON with a two-byte and a three-byte character in
every unit, so the encoder's multi-byte arms run. One number is the wall time of
one call over the whole content: median and max over n, warm-ups discarded.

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

**When the old check is deleted** (the last caller's pull request), the
`fnv1a` arms go with it: this bench then measures the name alone.
