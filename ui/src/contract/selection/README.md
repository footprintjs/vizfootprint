# Selection projection

[view.ts](view.ts) projects the clauses that reach a view through the declared links. [clause.ts](clause.ts) compiles one predicate. [filter.ts](filter.ts) combines clauses for filtering, highlighting or navigation.

Use [self.ts](self.ts) to read the chart's own selection and [walk.ts](walk.ts) for network walks. A row without the addressed field cannot answer a clause, as the missing-column test in `clause.test.ts` shows.
