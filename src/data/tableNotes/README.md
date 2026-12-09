# tableNotes — which columns will mislead a picture, as counted facts

`tableNotes(input, options?)` reads a table once and returns NOTES. A note is a
measured fact with its counts and one plain sentence that states them. It is
never a verdict: the library says what it counted, and the host decides what to
do. Nothing is reshaped, renamed or dropped.

```ts
tableNotes('id,unit,score\n1,kg,3\n2,kg,4\n3,kg,3\n').notes.map((note) => note.sentence);
// [ '"unit" holds the same value in all 3 of its cells that hold a value, of 3 rows',
//   '"id" holds whole numbers only, 3 different ones across its 3 cells that hold a value',
//   '"score" holds whole numbers only, 2 different ones across its 3 cells that hold a value' ]
```

It sits beside `describeTable` and reads its input the same way (`readInput`:
CSV text with its header once each, or rows named by the first row's keys). A
cell holds a value by `describeTable`'s one rule (`holdsValue`: null, undefined,
`NaN` and an invalid Date hold none). The type is the `TypeTally` rule.

## The kinds

A small closed list (`TABLE_NOTE_KINDS`), in the order notes come back:

| kind | the fact | `count` / `of` |
|---|---|---|
| `no-values` | no cell of the column holds a value | 0 / rows |
| `one-value` | every cell that holds a value holds the same one, and at least two cells hold it (one cell proves nothing about whether a column varies) | cells holding a value / rows |
| `same-cells` | two or more columns hold identical cells in every row (all named), each compared in full | columns / rows |
| `same-cells-not-looked-for` | the comparison budget ran out: these columns were not compared, so no claim is made about them either way | columns not looked for / columns |
| `few-whole-numbers` | a number column holds whole numbers only, and at most `FEW_WHOLE_AT_MOST` (12) different ones; such a column is often a label, and the note does not say so | different values / cells holding a value |
| `nearly-all-different-text` | a text column whose different values are at least `NEARLY_ALL_DIFFERENT` (90%) of at least `DIFFERENT_AT_LEAST` (10) cells, and whose longest value is at least `LONG_TEXT` (40) characters; the share and the longest are stated | different values / cells read |
| `nested-cells` | cells hold a JSON array or object, as text or as the value itself | such cells / cells holding a value |
| `joined-cells` | text cells hold several values joined by a separator in `JOINED_SEPARATORS` (`;`, `\|`), every part non-empty; claimed only on evidence: at least `JOINED_AT_LEAST` (2) cells are joined that way, AND a trimmed piece recurs across the column (in two cells or more that differ as wholes: the same cell written twice, `"yes; I agree"` and `"yes; I agree"`, is one value repeated, not a list) or every piece is a single token with no inner space. Prose with a semicolon in it is not a list. One note per separator, the separator named | such cells / cells holding a value |
| `two-spellings` | text cells write exactly the same decimal value differently from an earlier cell (`"0"`, then `"0.0"`; `"1e3"`, then `"1000"`); when the two quotes would show the same characters (a quote shows the first 40, so two long spellings that differ further on show alike, whatever their lengths) the sentence says how far they agree and quotes each cut to 12 characters either side of the first place they differ, a cut part marked with an ellipsis outside the quotes (`…"1234567890.5"` against `…"1234567890.50"`) | cells written differently from the first spelling |
| `column-family` | at least `FAMILY_AT_LEAST` (3) names differ only by a number, or only by one last part of at most `FAMILY_LAST_PART_AT_MOST` (4) characters after `_`, `-`, `.` or a space; often one variable spread over names | names |

`two-spellings` compares decimal VALUES as text, never as floating point
(`decimal.ts` · `decimalValue`): the sign, leading zeros, trailing zeros after
the point and the exponent are normalised with string and `BigInt` arithmetic,
so two 20-digit ids that differ in one digit, or `1e400` and `2e400`, are two
values and get no note. A text that is not a plain decimal literal (`0x10`,
`Infinity`, a leading space) is not judged.

`two-spellings` needs the text. A CSV number column is typed per column
(`parseCSVTyped`), so `"0"` and `"0.0"` both read as `0` and the note cannot
arise there; rows that keep the text can give it.

A comma is not a list separator: prose is full of commas.

## The rules

- **One pass, bounded memory.** Each column has one recorder (`column.ts`) in
  one `foldOnce`, beside `columnTypes`. A column keeps its distinct values until
  it has more than `NOTES_DISTINCT_CAP` (10,000), then lets them go. Past the
  cap, the text share is the one measured over the cells read until the cap,
  and the sentence says so ("its first 10002 cells that hold a value hold 10001
  different ones"). The first spelling of each number is kept up to the same
  cap. Everything else is a counter.
- **Identical columns, bounded.** The walk gives each column a signature: its
  counts, the first and last cell, a sum and an order-weighted sum. Identical
  columns always share a signature. Only columns that share one are compared,
  and only against that group's first column, cell by cell, stopping at the
  first difference (`sameCells.ts`). Every cell compared spends one of the
  `compareBudget` option (default `COMPARE_BUDGET`, 2,000,000 cells;
  `Infinity` for no limit). When it runs out, a `same-cells-not-looked-for`
  note says so with counts ("identical columns were not looked for in 79 of
  200 columns: the table is too large to compare them all"), and no column is
  called identical unless it was compared in full. The signature is a summary,
  not a hash; content hashes live in `src/name`.
- **Families** read names only (`families.ts`). A name joins at most one
  family. Number families are taken first, largest first; then last-part
  families from the names left. `family` writes the shared name with `…`
  where the names differ (`q…_score`, `temp_…`).
- **Deterministic order.** By kind, then by where the note's first column
  stands in the table.
- **A cap per kind.** At most `notesPerKind` (default `NOTES_PER_KIND`, 20;
  `Infinity` for no cap) notes of one kind come back. `omitted` counts the
  rest, with a sentence. A cap or a budget that is not a whole number of zero
  or more (or `Infinity`) is refused with a `RangeError`.
- **Every sentence states its count.** Data text in a sentence (a column name,
  a spelling, a separator, a family) is quoted by the one quoting rule
  (`../../name/quote.ts`).

## Cost

Measured on Node 24, on the machine this was built on:

| table | time |
|---|---|
| 100,000 rows × 10 columns, ordinary | about 55 to 80 ms |
| 100,000 × 200, every column different | about 1.0 to 1.2 s (the walk) |
| 100,000 × 200, half the columns identical | about 1.5 to 1.7 s; 79 of 200 columns not looked for at the default budget |
| 100,000 × 200, the worst case built: one signature, columns differing only near the end | about 1.35 to 1.55 s; with a budget of 0, about 1.35 s, so comparing adds at most about 0.2 s |

The test states a budget of 3 seconds for the ordinary table.

## Files

| file | one job |
|---|---|
| `types.ts` | the note shapes, the kinds and the thresholds |
| `column.ts` | one column's recorder: counts, bounded distinct values, joined pieces, the signature; `cellKey`, the one comparable key per cell, and `sameCell` |
| `decimal.ts` | the exact value of a decimal literal, as text |
| `sameCells.ts` | identical columns: candidates by signature, then an exact compare against the group's first column, within the budget |
| `families.ts` | column families, from names only |
| `sentences.ts` | one sentence per kind |
| `tableNotes.ts` | the door: one fold, the notes in order, the cap |
