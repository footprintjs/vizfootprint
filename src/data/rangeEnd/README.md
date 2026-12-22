# Interval endpoints

Use markers to decode open and exclusive ends, comparison for ordering and time for instant formats. The copy module detaches data before it enters a record.

[comparison](comparison.ts) · [copy](copy.ts) · [markers](markers.ts) · [time](time.ts)

`momentOf` reads a cell for an axis and drops digits below a millisecond. `dateTimeOf` reads a selected value for a comparison with a `Date` cell: such digits name no `Date`, and a `Date` outside the years 0001 to 9999 still names itself. `asSaved` writes a `Date` as the ISO text a saved record holds.

## New ranges and saved ranges

Use `copyRange` or `copyCellValues` to detach the input once. The new-range checks accept an ordered pair of finite numbers or a pair of supported instants. A single `null` leaves that side unbounded. Equal ends keep one value only when both ends include it.

An exclusive end is a plain object with exactly one own enumerable data property, `exclusive`, and a non-null value. Its prototype must be the ordinary object prototype or null. Reject nonfinite numbers because a JSON round trip would turn one into an unbounded end.

`readStoredRange` also handles earlier records so replay and restore agree with the row matcher and SQL.

| Saved endpoints | Interpretation |
| --- | --- |
| Dates or supported ISO strings | Compare instants in UTC. A date alone begins at midnight. |
| Finite numbers | Compare numerically. Reversed bounds keep no rows. |
| Legacy strings that do not all represent instants | Compare text. |
| `[null, null]` | Keep every row. |
| Earlier mixed types, booleans or nonfinite numeric ends | Keep no rows. |

Malformed pairs and invalid marker objects carry a refusal reason. A provider must never broaden a malformed filter. Run `../rangeEnd.rule.test.ts` and `../rangeEnd.oracle.test.ts`.
