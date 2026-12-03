# Ordered session history

This local host API records landed commits alongside cursor moves, path operations, bookmark changes and recorded refusals. A commit keeps its native ID. A side act gets its own ID and retains the cursor and actor known at the time. A caller without a known role appears as `unknown`. The host must establish a reader's identity before filtering their own acts.

Open a fresh session with `openOrderedHistory(session, identity)`. Save the complete checkpoint and publish its digest in a trusted host transaction. Restore with a fresh session factory, matching stream, generation, data revision and dashboard revision, plus the trusted digest. Viz restores the saved head, detached or attached cursor, paths, bookmarks and gaps. Version 2 checkpoints also save the dashboard bookmark counter, including IDs spent and forgotten by sibling sessions. Version 1 lacks that counter and returns an explicit restore error before replay. Native replay of an older commit log keeps its ordinary semantics. A reader requiring the missing chronology gets an unavailable result.

## Delivering to a reader

1. Open a reader with an exact live-session grant. Its policy revision covers every field the host permits in the projection. A trusted host may attest the same immutable policy across a restart with `proofIdentity`. Otherwise the reader rechecks the outstanding range under the new grant.
2. Call `qualify()` privately until the frozen range is ready or unavailable. Each call inspects at most 256 acts. A denied or missing act anywhere in the pending range prevents delivery. Later appends enter the next window.
3. Call `issue()`, persist the returned ID in the receiving host, then request `page(id)`. The response covers the earliest unacknowledged acts. Each page admits up to 20 displayed acts within 8,192 complete UTF-8 bytes. A lost response can be recovered with the same ID.
4. Atomically store the applied act IDs and a pending acceptance in the receiving host. Then call `accept(id)`. An acceptance receipt retains its original bounded span and grant binding. On reopen, recovering the original outcome requires either equivalent attested authority or a fresh check of every covered act. After acceptance, issue the next delivery or qualify a new window if the page ended the current one.

The trusted host implements serialized, non-reentrant `ReaderStore.transaction` operations, with durable atomic updates for positions and receipts. The store also declares which records it holds (see "Names and versions" below). It owns authority revocation, proof equivalence and the current checkpoint pointer. If the host restores a shorter history, it must fence the old generation before serving readers. Each saved endpoint carries a witness to detect a changed prefix. The default reader supports scalar and scalar-array values. A single oversized or unsupported value leaves the acknowledgment at the prior position.

With the normal dependencies installed, run `npm run build` and `node test/ordered-history.consumer.mjs` to exercise the two-process host fixture.

## Names and versions

A format, schema or key name is a plain name. Where a version is needed, it is a number in a field of its own beside the name. `../formatNames.ts` declares each name once with the version of its current shape, and every writer and reader in this package takes both from it. A later shape changes that number and no name.

| Name | Its version is | Where a host meets it |
|---|---|---|
| `viz.acts` | `holds.version` on the reader store | first piece of every reader key |
| `native-match`, `native-undo`, `native-link`, `value-omission` | `version` beside `format` on the receiver | second piece of that partition's reader key |
| `viz.recent-acts`, `viz.selection-changes` | `version` beside `schema` | the first two fields of every reply |

The store says what its records are:

```ts
const store: ReaderStore = {
  holds: { name: 'viz.acts', version: 1 },
  transaction(key, apply) { return host.serialized(key, apply); },
};
```

Write the name and the number in the host. This package does not export them, because they describe the data in the store and not the release that runs. A reader finds a record only under its exact key, so a store written under another name or version would look empty, and the reader would start again from the first act. Every reader therefore refuses, before it reads anything, a store that does not declare `holds: { name: 'viz.acts', version: 1 }`, and the refusal says what to do. Records written under another name or version are not read. Give such a reader an empty store that carries the declaration, and start whatever received its acts empty as well.

A reader key is the JSON text of ten pieces: `"viz.acts"`, the partition, then stream, generation, lineage, dashboard revision, data revision, reader, policy revision and filter revision (`null` without a filter). The partition is `null` for the ordinary reader and `{"format":"native-match","version":1}` for a receiver of that format.

A receiver states its format and the version of it that the receiving consumer decodes. A format this reader does not write, a missing version or another version is refused at open, in words that list the formats and versions this reader writes.

## Same-page selection reversal

