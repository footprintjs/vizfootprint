# claims — every read says whether the record holds a phrase's number

A ref may carry a claim: the number its words state about the position it cites (`../../prose/README.md`, "Claims"). This folder is the reader: at every read it derives a `check` on each ref of every slot at the cursor whose record carries a claim. Nothing here is stored, nothing moves the cursor, and nothing lands a commit.

**Why.** "Three big orders came from the South" was accepted and read as current while the record held 2. A ref said where the evidence was, not what was claimed, so nothing could compare the two. Now the words can state the number, and the library reads the record at the cited position and says whether it holds.

```ts
await s.dispatch({ verb: 'describe', viewId: 'note:n1', slot: 'caption', cause,
  record: { text: 'There are 8 formal dresses.', author: { kind: 'human' },
            refs: [{ span: [10, 11], commit: 's4', claim: { measure: 'rows', value: 8 } }] } });
(await s.overview()).notes[0].prose[0].refs[0].check   // { status: 'holds', recorded: 8, at: 's4' }
```

An agent reads the same `check` in `viz.whats_here` (in `views[].prose`, `dashboard.prose` and `notes[].prose`) and writes a claim through `viz.dispatch` / `describe`.

## What a check says

| `status` | when |
|---|---|
| `holds` | the count was read from the record at `at` and equals the claim's `value`; `recorded` is that count |
| `differs` | read, and not equal; `recorded` is what the record holds |
| `cites` | a ref with no claim, in a record that carries one, whose target is held |
| `not-held` | the cited commit, bookmark or saved selection is not held any more — and a bookmark held now under the cited id that was minted after the words were written is not the one they cite (below) |
| `off-branch` | the cited position is not on the lineage of the words |
| `not-checked` | the count was not read; `reason` is one word from `NOT_CHECKED_REASONS` |

`at` is the commit the ref's position stands at: the commit itself, or the commit a bookmark marks. A saved selection has no position, so its check has no `at`. A record with no claim gets no check at all and is served byte for byte as before.

**A bookmark ref cites the bookmark that existed when the words were written.** The store records when it minted each bookmark, on the log's own scale (`BookmarkStore.mintedAt`: the dashboard's commit count at that moment). A bookmark held now under the cited id that was minted at or after the `describe` commit that landed the words — a replay into a fresh store mints `b1` again — is another bookmark sharing the id, so the ref is `not-held` and is never read at the new bookmark's position (`checkClaims.ts` · `citedBookmark`). Words the definition declares were written before any bookmark the store mints. A bookmark a host puts back with `restoreBookmarks` carries no mint mark: its own record vouches for its id.

**The lineage of the words** is root→the `describe` commit that landed them. Words the definition declares were landed by no commit and stand at every position, so theirs is root→the cursor.

## Why a count is not read: the reasons

| `reason` | when |
|---|---|
| `limit` | the read already judged `CLAIMS_PER_READ` claims; this one is past them |
| `data-replaced` | the commit names the data version it was true of, and the table's version now is another (a refresh replaced the rows) |
| `version-unknown` | the table's rows can be replaced (its source has a version), and the commit names no version for it — a commit stamps the default table's version, not another table's |
| `computed` | the table was cut by an aggregate or is filled by an act, or a clause in force there names a column an act computed: those are resolved at the cursor's branch, and a read does not rebuild them at an old position |
| `unreadable` | the engine did not answer the count (asked again at the next read) |
| `claim-not-read` | the stored ref or its claim is not one the door admits, so it is not read as a number (below) |
| `table-missing` | the claim names a table the dashboard does not hold, or names none on a dashboard with several |

**A stored claim is never trusted.** A replay does not run the prose door, and release 3.1.0 stored a ref's `claim` as given, so a log can hold anything there. Before anything is read, `checkClaims.ts` · `#checkRef` judges each stored ref and claim with the door's own shape rule (`../../prose/claim.ts` · `claimFaults`, the one function both sides call): a claim that is not a record, has an unknown `measure`, a `value` that is not a whole number, or a `table` that is not a string is served `not-checked` with `claim-not-read` (so is a stored claim on a saved selection, which has no position), and one that names a table the dashboard does not hold is `table-missing`. Neither counts against the limit. Pinned by replaying five logs 3.1.0 wrote (`storedClaims.replay.test.ts`).

