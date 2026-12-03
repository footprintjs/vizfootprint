# Path event origins

A host can enroll a fresh ordered history with `openOrderedHistory(session, identity, {pathEventOrigins:true})`. A successful explicit seek or named switch can then carry its actor and ordered-act ID in an authorized overview. A seek records cursor travel. A destination view needs its own evidence to report that a linked update finished.

## Serving a reader

The host calls `grantPathEventOrigins(history, fields)` with the occurrences and fields this reader may receive, for example `[{actId: row.id, by: true, id: true}]`. Supply that grant as `pathEventOrigins` in the host’s `readPosition` registration, and opt in to the port with `vizAsTools(session, {readPosition, pathEventOrigins:true})`. Keep the grant generation stable for its lifetime and replace it on every change, including revoke/regrant. The original reader and grant must still be current when the in-page answer returns. A transport must also check its current recipient and grant before enqueue.

The full overview and requested paths may include `origin: {actId, by}` on an eligible switch. Both fields need permission for that occurrence. An absent origin leaves its caller unknown. The ordinary port and raw session events retain the released shapes.

To cap an enriched overview, set `overviewMaxBytes` and include `overviewPartSizes: true` in the same live grant. The byte budget includes each authorized origin and omission record. A partial reply carries no complete position. Apply a complete replacement or an exact delta with `applySurfaceDelta(previous, reply, {budgetedOverview:true})`. Rotate the host grant when permissions change and discard the old baseline.

## Writing and recovery

`move.ts` preserves the two native write orders. `pairs.ts` binds the returned frozen event to the actual side row. `state.ts` fences partially written cuts. After a partial move the ordinary session remains usable. Origin-enriched reads and new authoritative checkpoints refuse for the lifetime of that recorder.

Before issuing a new raw path prefix, check the private `pathMoveInProgress(session)` before reading the event count and again at synchronous capture. It stays true through nested ordinary moves on an incomplete recorder and becomes false on outer unwind. Existing immutable raw prefixes keep their journal and grant checks.

Keep the last accepted checkpoint and a trusted pointer containing its digest, stream, generation, data revision, profile version, dashboard revision and lineage. Supply the expected stream identity and digest to `restoreOrderedHistory`, and the expected version, dashboard revision and lineage through its `pathEventOrigins` option. A pointer whose dashboard revision 3.x wrote (`r-<8 hex>`) is refused in words before it is compared; store the pointer again from a checkpoint this version took. Preserve the native-undo setting. A new session must obtain its own reader grant. Version 4 validates private pairs against replayed native events. Promotion of version 2 or version 3 leaves every event in the legacy prefix unattributed.
