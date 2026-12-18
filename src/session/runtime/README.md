# Session operations

Start with [the public interface](../contract.ts) or the [argument and result types](../types/README.md).
The [session factory](../session.ts) connects the dashboard to one [state object](state.ts).
A selection, a replay and a read all use that same object. A new session gets its own
cursor, log, caches and projections. Only the stores specified by the dashboard are shared.

## Follow a question

| Task | Start here | What to check |
| --- | --- | --- |
| [Dispatch an action](actions/README.md) | [actions/dispatch.ts](actions/dispatch.ts) | Parse the actor, check permission and route by verb. |
| [Select rows](selection/README.md) | [probe](selection/probe.ts), [cell](selection/cell.ts), [neighbourhood](selection/neighbourhood.ts) | Validate the target and read the rows before committing. |
| [Explain a refusal](changes/README.md) | [guards](changes/guards.ts), [refusals](changes/refusal.ts) | Preserve the original reason and record the gap. |
| Publish a commit | [changes/publication.ts](changes/publication.ts) | Update refs and cursor before notifying observers. |
| [Seek or undo](navigation/README.md) | [navigation/fold.ts](navigation/fold.ts), [navigation/undo.ts](navigation/undo.ts) | Rebuild the current state from the selected path. |
| [Replay a log](replay/README.md) | [replay/restore.ts](replay/restore.ts) | Validate the entire input before writing and keep the original IDs. |
| [Read a table](read/README.md) | [read/query.ts](read/query.ts), [read/engine.ts](read/engine.ts) | Use the correct view, source version and clauses. |
| [Follow linked charts](relations/README.md) | [relations/travel.ts](relations/travel.ts) | Check which rows can cross each published relation. |
| [Change presentation](layout/README.md) | [encoding](actions/encoding.ts), [sort](layout/sort.ts), [window](layout/window.ts) | Keep semantic filters separate from display choices. |
| [Save or restore](saved/README.md) | [saved/selections.ts](saved/selections.ts), [saved/bookmarks.ts](saved/bookmarks.ts) | Reuse the [dashboard restore rules](../../def/restore.ts). |
| [Run an analysis](analysis/README.md) | [declaration](analysis/declare.ts), [authority](analysis/authority.ts), [execution](analysis/perform.ts) | Confirm authority and track the exact inputs before committing a result. |
| [Explain a chart or selection](explain/README.md) | [why](explain/why.ts), [column slots](explain/slots.ts) | Start from the recorded producer and the correct branch. |
| [Check a claim](text/README.md) | [text/claims.ts](text/claims.ts), [explain/why.ts](explain/why.ts) | Trace the relevant record at the cited position. |
| [Describe the screen](overview/README.md) | [overview/build.ts](overview/build.ts) | Project the current state without adding a history step. |

## Changing the code

Keep each operation and its validation together. Pass the live session explicitly when
reading state. Give a pure calculation only its inputs. Keep writes inside the existing
[publication scope](../publicationScope.ts) so a failure cannot publish the same record twice.

Import shared contracts from their owner. The dashboard builder calls the session factory.
Operations below the factory can import [definition types](../../def/types.ts),
[refresh records](../../def/refresh.ts) and the restore rules directly.
The [dependency test](https://github.com/footprintjs/vizfootprint/blob/v11.1.0-beta.1/src/session/runtime/architecture.test.mjs) checks this boundary, including type imports.

Run the [publication failure tests](https://github.com/footprintjs/vizfootprint/blob/v11.1.0-beta.1/src/session/publicationFailure.test.ts) when changing a write
and the [replay tests](https://github.com/footprintjs/vizfootprint/blob/v11.1.0-beta.1/src/session/replay.test.ts) when changing a record.
The [session guide](../README.md) covers the behavior each operation must preserve.
