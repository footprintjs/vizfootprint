# claims — every read says whether the record holds a phrase's number

A ref that cites a commit may carry a claim: the number its words state about that commit (`../../prose/README.md`, "Claims"). This folder is the reader: at every read it derives a `check` on each ref of every slot at the cursor whose record carries a claim, or holds a ref naming something the session no longer holds. Nothing here is stored, nothing moves the cursor, and nothing lands a commit.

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
| `cites` | a ref with no claim, in a record that carries one or holds a ref not held, whose target is held |
| `not-held` | the cited commit is not held any more; on a ref with no claim, the cited bookmark or saved selection |
| `off-branch` | in a record that carries a claim: the cited position is neither on the lineage of the words nor a descendant of its tip |
| `not-checked` | the count was not read; `reason` is one word from `NOT_CHECKED_REASONS` |

`at` is the commit the ref's position stands at: the commit itself, or, on a bookmark ref with no claim, the commit the bookmark marks. A saved selection has no position, so its check has no `at`; nor has a claim the door would not admit, which is judged before any position (below). A record with no claim whose every target is held gets no check at all and is served byte for byte as before. **A broken link is said.** A record with no claim is asked ONE question: does the session still hold what each ref names (`checkClaims.ts` · `held`)? When one is not held (a bookmark or a saved selection let go, a commit the log does not hold), every ref of it is served with its check, `cites` or `not-held`, so a reader is shown which link is broken. Such a record is never judged `off-branch`: words with no claim say nothing about a path. Each answer is a lookup by id (the log's own index, the bookmark and saved lists): no fold, no lineage walk, nothing counted and none of the limit used, so a read whose records carry no claim costs what it did before.

