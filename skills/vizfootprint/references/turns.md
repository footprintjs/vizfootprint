# Follow a conversation

Keep an acknowledged snapshot in the host, private to one conversation, viewer, dataset and grant. With a fresh question send the previous exchange for intent and obtain a fresh screen update. Never put changing chart data in the fixed instructions.

Use the [assistant example](../examples/chat.mjs) with `{ withMeasurements: true }` for both descriptions and values. Supply a `scope` callback to [mountAssistant](../examples/dashboard.mjs) for one viewer, conversation, dataset and grant. Keep that scope stable when advancing the picture revision after a click, filter, replay or model action. Return null during an update. The previous point and pending answer then expire.

`await assistant.prepareWithMeasurements(retained)` obtains two independent updates. Even a description with no changes can accompany new values. Check `turn.current()` before use and call `turn.acknowledge()` after delivery. An unavailable measurement requires a new read, narrower page or an explicit gap. Keep the complete base and changes for each chain or use a fresh full turn.

| What survived in the next prompt | What to send |
| --- | --- |
| No prior state, compaction, revoked scope or a failed turn | Forget the saved reference. Reauthorize before a new full read. |
| Exact snapshot and complete intervening updates | Pass that frozen object to `dashboard.forTurn(previous)`. It may still choose a full packet. |
| A delta with the wrong base | Discard it and ask the host for a full packet. |

For dashboard deltas, replace each changed slot by index, replace the cursor even when cleared, and advance the revision. Slots follow registration order. The payload describes chart structure. After authenticating the sender and verifying the contents against your data, use `applyDashboardUpdate(prior, packet)` to reconstruct the description. An undefined result requires a full read.

Measurements have their own history. Use `applyMeasurementUpdate(previous, turn.measurements)` from `vizfootprint/ui/screen` to rebuild one authorized picture. Each successful read replaces every pointing ID, including unchanged bars. Discard the base on `undefined` and request a fresh full read. Keep one chain per viewer, conversation, sheet, dataset and grant.

When using `createVizScreenContext(port)`, pass the private scope and only an acknowledged `retained` snapshot ID to `read`. Use `point` on the same context. Forget both chains on loss of scope. See the [server adapter](../examples/server.mjs).

For an explicitly scoped, versioned board, `prepareWithMeasurements(false, { keepDelivered: true })` may keep a confirmed subject as a reference after compaction. This always starts fresh measurements. Enable `linkFocus` to attach current chart and mark IDs. Use `turn.leaders(chart)` for all tied maxima on a complete chart. If it refuses the read, explain that you cannot verify the ranking.

[Executable host logic](../examples/turns.mjs)
