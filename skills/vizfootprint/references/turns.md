# Follow a conversation

Keep an acknowledged snapshot in the host, private to one conversation, viewer, dataset and grant. With a fresh question send the previous exchange for intent and obtain a fresh screen update. Never put changing chart data in the fixed instructions.

| What survived in the next prompt | What to send |
| --- | --- |
| No prior state, compaction, revoked scope or a failed turn | Forget the saved reference. Reauthorize before a new full read. |
| Exact snapshot and complete intervening updates | Pass that frozen object to `dashboard.forTurn(previous)`. It may still choose a full packet. |
| A delta with the wrong base | Discard it and ask the host for a full packet. |

For dashboard deltas, replace each changed slot by index, replace the cursor even when cleared, and advance the revision. Slots follow registration order. The payload describes chart structure.

Bar measurements have a separate protocol. When using `createVizScreenContext(port)`, pass the private scope and only an acknowledged `retained` snapshot ID to `read`. For a delta, require its base, truncate to `markIds.length`, replace changed rows, then replace **every** pointing ID. Use `point` on that same context. Forget the chain with `reset()` on loss of scope.

[Executable host logic](../examples/turns.mjs)
