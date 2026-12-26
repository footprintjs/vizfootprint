# Ordered session history

This local host API records landed commits alongside cursor moves, path operations, bookmark changes and recorded refusals. A commit keeps its native ID. A side act gets its own ID and retains the cursor and actor known at the time. A caller without a known role appears as `unknown`. The host must establish a reader's identity before filtering their own acts.

Open a fresh session with `openOrderedHistory(session, identity)`. Save the complete checkpoint and publish its digest in a trusted host transaction. Restore with a fresh session factory, matching stream, generation, data revision and dashboard revision, plus the trusted digest. Viz restores the saved head, detached or attached cursor, paths, bookmarks and gaps. A history opens whole or not at all: where the replay of its log files a gap, the restore is refused with that gap's sentence. An act over rows that the app handed in is no gap, although no log carries them: the opened history lists it in `notMade`, and what it landed is not here ([what is not here afterwards](../README.md#what-is-not-here-afterwards-and-no-older-answer-in-its-place)). A commit cannot carry code, so the factory also registers the code that the host registered or an act brought (`registerAnalysis`): the code that ran, as whatever stands under the id is taken for it. Where that code no longer exists, the checkpoint's `log` still opens through `session.replay`, with a gap for each step that ran it and for each later step that read what it landed. (A commit made before 11.8.0 does not say which columns its code landed. There a later step runs without them: its own column can be empty, and no gap says so.) (One kind of log can stay closed: [where another analysis took over a column of an agent's own code](../README.md#a-log-is-trusted-input-the-name-rule-is-not-asked-again).) Version 2 checkpoints also save the dashboard bookmark counter, including IDs spent and forgotten by sibling sessions. Version 1 lacks that counter and returns an explicit restore error before replay. Native replay of an older commit log keeps its ordinary semantics. A checkpoint whose `dashboardRevision` 3.x wrote (`r-<8 hex>`) is refused before anything is read, at `restoreOrderedHistory`, `reopenColumnHistory` and the join door, with a sentence that says 3.x wrote it and that its `log` still replays through `session.replay` (`earlierRevision.ts`); the revision is never compared with this version's `r-sha256:` form. A reader requiring the missing chronology gets an unavailable result.

## Delivering to a reader

1. Open a reader with an exact live-session grant. Its policy revision covers every field the host permits in the projection. A trusted host may attest the same immutable policy across a restart with `proofIdentity`. Otherwise the reader rechecks the outstanding range under the new grant.
2. Call `qualify()` privately until the frozen range is ready or unavailable. Each call inspects at most 256 acts. A denied or missing act anywhere in the pending range prevents delivery. Later appends enter the next window.
3. Call `issue()`, persist the returned ID in the receiving host, then request `page(id)`. The response covers the earliest unacknowledged acts. Each page admits up to 20 displayed acts within 8,192 complete UTF-8 bytes. A lost response can be recovered with the same ID.
4. Atomically store the applied act IDs and a pending acceptance in the receiving host. Then call `accept(id)`. An acceptance receipt retains its original bounded span and grant binding. On reopen, recovering the original outcome requires either equivalent attested authority or a fresh check of every covered act. After acceptance, issue the next delivery or qualify a new window if the page ended the current one.

The trusted host implements serialized, non-reentrant `ReaderStore.transaction` operations, with durable atomic updates for positions and receipts. The store also declares which records it holds (see "Names and versions" below). It owns authority revocation, proof equivalence and the current checkpoint pointer. If the host restores a shorter history, it must fence the old generation before serving readers. Each saved endpoint carries a witness to detect a changed prefix.

### What each door carries

The projection is chosen by door, in one place (`reader.ts · openReader`), and each lives in its own file under `./delivery/`.

| Door | What an act carries | A value it cannot carry |
|---|---|---|
| `history.at()` (trusted host) | every field the record holds: the value as recorded, a cell's or a walk's pair of columns as `fields`, the record's `correlationId` | — |
| the ordinary reader (no receiver) — `delivery/ordinary.ts` | scalars, scalar lists, a cell's two sides (each a point or an interval) with `fields`, a walk's question and answer (`seed`, `derivation`, `hops`, `to` on a path, `ids`) with `fields`, `correlationId`, and a person's yes or no (`approvedBy`; `declinedBy`, `reason` and `what` on a declined act) | left out and named in `omitted`, and reading goes on |
| a `native-match`, `native-undo` or `native-link` receiver at version 1 — `delivery/versionOne.ts` | exactly what version 1 gave as released: scalars and scalar lists, a match body (`values`, `exclude`) to a match receiver, a proved link to a link receiver; no `fields`, no `correlationId`, no `omitted`, no `approvedBy`, no `declinedBy`, no `reason`, no `what` | refused as version 1 refused it (`unsupported-value`, `entry-too-large`), and the receiver keeps its place |
| a `value-omission` receiver at version 1 — `valueOmission/projection.ts` | `id`, `at`, `kind`, `viewId`, `field`, `value`, `by`, `computedBy` on a commit; fixed fields per side act | a marker act, `valueOmitted: true` with `valueOmissionReason` (`unsupported`, `too-large`, `withheld`) and `valueBytes` when granted |

A receiver's format stays at version 1 (`../formatNames.ts · RECEIVER_FORMATS`) because it is handed nothing version 1 could not give it. The new shapes belong to the ordinary reader and `history.at()` only; a later receiver shape is a later version, in its own file.

The ordinary reader never stops at a value. A value too large for a page, or of a kind it does not decode (an analysis act, a prose record, an edited link, a match, a number that is not finite, an array with holes), is left out of its act and named in `omitted`, field by reason: `{"omitted":{"value":"too-large"}}`. The act keeps its id, kind and who, so a reader knows something is there and why it cannot see it, and the next act follows. An act that does not fit a page even alone loses its largest parts, each named, until it fits. Only an act whose identity (`id`, `at`, `kind`, `by`, `computedBy`) cannot be carried or alone overflows a page is still refused (`entry-too-large` or `unsupported-value`). The grant has already allowed the whole act, so naming a part as omitted discloses less than the part. `OMISSION_REASONS` lists the reasons. A reader that folds acts into state checks `omitted` first: such an act has no `value`.

A host gets the values of a match the ordinary reader named as omitted from `history.at(position)`, which carries the match body as recorded, or by opening a `native-match` receiver, which delivers it as `{ values, exclude? }`.

A receiver upgraded from an ordinary reader (`openPartition` moves the ordinary reader's state into the receiver's partition) may find a page waiting that this release's ordinary reader made, holding what version 1 lacks. The receiver is never handed it: when the receiver's inbox does not hold that page, it is made again for the receiver's format from the record, under the same ID and from the same position; when the inbox already holds it, the receiver's `page` answers unavailable and `accept` finishes it. A page the ordinary reader already accepted is behind the receiver's position: those acts' values reach it only through `history.at()`.

So a delivery ID's bytes can now change, once, at an upgrade: before this release they never did. When a receiver is upgraded over a waiting ordinary page that its inbox does not hold, the page is made again for the receiver's format under the same ID, so the bytes for that ID differ from the bytes the ordinary route would have carried. The ID stays the same on purpose: a host that breaks the rule below then stops where it can be seen, where a new ID would have the receiver apply the same acts twice without a word. The rule: nothing may still be in flight on the ordinary route when `openPartition` returns true. An inbox that already holds the ordinary bytes finishes them through `accept`; in that one case the receiver has applied a page in the ordinary shape, which it received before it was upgraded.

A host that broke the rule sees this: ordinary bytes for that ID arrive after the upgrade, an inbox that keeps the first body per ID drops the made-again bytes as a duplicate, `accept` stays `unavailable`, and the reader waits at that ID, because it accepts only when the inbox holds the bytes `page(id)` serves. The way out is the host's: make the inbox hold the bytes `page(id)` now serves for that ID, in place of the ordinary ones, and `accept` finishes it. Those bytes hold acts the receiver has already applied in the ordinary shape, so only a receiver that applies acts by act ID can take them again. For any other receiver there is no way out short of a fresh enrollment: a new partition on an empty inbox, read from the start of the history. `nativeMatchUpgrade.test.mjs` pins this case.

## Saying an act

`actSentence(act)` says any act `history.at()` projects or a reader delivers in one plain line, `who: what` ("user: price 100 – 150 and category = Formal", "agent: moved to step s3", "user: category (its value is not shown: too large to deliver)"). Its "what" for a commit is `commitWords`, the words the commit log's chip prints, so every reader of one record prints the same words, with outside text escaped and cut in the sentence. Any JSON gets a sentence: `null`, a number, an array or an act whose `kind` is not text is said as an act that cannot be said, with the reason. A host may pass options: `actSentence(act, { labels: { bar: 'Price by region' } })` names the chart an act was made on (`user: category = Formal on "Price by region"`), and `listed` sets how many values a list names before "and N more" (five unless set). See `./sentence/README.md`.

### Steps of one request, said together

Some requests land more than one step: an agent's batch lands one commit per call, and a log written before "clear all" became one act holds one clear per live selection. Each step stays its own commit, stored as before, and carries the record's existing label, `correlationId` (an agent's host hands one in its call context, often one per turn; a "clear all" of an older log carries one per gesture of two or more steps). "Clear all" now lands ONE commit (`selections:clear`) whose `clears` names each selection: one journal row, delivered with what it cleared by the ordinary reader and said in one sentence, "user: cleared 3 selections: category, price, category". The version-1 receivers have no shape for it and refuse it as `unsupported-value`. `history.at()` and the ordinary reader give a commit's `correlationId`; the version-1 receivers and the value-omission reader do not. `groupedSentences(acts)` says consecutive acts with the same `correlationId` and the same actor as one sentence ("user: cleared 3 selections", "agent: 2 acts together: category = Work; price = 1 – 2") and every other act by `actSentence`. A reader still delivers the steps one by one: a position, a page and an acceptance are each about one journal row, and merging rows would move every reader's saved place. Steps split across two pages are said together when the caller hands the two pages together.

A recorded "one step" for a whole request is built for "clear all" without a new row kind: the commit is an ordinary `clear` act of the reserved view `selections:clear`, and `clears` is one more key the projection copies (`journal.ts` · `projectAct`). An old checkpoint holds no such key and restores unchanged; a reader of an older version that meets one says a clear of a view it does not know.

### A move names its caller

`session.seek(commitId, actor, { agentCall })` names the call that moved the cursor (`toolCallId`, optional `runId`), checked as a dispatch checks it; a malformed one is refused before the cursor moves. The move's row stays exactly `{ kind: 'seek', to, … }`. The identity is kept BESIDE the rows (`./moveCalls.ts`), as path-event origins are: a checkpoint writes one optional part, `moveCalls: { [rowId]: { toolCallId, runId? } }`, present only when at least one move has an identity, so a history whose moves name no caller checkpoints to the same bytes as before. A restore checks every value with the strict `parseAgentCall` and refuses a key that names no seek row. `history.at()` and the readers never give it. The previous release restores such a checkpoint, reads every act and never projects the identity; it does not know the part, so its next checkpoint drops it (`./seekAgentCall.test.mjs`, the rolled-back worker). Which commit back and forward reach is `stepBackTarget` / `stepForwardTarget` (`../stepTargets.ts`); the agent door offers no move of its own (it offers no `seek`), so it offers no back or forward either.

### A person's yes and no

A commit that holds an approval is projected with `approvedBy`, the actor the host stated, right after `computedBy`. `history.at()` and the ordinary reader carry it. The host's label for the approver stays on the commit and is not projected. A commit nobody approved is projected as before.

A person's no on an act is one `refused` act with the code `declined`: `{ kind: 'refused', op, code: 'declined', target?, declinedBy, reason?, what? }`. `by` is who asked for the act, `declinedBy` is who declined it, and `reason` is the decliner's words, cut at 300 characters. `what` is there only for a declined call that was not one act (a `clear_all`, an `open`): the tool and its steps, in the words the gap row's sentence says them in (`clear_all, 2 steps`; `../approvedAct.ts · declinedCall` owns them). Such an act's `op` is only the verb of its first step, so the sentence says `what` in its place. The call the act was asked in is kept BESIDE the row, as a move's is: a checkpoint writes one optional part, `declinedCalls: { [rowId]: { toolCallId, runId? } }`, present only when a declined act names a call, so a history with none checkpoints to the same bytes as before (`./moveCalls.ts · callsBeside` owns both parts).

The version-1 receivers and the value-omission reader are handed none of `approvedBy`, `declinedBy`, `reason` and `what` (`delivery/versionOne.ts`), so their formats stay at version 1. An older release reading a checkpoint ignores the `declinedCalls` part.

With the normal dependencies installed, run `npm run build` and `node test/ordered-history.consumer.mjs` to exercise the two-process host fixture.

## Names and versions

A format, schema or key name is a plain name. Where a version is needed, it is a number in a field of its own beside the name. `../formatNames.ts` declares each name of ordered history once with the version of its current shape, and every writer and reader of these names takes both from it. A later shape changes that number and no name.

| Name | Its version is | Where a host meets it |
|---|---|---|
| `viz.acts` | `readerRecords.version` in the checkpoint body | first piece of every reader key |
| `native-match`, `native-undo`, `native-link`, `value-omission` | `version` beside `format` on the receiver | second piece of that partition's reader key |
| `viz.recent-acts`, `viz.selection-changes` | `version` beside `schema` | the first two fields of every reply |

A reader key is the JSON text of ten pieces: `"viz.acts"`, the partition, then stream, generation, lineage, dashboard revision, data revision, reader, policy revision and filter revision (`null` without a filter). The partition is `null` for the ordinary reader and `{"format":"native-match","version":1}` for a receiver of that format.

A receiver states its format and the version of it that the receiving consumer decodes. Each door refuses at open, in words, a receiver it does not serve. For a format the door does not write, the sentence lists the formats and versions that door writes. For a format it writes, opened with no version or with another version, the sentence names that format and the version to open it with.

A reader store is one method:

```ts
const store: ReaderStore = {
    transaction(key, apply) { return host.serialized(key, apply); },
};
```

A door that is given no store, or one without a `transaction` method, is refused in words.

### Reader records stored under an earlier key spelling

A reader finds its record only under its exact key. A key holds the history's lineage, and only a checkpoint carries a lineage from one process to the next, so a stored record is found again only after a restore. The checkpoint is therefore where this package learns which spelling the host's store was written under: its body names the reader records stored for its history, as `"readerRecords":{"name":"viz.acts","version":1}`. A body without the field was written by a release that spelled reader keys in another way. A reader opened on it without a check would look under the new spelling, find nothing and deliver every act again.

A history restored from such a checkpoint waits. Every door that takes it and a reader store refuses in words before the store is read, and a checkpoint taken while it waits is still an earlier one. The wait is kept with the two things a door reads to find a reader's record, the history's `session` and its `lineage`. A copy, a proxy or a host's own view of the history forwards both, so it waits as the history does. A wrapper that also wraps or copies the `session` itself, as a deep reactive proxy does, hands a door another `session` and is not such a view. For the same reason a door refuses in words anything given as its history whose `session` and `lineage` are not those of one history this package opened or restored: it could not tell which reader records were stored for it. The host says once, where it restores, what became of the stored records:

```ts
// The host respelled its stored keys as the table "Stored reader keys" in CHANGELOG.md says,
// or its store keeps one record per connection and ignores the key.
const history = await restoreOrderedHistory(create, identity, pointer.body, pointer.sha256,
    { earlierReaderRecords: 'moved' });
const reader = openHistoryReader(history, store, current);   // continues from its stored position
host.installPointer(await history.checkpoint());             // names its reader records: restore it with no option
```

`'dropped'` says that the stored reader records were deleted and every receiver was emptied. Each reader then starts from the first act. This package cannot check either statement, because it finds a record only by its key. A host that says `'moved'` and did not respell its keys gets readers that find nothing and deliver every act again from the first one. The statement is refused in words on a new history, on a checkpoint that already names its reader records, and with any other value, so it does not stay in a host's code. It is the field of an object: a bare `'moved'` in place of the options is refused in words, never read as no statement. `reopenColumnHistory` takes the same statement as its last argument. A dashboard join takes only `'moved'` (see `../columnHistory/publicJoin/README.md`).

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

A match keeps its native commit ID, actor and field. Its value carries the ordered scalar list in `values` and the optional boolean `exclude`. Empty include and exclude lists, duplicate members, and a clear with value `null` retain their respective meanings. The complete page must fit in 8,192 UTF-8 bytes. An oversized first unread match returns `entry-too-large`. A fitting prefix can be acknowledged separately. An ordinary reader names a match value as omitted (`unsupported-value`) and reads on; a page of its that waits is made again for the receiver at the upgrade (see "What each door carries"), and one it already accepted reaches the receiver only through `history.at()`. A legacy ID issued before cutover still ends at its original cut. Later acts enter the next delivery.
