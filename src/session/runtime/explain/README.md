# Explain a recorded decision

[Session operations](../README.md) · [Argument and result types](../../types/README.md)

Start with [explain](why.ts) and follow the target to [a chart](chart.ts)
or [a selection](selection.ts). The [slot lookup](slots.ts) can identify
a column on another branch only if there is one unambiguous producer.

For prose, follow the commit that supplied the words. The cursor and
the declaration can each refer to a different point in history.

Run `npm test -- src/session/runtime/explain/prose.why.test.ts` to check authorship and citations.