**One law for the clauses of a table.** The clauses a count at a commit applies are the clauses in force there that reach the table, narrowed by the same function the live count calls (`session.ts` · `judgeableOn`, through `port.ts` · `ClaimPort.judgeable`): a clause naming a column the table does not have is dropped, so a claim on a second table is read while a view filter on another table's column is on. `computed` is judged before that narrowing, on every clause in force there. Pinned by a two-table property: at any cursor, the count the reader gets equals `selectedRows(table).length` (`tableClauses.test.ts`).

`holds` and `differs` are served only when the count was read from the data as it stood at that position (`position.ts` · `standAt`). The rule: the commit's data version equals the table's now — or neither has one, since a table nothing versions never moves its rows (the library's own reading, `dataVersionOf`); or the source is `growing` and the commit recorded its extent, since a growing reading only appends and the extent still names the same rows. **Found by a probe** (`compare` at an old commit, before and after a refresh): replacing a source changes the count read at an old commit (2 became 4), and the commit keeps the version it was true of — so that case is `data-replaced`, never `holds` or `differs`.

## The limit

One read judges at most `CLAIMS_PER_READ` = **16** claims whose position is held on the words' lineage, whose shape the door admits and whose table the dashboard holds. Every claim past them is served `not-checked` with `reason: 'limit'`, never left out. They are taken in a fixed order — the subject's name, then slot order, then ref order — so the same position serves the same checks however the session reached it, and a claim whose count is cached still counts against the limit.

Measured through the real path on the memory engine (a fresh dashboard per run, an interval clause, a `describe` with 32 claims on 32 commits minus the same `describe` without them, median of 7): one check not yet cached takes 0.047 ms over 1,000 rows and 2.6 ms over 100,000. So 16 add at most about 42 ms to a read over 100,000 rows. Counts are cached by measure, table, commit, extent and the table's data version now (`cache.ts`, at most 256 kept), so a later read of the same position costs no count.

## One strategy per measure

`port.ts` · `MeasureReader` is the one interface; `rows.ts` is the reader of `rows` (one engine count of the clauses in force, bounded by the commit's extent). The session hands the reader a `ClaimPort` (`port.ts`): the few facts of the record a check needs and the one count — never the session itself.

What a second measure needs, exactly:

- its word in `CLAIM_MEASURES` (`../../prose/claim.ts`): `ProseClaim.measure`, the door and its refusal sentence read that list;
- a reader in its own file here and its entry in `readers.ts` (the compiler asks for the entry);
- its word in the `viz.dispatch` schema text (`../../agent/toolMenu/dispatchSchema.ts`), which moves the tool menu's pinned digest;
- for a measure that is not a count of rows, a new read on `ClaimPort` (`count` is the only one), provided by `session.ts` · `claimPort`: an edit of the session after all; and, for a value that need not be a whole number, a change of the door's value rule (`claimFaults`) and of the digit rule.

## Limits

- The library does not scan prose for numbers: a phrase with no ref has no check, and a ref with no claim only says what it cites.
- A claim does not change `basis` or `stale`: those still ask whether the words match the screen.

What is NOT checked, plainly:

- **Proposals.** A proposal carries its claims as written, with no check; it is checked once it is accepted and becomes the words.
- **A layer's words** (`viewId~layerId`). The overview does not serve a layer's prose (`../README.md`, "Not in this version"), so no read shows their checks; only the `describe` reply for a layer carries them. They are still checked on every read and count against the limit, so a layer with many claims can use up the 16 and leave a note's claim `not-checked` with `limit` while nothing the overview serves shows what used it.
- **A claim past the limit**: `not-checked`, `limit` — named, never left out.
- **Only `rows` exists.** A sum or an analysis value at a commit has no reader.
- **The object the door was handed** is the object the commit stores, as given: the door judges the claim it reads, and keys beside `measure`, `value` and `table` are stored and echoed; a getter can answer the door one value and the stored record another. A read judges what was stored.
- **Rows the record cannot see change.** A host that changes a provider's rows behind the library, on a table nothing versions, is outside what the record can see — and so is a REPLAY into a dashboard whose inline rows differ from those the log was written over: an inline table carries no version, so the claim is read over the rows there now and can be `differs` though it held when it was written.

## Files

`checkClaims.ts` the checker (statuses, the limit, the cache) · `subjects.ts` which slots to check and their lineage · `position.ts` can this position be read again · `port.ts` the port and the measure interface · `readers.ts` one reader per measure · `rows.ts` the `rows` reader · `cache.ts` bounded counts
