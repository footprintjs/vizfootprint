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

**The machine.** The numbers in `table.md` were taken on a shared darwin arm64
machine (load average between 7 and 15 while it ran), so a row can move by up
to 1.5x between runs; compare arms within one run, not runs with each other.
They were taken at `20a7e31`, where the two content doors were still spelled
`contentName` with a string or a `Uint8Array`: the same code path the
`contentNameOfText` and `contentNameOfBytes` arms run now (the split changed
which function a caller calls, not the hashing). Two later runs, under load
12 to 28, kept the same order between the arms.

**When the old check is deleted** (the last caller's pull request), the
`fnv1a` arms go with it: this bench then measures the name alone.