An unfiltered reader may include `nettedOut: true` on an interval brush when
an ordinary clear on the same page ended that exact brush on its native path.
Enable this with `HistoryGrant.discloseSamePageReversal: true` under the host's
current immutable policy revision. The host grants the relationship separately
from its permission to serve each of the two ordinary acts. Undo, saved
replacement, missing route proof and a pair split across pages leave the flag
absent. Absence gives no conclusion.

The reader chooses the ordinary page first, then considers only adjacent
admitted acts. If the flag would make the full response exceed 8,192 UTF-8
bytes, the exact ordinary response is served. Both forms cover the same acts
and cursor span. Native checkpoints written before route evidence was recorded
continue to serve ordinary history.

An annotated delivery retains its exact bytes and issued ID. Recovery and
acknowledgement, including retrieval of a previous acknowledgement, require a
current equivalent grant for both the underlying acts and the relationship.
Under a restricted grant the response is unavailable. The stored page and
accepted position stay intact, and an old ordinary page stays ordinary.

The host owns which reader version can access the delivery store. A reader
predating this grant cannot enforce it on an annotated saved delivery. Fence
such readers before enabling the grant. To roll back a host version, retire
its protected deliveries and restart from the host's reconciled accepted
position under a new policy revision.

## Native match selections

Hosts can enable native match values for a receiver that understands the `native-match` format at version 1. Pass a capability from the trusted host when opening the reader. Establish the receiver's decoder support independently of its current history grant. The same session and agent entry points serve the resulting reader.

```ts
const reader = openHistoryReader(history, host.storeForConnection(connection), currentGrant, undefined, {
  format: 'native-match',
  version: 1,
  receiver: connection,
  currentReceiver: () => host.currentMatchConnection(readerId),
  hasApplied: (id, body) => host.inboxContains(readerId, id, body),
  openPartition: (legacyKey, matchKey, servingStore) =>
    host.admitMatchPartition(connection, legacyKey, matchKey, servingStore),
});
```

The host supplies `admitMatchPartition`. Refuse an unbound serving store or one that cannot order receiver replacement with durable acceptance. Before returning `true`, check the receiving client's decoder, fence legacy transactions for this reader, and atomically transfer its state, outstanding ID and frozen cut, pending body, and acceptance receipts into the supplied match partition. Keep the receiver's persisted inbox/outbox associated with the same delivery IDs. Reopening that partition must be idempotent. On a failed admission return `false` and preserve the old state. On every request, route only the admitted receiver to this partition. A database shared by multiple workers must enforce the legacy fence across all workers, including ones already serving. A retired key must refuse transactions even when a worker attempts to initialize a reader from zero.

Bind `receiver` to the actual authenticated connection. On replacement, invalidate that identity even when the act grant stays the same. The reader checks the current connection again after the page transaction returns. When sending asynchronously, the host must also serialize a final connection check with the actual send. Discard a queued reply if its bound receiver has changed. At acceptance, `hasApplied` must establish that this reader's durable inbox contains this exact ID and complete body. Record the receiving application's effect and receipt atomically. Compare the persisted receiving generation at commit in the same transaction as the position and acceptance receipt, even when the store partition stays the same. If replacement wins before commit, abort the tentative write. If commit wins, recover the original receipt even if the response was lost. The host converts a fenced transaction to an unavailable response at its transport. A lost response can then be recovered with the same ID under an equivalent grant and a current capable connection.

The first supported cutover is one-way. The host keeps the legacy key permanently retired, including after acceptance. If an old transaction commits first, transfer its state and receipts. If retirement wins, refuse the late commit and any queued reply to the retired route. A 2.4.0 rollback stays unavailable. A capable receiver can finish a known application awaiting acknowledgement or recover a committed acceptance whose reply was lost. Keep the original ID and position when application or acceptance is uncertain.

A match keeps its native commit ID, actor and field. Its value carries the ordered scalar list in `values` and the optional boolean `exclude`. Empty include and exclude lists, duplicate members, and a clear with value `null` retain their respective meanings. The complete page must fit in 8,192 UTF-8 bytes. An oversized first unread match returns `entry-too-large`. A fitting prefix can be acknowledged separately. A legacy ID issued before cutover still ends at its original cut. Later acts enter the next delivery.
