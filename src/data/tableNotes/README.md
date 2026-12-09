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
| `one-value` | every cell that holds a value holds the same one | cells holding a value / rows |
| `same-cells` | two or more columns hold identical cells in every row (all named) | columns / rows |
| `few-whole-numbers` | a number column holds whole numbers only, and at most `FEW_WHOLE_AT_MOST` (12) different ones; such a column is often a label, and the note does not say so | different values / cells holding a value |
| `nearly-all-different-text` | a text column whose different values are at least `NEARLY_ALL_DIFFERENT` (90%) of at least `DIFFERENT_AT_LEAST` (10) cells, and whose longest value is at least `LONG_TEXT` (40) characters; the share and the longest are stated | different values / cells read |
| `nested-cells` | cells hold a JSON array or object, as text or as the value itself | such cells / cells holding a value |
| `joined-cells` | text cells hold a list joined by a separator in `JOINED_SEPARATORS` (`;`, `\|`), every part non-empty; one note per separator, the separator named | such cells / cells holding a value |
| `two-spellings` | text cells write a number differently from an earlier cell (`"0"`, then `"0.0"`) | cells written differently from the first spelling |
| `column-family` | at least `FAMILY_AT_LEAST` (3) names differ only by a number, or only by one last part of at most `FAMILY_LAST_PART_AT_MOST` (4) characters after `_`, `-`, `.` or a space; often one variable spread over names | names |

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
- **Identical columns.** The walk gives each column a signature: its counts,
  the first and last cell, and order-weighted sums. Identical columns always
  share a signature. Only columns that share one are compared, cell by cell,
  stopping at the first difference (`sameCells.ts`). The signature is a
  summary, not a hash; content hashes live in `src/name`.
- **Families** read names only (`families.ts`). A name joins at most one
  family. Number families are taken first, largest first; then last-part
  families from the names left. `family` writes the shared name with `…`
  where the names differ (`q…_score`, `temp_…`).
- **Deterministic order.** By kind, then by where the note's first column
  stands in the table.
- **A cap per kind.** At most `notesPerKind` (default `NOTES_PER_KIND`, 20;
  `Infinity` for no cap) notes of one kind come back. `omitted` counts the
  rest, with a sentence. A cap that is not a whole number of zero or more is
  refused with a `RangeError`.
- **Every sentence states its count.** Data text in a sentence (a column name,
  a spelling, a separator, a family) is quoted by the one quoting rule
  (`../../name/quote.ts`).

## Cost

100,000 rows by 10 columns: 92 to 108 ms over 7 runs (Node 24, the machine this
was built on). The test states a budget of 3 seconds.

## Files

| file | one job |
|---|---|
| `types.ts` | the note shapes, the kinds and the thresholds |
| `column.ts` | one column's recorder: counts, bounded distinct values, the signature; `cellKey`, the one comparable key per cell |
| `sameCells.ts` | identical columns: candidates by signature, then an exact compare |
| `families.ts` | column families, from names only |
| `sentences.ts` | one sentence per kind |
| `tableNotes.ts` | the door: one fold, the notes in order, the cap |
