# Rollup: a number from another table, on each row

The mirror of [`bringOver`](../../../analysis/README.md#bring-a-related-tables-columns-over). There each row fetches one value from the row it points at. Here one row sums up the many rows that point at it. An example, every refusal and the counters are in the guide, [`../../../analysis/README.md`](../../../analysis/README.md#roll-another-tables-rows-up-onto-each-row).

| file | one job |
|---|---|
| [ties.ts](ties.ts) | which row of mine a row over there is tied to, and the keys that cannot be joined honestly |
| [relation.ts](../../../derive/rollup/relation.ts) | which declared relation is followed, and the sentence when none is settled |
| [analysis.ts](analysis.ts) | the act: its two judges, its chart, its columns and counters |
| [generated.test.ts](generated.test.ts) | the whole act against a loop over every pair of rows |

Everything else is borrowed, so it cannot drift:

- **The measures** are an aggregate's: [`../measures.ts`](../measures.ts) judges both, and [`../groups.ts`](../groups.ts) folds both. A generated test checks that a rollup says what an `aggregate` by the pointing column says.
- **When two keys are the same key** is [`../../../network/ties.ts`](../../../network/ties.ts): same type and same value, and a date is its moment.
- **The sentences about a missing relation or column** are `bringOver`'s.

## Laws

1. **One relation is followed, and it is a declared one.** The record has no `joins`. `by` picks among the relations that point here, and with several it must. The record on the commit always carries it (`settledRecord`, [`../../../def/builtin/record.ts`](../../../def/builtin/record.ts)), so a relation declared later changes no saved session. It stands last in the record, whoever wrote it, because two records are one declaration when their text is the same. While several point here and the definition names none, its rollup cannot run, and a replayed one counts as declared by the act that brought it.
2. **A column is called what its measure is called.** The record alone says every name it lands, so the session can hold them ([who holds a name](../../../session/names/README.md)) and no other declaration can rename them.
3. **Every row answers.** A row nothing points at holds `0` for a count and nothing for a sum, a mean, a smallest or a largest. A silence is not a zero.
4. **No row over there goes missing in silence.** `tied` counts the rows that named a row here and the rows that did not.
5. **A key held as two types is refused, never read as "no match".** `1` here and `"1"` there would put a 0 beside the very rows that name it.
6. **A measure reads no column outside its reducers.** The group is this row, and the other table's columns change inside it.
7. **Filter first.** `where` decides which rows count, and the counters are over those.
8. **What needs no row is judged without one.** A table without rows may show no columns. The ops, their arguments and the reducers are judged all the same, and a column name wherever the definition declares it ([validation](../../../derive/validation/README.md#a-table-without-rows)).

The absence law of the table read is kept as an aggregate keeps it: a row the table does not vouch for is in no group. The cost is one look-up per row over there, never the two tables multiplied ([bench/rollup](https://github.com/footprintjs/vizfootprint/blob/v11.10.0/bench/rollup/README.md)).
