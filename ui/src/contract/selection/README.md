# Selection projection

[view.ts](view.ts) projects the clauses that reach a view through the declared links. [clause.ts](clause.ts) compiles one predicate. [filter.ts](filter.ts) combines clauses for filtering, highlighting or navigation.

Use [self.ts](self.ts) to read the chart's own selection and [walk.ts](walk.ts) for network walks. A row without the addressed field cannot answer a clause, as the missing-column test in `clause.test.ts` shows.

## Compile once for a picture

The adapter projects the session's active clauses at the current history cursor. Keep them individually addressable so a chart can evaluate other views' clauses without including its own. Recompile when the relevant clause changes and reuse the resulting predicate across rows.

Use `clauseFromWire` from `vizfootprint/data` for the conversion. A recorded match nests its values and exclusion flag under `value`. A cell's `field` is a display label and the column identities are in `fields`. The core owns both translations. The row test is the core's own `clauseMatcher`. This folder only adds the rule for missing columns.

| Clause | Meaning |
| --- | --- |
| Point | `undefined` clears the point. `null` selects a missing value. A `Date` cell is compared by its moment. Other values use strict equality. |
| Interval | `null` clears the range. Use the core matcher for bounds and instants. |
| Match | Use typed membership and SQL null semantics. An empty inclusion list selects nothing. An empty exclusion list keeps everything. |
| Cell | Apply both sides together, treating an array side as a range and a scalar as a point. |
| Neighbourhood | Both endpoint IDs must belong to the recorded walked set. An empty set matches no edges. The seed and walk parameters explain how the IDs were obtained. |

## Missing columns

Use `hasCell` to distinguish an absent key from a column carrying null. A clause cannot rule out a row on the basis of a column that the row lacks. Check each cell side separately. A neighbourhood needs both endpoint columns to exclude an edge. This is the row-level equivalent of narrowing a clause at the table boundary.

Run `../selection.test.ts`, `../selection.unjudgeable.test.ts` and `clause.test.ts`.
