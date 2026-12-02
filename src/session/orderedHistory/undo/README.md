# Native interval undo

The session can certify one native interval undo and its original journal entry. The ordered reader projects only the original commit ID in `undoOf`, after the preceding interval, edit, intervening point and undo are all admitted on one unfiltered page. Cause annotations alone give no proof.

The trusted checkpoint host opts into `nativeUndo` on the ordered-history opener or restore. An explicitly opted-in v2 restore can prepare a v3 successor from the same history. Existing v2 acts never gain a witness on promotion. The host must exclusively order the native snapshot and conditional authoritative pointer write with every previously admitted writer. It verifies the digest from its trusted pointer at reopen. V3 ownership must remain fenced from old v2 writers after publication.

Open the reader with a fresh `NativeUndoConsumer` and a separate current `discloseNativeUndo` grant. The host binds the actual compatible receiver, reader store and independent inbox. It orders endpoint replacement and revocation with the final send, inbox write and durable acceptance. The host verifies the queued ID and bytes against its exact pending page before enqueue. An undo acceptance retains its bounded body in the same private receipt so recovery can recheck the exact scoped delivery, body and durable inbox through `hasApplied`. Missing or crossed evidence makes the receipt unavailable. Existing ordinary pending bytes, receipts and accepted positions stay on their owning reader. This profile has no cursor migration.

The colocated fixtures use the public API, a local MessageChannel and SQLite to verify these host boundaries. They supply reference local hosts, without making a claim for application transports or stores.
