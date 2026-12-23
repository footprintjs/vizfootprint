# Session actions

[context.ts](context.ts) supplies the source, actor, current snapshot reader and refresh policy. A method should call `getState()` when invoked, so it sees a seek or a newer poll. [transport.ts](transport.ts) puts each answer into the result type its endpoint promises. What became of a write is judged in one place, [writeReply.ts](writeReply.ts): the session answered, the request was turned down or never sent, or nobody knows (`status: 'unknown'`). A new door that writes goes through `sendWrite`. The doors that answer `void` say nothing about a lost reply either; the next refresh shows what landed.

The [selection](selections.ts), [layout](layout.ts) and [history](history.ts) groups use the same context. Each group is checked against its part of the public [contract](../session/contract.ts). Adoption tests in `adopt.test.ts` cover partial success, refusal and offline behavior; `lostReply.test.ts` runs every kind of reply against every kind of write.
