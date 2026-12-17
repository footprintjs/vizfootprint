# Session actions

[context.ts](context.ts) supplies the source, actor, current snapshot reader and refresh policy. A method should call `getState()` when invoked, so it sees a seek or a newer poll. [transport.ts](transport.ts) converts responses and network errors into the result type each endpoint promises.

The [selection](selections.ts), [layout](layout.ts) and [history](history.ts) groups use the same context. Each group is checked against its part of the public [contract](../session/contract.ts). Adoption tests in `adopt.test.ts` cover partial success, refusal and offline behavior.
