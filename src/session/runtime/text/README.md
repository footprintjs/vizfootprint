# Attach words to evidence

[Session operations](../README.md) · [Argument and result types](../../types/README.md)

[Describe](describe.ts) handles chart text and notes. [Validation](validate.ts)
checks the request before [publication](land.ts).
[Proposals](proposals.ts) keep suggested text separate from an accepted edit.

The [fold](fold.ts) recovers the words at the current position.
[Claim checks](claims.ts) connect them with recorded evidence. A description
must never turn into a row filter when a log reopens.

Run `npm test -- src/session/runtime/text/describePredicate.test.ts` to check replaying descriptions without applying a predicate.
