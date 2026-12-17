# Change the arrangement

[Session operations](../README.md) · [Argument and result types](../../types/README.md)

[Navigation](navigate.ts) routes a request to the view or its layout.
[Layout commits](land.ts) store a string property per scope. A change
to a window or sort uses a [window](window.ts) or [sort](sort.ts) handler.

Seeking restores the arrangement on that path. A new arrangement must
leave every row in the same selection.

Run `npm test -- src/session/runtime/layout/layout.test.ts` to check layout changes, undo and replay.