**On the words' path.** A commit is on the words' path when it is on their lineage OR descends from its tip: words the definition declares stand at the cursor, so seen from an earlier position they may cite a commit the session reached later along the same line, and that is no other path. Only a commit reached from neither is `off-branch` (`checkClaims.ts` · `onPath`, a walk up the cited commit's parents to the first one on the lineage).

**A claim is made about a commit, never about a bookmark.** A bookmark is a name that can move: a replay into a fresh store mints `b1` again for another moment, `restoreBookmarks` can put one back under another id, and another session's store can point the id elsewhere. No record says which bookmark the words meant, so a claim on one could be read at a moment its words never cited. The door refuses it and names the commit the bookmark marks, to cite instead (`../../prose/claimDoor.ts`); a stored claim on a bookmark (another build, a hand-written log) is `not-checked` with `claim-not-read`, and the store is not asked. A bookmark ref with no claim is cited as before: `cites` at the commit it marks when held, `not-held` when not.

**The lineage of the words** is root→the `describe` commit that landed them. Words the definition declares were landed by no commit and stand at every position, so theirs is root→the cursor.

## Why a count is not read: the reasons

| `reason` | when |
|---|---|
| `limit` | the read already judged `CLAIMS_PER_READ` claims; this one is past them |
| `data-replaced` | the commit names the data version it was true of, and the table's version now is another (a refresh replaced the rows) |
| `version-unknown` | the table's rows can be replaced (its source has a version), and the commit names no version for it — a commit stamps every sourced table's version, so this is a record made before it did (a 3.x log) |
| `computed` | the table was cut by an aggregate or is filled by an act, or a clause in force there names a column an act computed: those are resolved at the cursor's branch, and a read does not rebuild them at an old position |
| `unreadable` | the engine did not answer the count (asked again at the next read) |
| `claim-not-read` | the stored ref or its claim is not one the door admits, so it is not read as a number (below) |
| `table-missing` | the claim names a table the dashboard does not hold, or names none on a dashboard with several |
| `relation-filter` | a filter in force at the commit reaches the table across a declared relation: a chart on the table applies it and this count does not, so no number is served (below) |

**A stored claim is never trusted.** A replay does not run the prose door, and release 3.1.0 stored a ref's `claim` as given, so a log can hold anything there. Before anything is read, `checkClaims.ts` · `#checkRef` judges each stored ref that carries a claim with the door's whole rule (`../../prose/claim.ts` · `storedClaimReadable`, which calls the door's own `claimFaults` and `spanDigitsAgree`): the span lies inside the text; the ref names exactly one target and it is a commit (not a bookmark, not a saved selection); a `label` is words; the claim is a record with a known `measure`, a whole-number `value` and a string `table`; and the span's digits agree with the value (so a stored "8 dresses" claiming 3 is not marked as differing from a record that holds 8). A ref that fails any part is served `not-checked` with `claim-not-read`, with no `at`, and counts against no limit. One that names a table the dashboard does not hold is `table-missing` (judged apart: a table can be cut on one branch and not on another). Pinned by replaying five logs 3.1.0 wrote (`storedClaims.replay.test.ts`) and by `checkClaims.test.ts`.

**One law for the clauses of a table.** A claim counts the rows selected at the cited commit with every filter then in force — the whole-dashboard count, the one `selectedRows(table)` gives at the cursor, not what one chart draws. The clauses applied are the clauses in force there that reach the table, narrowed by the same function the live count calls (`session.ts` · `judgeableOn`, through `port.ts` · `ClaimPort.judgeable`): a filter naming a column the table does not have is dropped, as on the screen, so a claim on a second table is read while a view filter on another table's column is on. `computed` is judged before that narrowing, on every clause in force there. Pinned by a two-table property: at any cursor, the count the reader gets equals `selectedRows(table).length` (`tableClauses.test.ts`).

**A filter that travels a relation: no number.** A clause whose source reads another table, joined to this one by a declared relation, while this table lacks a column it names, TRAVELS to a chart on this table (`session.ts` · `travelOf`) and shapes its rows; the count here does not apply it (nor does `selectedRows`). With a relation stock → data and a price filter on data, a stock chart shows 8 rows and the count would be 12. So `holds` and `differs` are served only when that cannot happen: when any clause in force at the commit travels, the check is `not-checked` with `relation-filter` and no `recorded`. The test is `relationFilter.ts` · `filterTravelsTo`, asked with the session's own rules, not a copy: `relationPath` (`../../links/reach.ts`, the one finder that writes `LinkEdge.via` on an edge) says a relation joins the clause's table to this one, and `judgeableOn` (the narrowing both counts call) says this table cannot judge the clause. It asks every clause in force there, a layer's on another table too. It is asked of TABLES, not of the link graph's edges, so a claim on a table no view shows is `not-checked` whenever a clause in force names a column this table lacks and comes from a table a relation joins to it, and so is a claim whose edge a `link` edit removed or set to `none`: wider than the travel, never narrower, because a chart that could show a different count is reason enough not to serve one. Pinned by `relationFilter.test.ts`: the case (`relation-filter`), its two neighbours (a filter on the claimed table itself, and one on a table no relation joins: both `holds` at the chart's count) and a seeded property (40 walks, claims on two tables: whenever the check is `holds` or `differs`, `recorded` is the count of a chart on that table that never filters itself).

`holds` and `differs` are served only when the count was read from the data as it stood at that position (`position.ts` · `standAt`, over the one rule the overview's counts use too, `../positionRows.ts` · `rowsAt`). The rule: the commit's data version equals the table's now — or neither has one, since a table nothing versions never moves its rows (the library's own reading, `dataVersionOf`); or the source is `growing` and the commit recorded its extent, since a growing reading only appends and the extent still names the same rows. **Found by a probe** (`compare` at an old commit, before and after a refresh): replacing a source changes the count read at an old commit (2 became 4), and the commit keeps the version it was true of — so that case is `data-replaced`, never `holds` or `differs`.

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
- **A count across a relation.** While a filter in force at the cited commit travels a relation to the claimed table, the claim is `not-checked` with `relation-filter`: the reader does not apply a travelled clause, so it serves no number rather than one a chart on that table does not show. The test is wider than the travel (above): a claim on a table no view shows, or whose edge a `link` edit removed, is not checked either.
- **The object the door was handed** is the object the commit stores, as given: the door judges the claim it reads, and keys beside `measure`, `value` and `table` are stored and echoed; a getter can answer the door one value and the stored record another. A read judges what was stored.
- **Rows the record cannot see change.** A host that changes a provider's rows behind the library, on a table nothing versions, is outside what the record can see — and so is a REPLAY into a dashboard whose inline rows differ from those the log was written over: an inline table carries no version, so the claim is read over the rows there now and can be `differs` though it held when it was written.

## Files

`checkClaims.ts` the checker (statuses, the limit, the cache) · `subjects.ts` which slots to check and their lineage · `position.ts` can this position be read again · `port.ts` the port and the measure interface · `readers.ts` one reader per measure · `rows.ts` the `rows` reader · `cache.ts` bounded counts
