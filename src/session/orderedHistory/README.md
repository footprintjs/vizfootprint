# Ordered session history

This local host API records landed commits alongside cursor moves, path operations, bookmark changes and recorded refusals. A commit keeps its native ID. A side act gets its own ID and retains the cursor and actor known at the time. A caller without a known role appears as `unknown`. The host must establish a reader's identity before filtering their own acts.

Open a fresh session with `openOrderedHistory(session, identity)`. Save the complete checkpoint and publish its digest in a trusted host transaction. Restore with a fresh session factory, matching stream, generation, data revision and dashboard revision, plus the trusted digest. Viz restores the saved head, detached or attached cursor, paths, bookmarks and gaps. Version 2 checkpoints also save the dashboard bookmark counter, including IDs spent and forgotten by sibling sessions. Version 1 lacks that counter and returns an explicit restore error before replay. Native replay of an older commit log keeps its ordinary semantics. A reader requiring the missing chronology gets an unavailable result.

## Delivering to a reader

1. Open a reader with an exact live-session grant. Its policy revision covers every field the host permits in the projection. A trusted host may attest the same immutable policy across a restart with `proofIdentity`. Otherwise the reader rechecks the outstanding range under the new grant.
2. Call `qualify()` privately until the frozen range is ready or unavailable. Each call inspects at most 256 acts. A denied or missing act anywhere in the pending range prevents delivery. Later appends enter the next window.
3. Call `issue()`, persist the returned ID in the receiving host, then request `page(id)`. The response covers the earliest unacknowledged acts. Each page admits up to 20 displayed acts within 8,192 complete UTF-8 bytes. A lost response can be recovered with the same ID.
4. Atomically store the applied act IDs and a pending acceptance in the receiving host. Then call `accept(id)`. An acceptance receipt retains its original bounded span and grant binding. On reopen, recovering the original outcome requires either equivalent attested authority or a fresh check of every covered act. After acceptance, issue the next delivery or qualify a new window if the page ended the current one.

The trusted host implements serialized, non-reentrant `ReaderStore.transaction` operations, with durable atomic updates for positions and receipts. It owns authority revocation, proof equivalence and the current checkpoint pointer. If the host restores a shorter history, it must fence the old generation before serving readers. Each saved endpoint carries a witness to detect a changed prefix. This first slice supports scalar and scalar-array values. A single oversized or unsupported value leaves the acknowledgment at the prior position.

With the normal dependencies installed, run `npm run build` and `node test/ordered-history.consumer.mjs` to exercise the two-process host fixture.
