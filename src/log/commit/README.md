# Commit preparation and replay

[record.ts](record.ts) defines the input, stored record and rejection type. [prepare.ts](prepare.ts) asks the selection port for clauses, takes the source stamps and freezes the record. The [session](../log.ts) owns the append and publication queue. A failure during preparation must leave the log untouched.

[parse.ts](parse.ts) reconstructs wire records only after [validation](validate.ts). `prepare.test.ts` and the log suite in `../log.test.ts` check that replay retains the original evidence.
