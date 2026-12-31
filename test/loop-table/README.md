# The loop table

The library promises a closed loop. A person does something on the screen and it is recorded. An agent can read that it happened. The agent can do the same thing through a tool. What the agent did shows on the screen.

This folder says for which gestures each of the four holds today, and holds that answer with a test. It measures and pins. It fixes nothing: a gap stays in the table as a `no`, and the test asserts that it is still a gap.

## How to read the table

One row is one gesture a person can make, or one act a door or a tool can perform. Each row has four cells.

| column | the cell is `yes` when |
|---|---|
| recorded | the gesture adds an entry to the record every session keeps with no set-up by the host (the commit log, the bookmark store, the saved-selection store, the path events and, for a person's no on an agent's act, the `declined` rows of the gap ledger), the entry names the person, no entry it added names anyone else, and it keeps the reason whenever a door for the act is handed one. A commit a person approved names two on purpose: who asked, in its `cause`, and the person, in `approval.by`. It names the person, and who asked is not "anyone else" there. A person's no leaves no commit: its `declined` row says who declined and quotes the reason. That holds for the agent's door too: when the agent's tool call for the same act is handed a reason and the agent's session keeps it nowhere, the cell is `no`. |
| reaches the agent | one of the agent's four reading ports has news after the gesture, every fact the row lists (its `tells`) is in that news, and every chart the gesture reached through a link is named in it on the row of the selection that changed it: for each source whose clause into the chart changed, that source's newest row lists the chart in `reaches` with the response that clause now has, or, when the clause no longer reaches the chart, in `released` (a cleared row), or, when the news shows the row gone (a seek, an undo or a path move took the selection away), in the `reaches` of the row the agent held before the gesture, the answer `since` is asked of (`judge.ts · namedIn`); and every linked chart a filter now reaches carries, in the `views` the agent holds after `since`, a `rowCount` equal to that chart's own window count (`viewQuery`; absent where the window refuses; `judge.ts · viewsRead`). Another selection's row naming the chart, or the chart's id said anywhere else, does not count. The ports are `viz.whats_here` with `since` (the one a host gets by default), and three a host turns on: the acts page (`viz.whats_here` with `of: ['acts']`), `viz.recent_acts` and `viz.selection_changes`. A `yes` that only those three give says so. |
| the agent can do it | the one rule below. |
| shows on screen | the gesture changes at least one part of the person's screen; every fact the row tells is said, in the screen's words, by a part that changed, and said there by the gesture: the part says it more often than it did before (a word the part already said does not count); every part the row says the gesture is about changed and says the facts the row names for it; the agent's calls reached the act (the column before is `yes`); and after them and the host's re-read every part of the agent's screen is the same as the person's, who acted aside. For a person's yes or no on an agent's act, which no tool can state by law, the cell asks instead whether the person answers on the screen (`judge.ts · judgeAsked`): the agent's held call is shown by `onScreen` with `ask` (`vizfootprint/ui/pointer`); the pointer goes to the act's place and says it waits before the person is asked; nothing lands before the answer; after a yes the press is drawn, the act lands, every commit it lands carries the yes the person gave (`by: 'user'`, under the approver the row names), and a part of the screen changes; after a no no press is drawn, the pointer says it was declined and nothing lands. It is read from the pointer's own log. |

**The one rule for "the agent can do it".** The cell is `yes` when the port's existing tools, in any number of calls, leave in the record everything the person's gesture leaves. The record is the session's overview and every commit, compared whole, field by field at every depth (`compare.ts`). Who acted and when differ by nature: a field that names who acted (`requestedBy`, `computedBy`, `by`, `editedBy`, `authoredBy`, `author`), a time and the read position `asOf` must be on both sides, and their values may differ; no entry the calls add may name anyone but `agent`. A field the library demands only of an agent may be on the agent's side alone. That list is `compare.ts · AGENT_ONLY`, each field with its reason, and today it holds two: `basis`, since the library refuses an agent's words that state no basis and asks none of a person, and `agentCall`, the tool call that made an act, which only an act made through a tool call has (a host that marks an agent's calls as one gesture does it through the call context, which always names the call); the evidence then shows the two records. A gesture's id (`correlationId`) is minted fresh for each gesture, so it is compared by which steps share one, not by its value. The cell is `no` when anything the person's gesture leaves is missing from what the calls leave, and the evidence names what is missing: a field (a commit's `cause.replayedFrom` when it brings a step over, `cause.revertOf` when it undoes one, `correlationId` when it applies a saved selection), a part of the overview, the call that is refused, or, when there is no call to make, what no tool can do (the row's `missing`, which every row without an agent performance must give). A field on the agent's side that the person's lacks and the list does not name has no answer under this rule: the test fails and asks for a ruling. Whether the record names who acted at all is the column `recorded`'s question; this column only asks that the agent's record names the agent wherever the person's names the person. When the row says what the act must leave (`holds`) and the person's gesture does not leave it (the gesture is read as another act), the end state is those facts. The evidence says how many calls and which. Every row was measured against this rule, the nearest sequence tried where one exists.

**What "said" means on the screen.** A part says what a person reads in it: its text, the values of its fields, and the labels a screen reader reads out (`aria-label`, `title`); not its markup, classes or data attributes. A fact is written as the screen writes it: a chart's id as the chart's label, a range `[a,b]` as `a – b`, a quoted value without its quotes, and otherwise in the words the row gives (`drawn`, such as `In view: #s1` for `"cursor":"s1"`). A chart's own part and its editor are read under the chart's label, as a host draws them under one title; that label was there before the gesture, so it never counts as the gesture's words, and a row names the chart by the words the gesture adds (`reencode sizes` in the commit log's line, say). A picture that is not words (a brush band, a highlighted bar) is not read as a fact; it is held by the comparison of the two screens.

A cell is one of three things, each with the one line of evidence the measurement gave.

- `yes`: the fact holds.
- `no`: a known gap. The tag says which card owns it: `L2` (linked interactions reach the record), `L3` (missing acts), `L4` (an agent can list chart kinds and options), or `new` (no card yet).
- `not applicable`: the gesture has no such side, so there is nothing to hold: the library keeps it out by contract (pointing never enters the record; no tool can state a person's yes or no), or the gesture has nothing of that kind (an export draws nothing on the screen). The cell gives the reason. A measurement that was not made, or a fact that fails because of a gap in another column, is a `no`, never `not applicable`. The measurement still has to say no.

The test fails when a `yes` breaks. It also fails when a `no` is closed, so the person who closes a gap has to come here and change the cell. The pattern has a known name: a characterisation test with strict expected failures (what pytest calls `xfail(strict=True)`).

No cell carries `L4`. The table asks whether an agent can do an act. It does not ask whether an agent can find out which acts and which chart kinds exist.

## What is run

Every cell is measured by running the real thing. Nothing is decided by reading code.

- **The world** (`world.ts`). `buildDashboard(...).createSession()`, the person's screen store over it, and `vizAsTools` over it, each with its defaults: the store acts as `user`, the port as the session's default actor, `agent`. The data is six sales rows. There are four charts: a scatter plot (`sizes`), a bar chart (`regions`), a table (`products`) and a heat map (`grid`). One link is declared, from `sizes` to `products`.
- **The screen** (`screen.tsx`). Real components of `ui/src`, mounted in jsdom. A chart goes the whole way: `session.viewQuery`, `viewFrameFor`, `selectionForView`, `bindRenderer(...).update(state)`. Each chart is mounted once and stays mounted through the act, as on a person's screen, so what a chart keeps for itself is on the picture. The panels are the real components rendered from the store's state. The time bar (`time bar`) draws a bookmark as a flag on its step, named on hover. Who wrote a step is drawn on the bar, so the screens are compared with that writer taken out, as the actors' names are.
- **A row** (`measure.ts`). Two worlds start the same. In the first the person makes the gesture. In the second the agent makes its tool calls. The four cells are read from the two, and who acted is read from every entry each world gained in the record every session keeps (never the journal): the person's entries must name the person, the agent's must name `agent`.
- **The gesture** (`acts.ts`). The person acts through the real thing nearest the hand: a pointer event on a mounted chart where the gesture is one, the screen store where a panel calls it, the session door where the store has none.

**What the harness turns on.** Every option that is not a door's default, and why. No cell of `recorded`, `the agent can do it` or `shows on screen` reads any of them; the column `reaches the agent` reads the three ports, and a `yes` there that the default port (`viz.whats_here` with `since`) does not give alone says so in its evidence (today `annotate` and `bookmark-forget`).

| option | what it opens | why |
|---|---|---|
| `openOrderedHistory(session, …)` | the ordered journal | the acts page and the recent-acts preview read it. The `recorded` evidence says what it holds, and names it where it is the only record that says who acted (`go-back`, `step-back`, `go-forward`, `return-to-now`, `new-path`, `switch-path`, `rename-path`, `bookmark-forget`); it makes no cell `yes` |
| `openHistoryReader(journal, …)` with a grant that allows every row, handed to `vizAsTools` as `acts` | the acts page (`viz.whats_here` with `of: ['acts']`) | one of the four ports of `reaches the agent`, granted whole so that a `no` there is not a missing permission |
| `openRecentActs(journal)`, authorised for the whole journal with values | `viz.recent_acts` | the same |
| `vizAsTools(…, { selectionHistory })` with a grant for every view and field | `viz.selection_changes` | the same |
| `vizToolDescriptors({ selectionHistory: true })` (in `registries.ts`) | the descriptor of `viz.selection_changes` | so that the tool registry lists that tool and it has a home; it decides no cell |

Left at their defaults on purpose, each measured: `selectionActors` (turning it on moves no cell), the port's `as` (the session's default actor is `agent`) and the store's `as` (its default is `user`).

Four things the measurement leaves out on purpose, so that they are not mistaken for answers:

- The record a host may open in addition (the ordered journal) does not make a `recorded` cell `yes`. What it holds is in the evidence line.
- The static `links` part of `viz.whats_here` lists every edge of the dashboard. It does not move when a person acts, so it is not news. `viz.why` asked about one chart names the commit that reaches it. That is a question per chart the agent has to know to ask. When a linked chart is not named, the evidence line says how many linked charts it answers for. Neither makes a `reaches the agent` cell `yes`.
- Where the person's pointer is now. A host can let the agent read it at each `viz.whats_here` (`vizAsTools(session, { attention })`, `src/agent/attention/README.md`): a fact about the moment, read from the host and never recorded. The harness does not turn it on, and it is not news of an act: nothing about pointing is in the record or on any of the four ports' pages. So the rows `hover` and `point-phrase` stay `not applicable` in every column.
- "Who acted aside" on the screen means: the words `agent`, `user`, `human` and `the analyst` (the screen's name for an agent author), and the tag a note carries only when an agent wrote it.

<!-- loop-table:start (printed from table.ts by readme.ts: do not edit by hand) -->

## The table: 68 rows

| | yes | no | not applicable |
|---|---|---|---|
| recorded | 52 | 14 | 2 |
| reaches the agent | 63 | 3 | 2 |
| the agent can do it | 49 | 15 | 4 |
| shows on screen | 50 | 15 | 3 |

Gaps by card: L2 0, L3 16, L4 0, new 31.

| row | what a person does | recorded | reaches the agent | the agent can do it | shows on screen |
|---|---|---|---|---|---|
| `select` | Click one mark (a bar) | yes | yes | yes | yes |
| `select-many` | Shift-click a second mark | yes | yes | yes | yes |
| `exclude` | Flip a selection to "all but these" | yes | yes | yes | yes |
| `brush` | Drag across a scatter plot (a range on x) | yes | yes | yes | yes |
| `select-cell` | Click a heat-map cell | yes | yes | yes | yes |
| `select-neighbourhood` | Pick a node and its neighbours in a node-link chart | yes | yes | yes | **no** (new) |
| `clear` | Clear one chart's selection | yes | yes | yes | yes |
| `clear-all` | Clear every selection | yes | yes | yes | yes |
| `vertical-drag` | Drag down a scatter plot set to brush y | yes | yes | yes | yes |
| `zoom-pan` | Zoom or pan, asked of the chart | yes | yes | yes | yes |
| `zoom-pan-host` | Zoom or pan, asked of the store by a host with its own zoom control | yes | yes | yes | yes |
| `legend-click` | Click a legend entry | **no** (L3) | **no** (L3) | **no** (L3) | **no** (L3) |
| `table-sort` | Click a column header of the table chart | yes | yes | yes | yes |
| `view-sort` | Sort a table as one recorded act, asked of the store by a host | yes | yes | yes | yes |
| `hover` | Point at a mark | not applicable | not applicable | not applicable | not applicable |
| `export-rows` | Export the selected rows as files | **no** (new) | **no** (new) | **no** (new) | not applicable |
| `sheet-sort` | Sort the sheet by a column | yes | yes | yes | yes |
| `sheet-arrange` | Hide, reorder or freeze sheet columns | yes | yes | yes | yes |
| `layout` | Rearrange the dashboard | yes | yes | yes | yes |
| `linked-filter` | Drag on a chart whose link makes another chart filter | yes | yes | yes | yes |
| `linked-highlight` | Drag on a chart whose link makes another chart highlight | yes | yes | yes | yes |
| `linked-navigate` | Drag on a chart whose link makes another chart move its view | yes | yes | yes | yes |
| `linked-mirror` | Drag on a chart whose link makes another chart mirror the range | yes | yes | yes | yes |
| `linked-none` | Drag on a chart whose link to another chart is turned off | yes | yes | yes | yes |
| `linked-follow` | Rebind an axis on a chart that another chart follows | yes | yes | yes | yes |
| `reencode` | Put another column on an axis | yes | yes | yes | yes |
| `reencode-after-many` | Put another column on an axis, after an earlier multi-select | yes | yes | yes | yes |
| `reencode-several` | Rebind several axes in one act | yes | yes | yes | yes |
| `link-edit` | Change what one chart's selection does to another | yes | yes | yes | yes |
| `describe` | Write a chart's words | yes | yes | yes | yes |
| `propose-words` | Propose words for a chart, for someone to accept | yes | yes | yes | yes |
| `accept-proposal` | Accept proposed words | yes | yes | **no** (new) | **no** (new) |
| `decline-proposal` | Decline proposed words, with a reason | yes | yes | **no** (new) | **no** (new) |
| `note` | Write a note on the dashboard | yes | yes | yes | yes |
| `phrase-seek` | Click a cited phrase in a note | **no** (L3) | yes | yes | yes |
| `point-phrase` | Point at a cited phrase in a note | not applicable | not applicable | not applicable | not applicable |
| `link-words` | Link words of a note to a commit, typing [words](#s1) | yes | yes | yes | yes |
| `check-number` | Ask the record to check a number a linked phrase states | yes | yes | yes | yes |
| `uncheck-number` | Take that check off | yes | yes | yes | yes |
| `annotate` | Leave an annotation on a chart | yes | yes | yes | yes |
| `analyze` | Run a declared analysis | yes | yes | yes | yes |
| `add-column` | Add a computed column | yes | yes | **no** (new) | **no** (new) |
| `add-aggregate` | Add a grouped summary table | yes | yes | **no** (new) | **no** (new) |
| `propose-chart` | Propose a new chart | yes | yes | yes | yes |
| `go-back` | Go back to an earlier step | **no** (L3) | yes | yes | yes |
| `go-back-replaced` | Go back to a step whose data was replaced since | **no** (L3) | yes | yes | yes |
| `step-back` | Step back one | **no** (L3) | yes | yes | yes |
| `go-forward` | Step forward one | **no** (L3) | yes | yes | yes |
| `return-to-now` | Return to the latest step | **no** (L3) | yes | yes | yes |
| `undo` | Undo one step | yes | yes | **no** (new) | **no** (new) |
| `bring-over` | Bring a step over from another path | yes | yes | **no** (new) | **no** (new) |
| `bookmark` | Bookmark the current step | **no** (L3) | yes | yes | yes |
| `bookmark-rename` | Rename a bookmark | yes | yes | **no** (new) | **no** (new) |
| `bookmark-describe` | Write a bookmark's description | yes | yes | **no** (new) | **no** (new) |
| `bookmark-forget` | Forget a bookmark | **no** (L3) | yes | **no** (new) | **no** (new) |
| `new-path` | Start a named path from an earlier step | **no** (L3) | yes | yes | yes |
| `switch-path` | Switch to another path | **no** (L3) | yes | yes | yes |
| `rename-path` | Rename a path | **no** (L3) | yes | yes | yes |
| `archive-path` | Archive a path | yes | yes | yes | yes |
| `restore-path` | Restore an archived path | yes | yes | yes | yes |
| `discard` | Discard everything after a step | yes | yes | yes | yes |
| `adopt-path` | Adopt another path's steps into this one | yes | yes | yes | yes |
| `save-selection` | Save the current selection under a name | yes | yes | **no** (new) | **no** (new) |
| `rename-saved` | Rename a saved selection | yes | yes | **no** (new) | **no** (new) |
| `apply-saved` | Apply a saved selection | yes | yes | **no** (new) | **no** (new) |
| `forget-saved` | Forget a saved selection | **no** (L3) | **no** (new) | **no** (new) | **no** (new) |
| `approve-agent-act` | Approve an act an agent asked for | yes | yes | not applicable | yes |
| `decline-agent-act` | Decline an act an agent asked for | yes | yes | not applicable | yes |

## The evidence, cell by cell

**`select`** Click one mark (a bar)

- recorded: yes. 1 commit by user, no reason; opt-in journal: select by user
- reaches the agent: yes. acts page: select by user; recent acts: select by user; selection changes: 1; since: views, activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts named: sizes, products, grid; row counts read: sizes 3, products 3, grid 3
- the agent can do it: yes. 1 call (viz.dispatch select) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 8 parts change: chart sizes, chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map; selection chips says what was done

**`select-many`** Shift-click a second mark

- recorded: yes. 1 commit by user, no reason; opt-in journal: select by user
- reaches the agent: yes. acts page: select by user; recent acts: select by user; selection changes: unavailable (unsupported-value); since: views, activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts named: sizes, products, grid; row counts read: sizes 4, products 4, grid 4
- the agent can do it: yes. 1 call (viz.dispatch select) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 8 parts change: chart sizes, chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map; selection chips says what was done

**`exclude`** Flip a selection to "all but these"

- recorded: yes. 1 commit by user, no reason; opt-in journal: select by user
- reaches the agent: yes. acts page: select by user; recent acts: select by user; selection changes: unavailable (unsupported-value); since: activeSelections, filters, time, paths moved; linked charts named: sizes, products, grid; row counts read: sizes 3, products 3, grid 3
- the agent can do it: yes. 1 call (viz.dispatch select) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 8 parts change: chart sizes, chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map; selection chips says what was done

**`brush`** Drag across a scatter plot (a range on x)

- recorded: yes. 1 commit by user, no reason; opt-in journal: filter by user
- reaches the agent: yes. acts page: filter by user; recent acts: filter by user; selection changes: unavailable (unsupported-value); since: views, activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts named: regions, products, grid; row counts read: regions 3, grid 3
- the agent can do it: yes. 1 call (viz.dispatch filter) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 8 parts change: chart sizes, chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map; chart sizes, selection chips say what was done

**`select-cell`** Click a heat-map cell

- recorded: yes. 1 commit by user, no reason; opt-in journal: select by user
- reaches the agent: yes. acts page: select by user; recent acts: select by user; selection changes: unavailable (unsupported-value); since: views, activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts named: sizes, regions, products; row counts read: sizes 2, regions 2, products 2
- the agent can do it: yes. 1 call (viz.dispatch select) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 8 parts change: chart sizes, chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map; selection chips says what was done

**`select-neighbourhood`** Pick a node and its neighbours in a node-link chart

- recorded: yes. 1 commit by user, no reason; opt-in journal: select by user
- reaches the agent: yes. acts page: select by user; recent acts: select by user; selection changes: unavailable (unsupported-value); since: activeSelections, filters, time, paths moved
- the agent can do it: yes. 1 call (viz.dispatch select) ends in the person's state; every entry it added names agent
- shows on screen: **no**, gap new. no part the gesture changed says: cold (changed: selection chips, commit log, time bar, branch map)

**`clear`** Clear one chart's selection

- recorded: yes. 1 commit by user, no reason; opt-in journal: clear by user
- reaches the agent: yes. acts page: clear by user; recent acts: clear by user; selection changes: 1; since: views, activeSelections, filters, clearedSelections, selectedRowCount, analyses, time, paths moved; linked charts named: sizes, products, grid
- the agent can do it: yes. 1 call (viz.dispatch select) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 8 parts change: chart sizes, chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map; selection chips, commit log say what was done

**`clear-all`** Clear every selection

- recorded: yes. 1 commit by user, no reason; opt-in journal: clear by user
- reaches the agent: yes. acts page: clear by user; recent acts: clear by user; selection changes: unavailable before the gesture (unsupported-value); since: views, activeSelections, filters, clearedSelections, selectedRowCount, analyses, time, paths moved; linked charts named: products, grid
- the agent can do it: yes. 1 call (viz.clear_all) ends in the person's state; every entry it added names agent; it also leaves agentCall (the tool call that made the act, which only an act made through a tool call has): commits is {"id":"s3","parent":"s2","viewId":"selections:clear","actorMeta":{"actor":"system","label":"clear all"},"kind":"point","field":"*","value":null,"clientViewIds":["selections:clear"],"predicateSQL":"null","cause":{"requestedBy":"who","computedBy":"who"},"ts":2,"clears":[{"viewId":"regions","kind":"point","field":"region"},{"viewId":"sizes","kind":"interval","field":"units"}]} for the person and {"id":"s3","parent":"s2","agentCall":{"toolCallId":"clear-all"},"viewId":"selections:clear","actorMeta":{"actor":"system","label":"clear all"},"kind":"point","field":"*","value":null,"clientViewIds":["selections:clear"],"predicateSQL":"null","cause":{"requestedBy":"who","computedBy":"who"},"ts":2,"clears":[{"viewId":"regions","kind":"point","field":"region"},{"viewId":"sizes","kind":"interval","field":"units"}]} for the agent
- shows on screen: yes. the same 8 parts change: chart sizes, chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map; selection chips, commit log say what was done

**`vertical-drag`** Drag down a scatter plot set to brush y

- recorded: yes. 1 commit by user, no reason; opt-in journal: filter by user
- reaches the agent: yes. acts page: filter by user; recent acts: filter by user; selection changes: unavailable (unsupported-value); since: views, activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts named: regions, products, grid; row counts read: regions 1, grid 1
- the agent can do it: yes. 1 call (viz.dispatch filter) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 8 parts change: chart sizes, chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map

**`zoom-pan`** Zoom or pan, asked of the chart

- recorded: yes. 1 commit by user, with the reason; opt-in journal: navigate by user
- reaches the agent: yes. acts page: navigate by user; recent acts: navigate by user; selection changes: none; since: views, currentView, time, paths moved
- the agent can do it: yes. 1 call (viz.dispatch navigate) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 4 parts change: chart sizes, commit log, time bar, branch map; chart sizes says what was done

**`zoom-pan-host`** Zoom or pan, asked of the store by a host with its own zoom control

- recorded: yes. 1 commit by user, with the reason; opt-in journal: navigate by user
- reaches the agent: yes. acts page: navigate by user; recent acts: navigate by user; selection changes: none; since: views, currentView, time, paths moved
- the agent can do it: yes. 1 call (viz.dispatch navigate) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 4 parts change: chart sizes, commit log, time bar, branch map; chart sizes says what was done

**`legend-click`** Click a legend entry

- recorded: **no**, gap L3. nothing in the log, the stores or the path events; opt-in journal: nothing
- reaches the agent: **no**, gap L3. acts page: no new act; recent acts: no new act; selection changes: none; since: nothing moved; not told: legend
- the agent can do it: **no**, gap L3. no sequence of the port's tools reaches it: no door and no tool takes a pick from a legend
- shows on screen: **no**, gap L3. no tool call to show; a click on the legend: it emits nothing, and the chart does not change

**`table-sort`** Click a column header of the table chart

- recorded: yes. 1 commit by user, with the reason; opt-in journal: navigate by user
- reaches the agent: yes. acts page: navigate by user; recent acts: navigate by user; selection changes: none; since: layouts, time, paths moved
- the agent can do it: yes. 1 call (viz.dispatch navigate) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 4 parts change: chart products, commit log, time bar, branch map; chart products, commit log say what was done

**`view-sort`** Sort a table as one recorded act, asked of the store by a host

- recorded: yes. 1 commit by user, with the reason; opt-in journal: navigate by user
- reaches the agent: yes. acts page: navigate by user; recent acts: navigate by user; selection changes: none; since: views, currentView, time, paths moved
- the agent can do it: yes. 1 call (viz.dispatch navigate) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 4 parts change: chart products, commit log, time bar, branch map; chart products says what was done

**`hover`** Point at a mark

- recorded: not applicable: the renderer contract keeps pointing out of the record on purpose (`RendererCallbacks.hover`: it "never reaches the trace"). Measured: nothing in the log, the stores or the path events; opt-in journal: nothing
- reaches the agent: not applicable: the renderer contract keeps pointing out of the record on purpose (`RendererCallbacks.hover`: it "never reaches the trace"). Measured: acts page: no new act; recent acts: no new act; selection changes: none; since: nothing moved; not told: hover
- the agent can do it: not applicable: the renderer contract keeps pointing out of the record on purpose (`RendererCallbacks.hover`: it "never reaches the trace"). Measured: no sequence of the port's tools reaches it: pointing is not an act a tool can make
- shows on screen: not applicable: the renderer contract keeps pointing out of the record on purpose (`RendererCallbacks.hover`: it "never reaches the trace"). Measured: no tool call to show; a pointer over a mark: the chart calls hover once and it emits nothing

**`export-rows`** Export the selected rows as files

- recorded: **no**, gap new. nothing in the log, the stores or the path events; opt-in journal: nothing
- reaches the agent: **no**, gap new. acts page: no new act; recent acts: no new act; selection changes: none; since: nothing moved; not told: export
- the agent can do it: **no**, gap new. no sequence of the port's tools reaches it: no tool exports rows
- shows on screen: not applicable: an export hands over files and draws nothing: the screen has no side of it to show. Measured: no tool call to show; the export hands over 2 files

**`sheet-sort`** Sort the sheet by a column

- recorded: yes. 1 commit by user, with the reason; opt-in journal: navigate by user
- reaches the agent: yes. acts page: navigate by user; recent acts: navigate by user; selection changes: none; since: layouts, time, paths moved
- the agent can do it: yes. 1 call (viz.dispatch navigate) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 4 parts change: commit log, time bar, branch map, sheet arrangement; sheet arrangement says what was done

**`sheet-arrange`** Hide, reorder or freeze sheet columns

- recorded: yes. 1 commit by user, with the reason; opt-in journal: navigate by user
- reaches the agent: yes. acts page: navigate by user; recent acts: navigate by user; selection changes: none; since: layouts, time, paths moved
- the agent can do it: yes. 1 call (viz.dispatch navigate) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 4 parts change: commit log, time bar, branch map, sheet arrangement; sheet arrangement says what was done

**`layout`** Rearrange the dashboard

- recorded: yes. 1 commit by user, with the reason; opt-in journal: navigate by user
- reaches the agent: yes. acts page: navigate by user; recent acts: navigate by user; selection changes: none; since: layouts, time, paths moved
- the agent can do it: yes. 1 call (viz.dispatch navigate) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 4 parts change: commit log, time bar, branch map, layout; layout, commit log say what was done

**`linked-filter`** Drag on a chart whose link makes another chart filter

- recorded: yes. 1 commit by user, with the reason; opt-in journal: filter by user
- reaches the agent: yes. acts page: filter by user; recent acts: filter by user; selection changes: unavailable (unsupported-value); since: views, activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts named: regions, products, grid; row counts read: regions 3, products 3, grid 3
- the agent can do it: yes. 1 call (viz.dispatch filter) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 8 parts change: chart sizes, chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map; selection chips says what was done

**`linked-highlight`** Drag on a chart whose link makes another chart highlight

- recorded: yes. 1 commit by user, with the reason; opt-in journal: filter by user
- reaches the agent: yes. acts page: filter by user; recent acts: filter by user; selection changes: unavailable (unsupported-value); since: views, activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts named: regions, products, grid; row counts read: regions 3, grid 3
- the agent can do it: yes. 1 call (viz.dispatch filter) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 8 parts change: chart sizes, chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map; selection chips says what was done

**`linked-navigate`** Drag on a chart whose link makes another chart move its view

- recorded: yes. 1 commit by user, with the reason; opt-in journal: filter by user
- reaches the agent: yes. acts page: filter by user; recent acts: filter by user; selection changes: unavailable (unsupported-value); since: views, activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts named: regions, products, grid; row counts read: regions 3, grid 3
- the agent can do it: yes. 1 call (viz.dispatch filter) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 7 parts change: chart sizes, chart regions, chart grid, selection chips, commit log, time bar, branch map; selection chips says what was done

**`linked-mirror`** Drag on a chart whose link makes another chart mirror the range

- recorded: yes. 1 commit by user, with the reason; opt-in journal: filter by user
- reaches the agent: yes. acts page: filter by user; recent acts: filter by user; selection changes: unavailable (unsupported-value); since: views, activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts named: regions, products, grid; row counts read: regions 3, grid 3
- the agent can do it: yes. 1 call (viz.dispatch filter) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 7 parts change: chart sizes, chart regions, chart grid, selection chips, commit log, time bar, branch map; selection chips says what was done

**`linked-none`** Drag on a chart whose link to another chart is turned off

- recorded: yes. 1 commit by user, with the reason; opt-in journal: filter by user
- reaches the agent: yes. acts page: filter by user; recent acts: filter by user; selection changes: unavailable (unsupported-value); since: views, activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts named: regions, grid; row counts read: regions 3, grid 3
- the agent can do it: yes. 1 call (viz.dispatch filter) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 7 parts change: chart sizes, chart regions, chart grid, selection chips, commit log, time bar, branch map; selection chips says what was done

**`linked-follow`** Rebind an axis on a chart that another chart follows

- recorded: yes. 1 commit by user, with the reason; opt-in journal: reencode by user
- reaches the agent: yes. acts page: reencode by user; recent acts: reencode by user; selection changes: none; since: views, encodings, effectiveEncodings, time, paths moved
- the agent can do it: yes. 1 call (viz.dispatch reencode) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 5 parts change: chart sizes, commit log, time bar, branch map, editor of grid; chart sizes, commit log, editor of grid say what was done

**`reencode`** Put another column on an axis

- recorded: yes. 1 commit by user, with the reason; opt-in journal: reencode by user
- reaches the agent: yes. acts page: reencode by user; recent acts: reencode by user; selection changes: none; since: views, encodings, effectiveEncodings, time, paths moved
- the agent can do it: yes. 1 call (viz.dispatch reencode) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 4 parts change: chart sizes, commit log, time bar, branch map; chart sizes, commit log say what was done

**`reencode-after-many`** Put another column on an axis, after an earlier multi-select

- recorded: yes. 1 commit by user, with the reason; opt-in journal: reencode by user
- reaches the agent: yes. acts page: reencode by user; recent acts: reencode by user; selection changes: unavailable before the gesture (unsupported-value); since: views, encodings, effectiveEncodings, time, paths moved
- the agent can do it: yes. 1 call (viz.dispatch reencode) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 4 parts change: chart sizes, commit log, time bar, branch map; chart sizes, commit log say what was done

**`reencode-several`** Rebind several axes in one act

- recorded: yes. 1 commit by user, with the reason; opt-in journal: reencode by user
- reaches the agent: yes. acts page: reencode by user; recent acts: reencode by user; selection changes: none; since: views, encodings, effectiveEncodings, time, paths moved
- the agent can do it: yes. 1 call (viz.dispatch reencode) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 4 parts change: chart sizes, commit log, time bar, branch map; chart sizes, commit log say what was done

**`link-edit`** Change what one chart's selection does to another

- recorded: yes. 1 commit by user, with the reason; opt-in journal: link by user
- reaches the agent: yes. acts page: link by user; recent acts: link by user; selection changes: none; since: links, time, paths moved
- the agent can do it: yes. 1 call (viz.dispatch link) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 6 parts change: commit log, time bar, branch map, link matrix, editor of regions, editor of products; link matrix, commit log say what was done

**`describe`** Write a chart's words

- recorded: yes. 1 commit by user, with the reason; opt-in journal: describe by user
- reaches the agent: yes. acts page: describe by user; recent acts: describe by user; selection changes: none; since: views, time, paths moved
- the agent can do it: yes. 1 call (viz.dispatch describe) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 4 parts change: commit log, time bar, branch map, editor of sizes; editor of sizes, commit log say what was done

**`propose-words`** Propose words for a chart, for someone to accept

- recorded: yes. 1 commit by user, with the reason; opt-in journal: describe by user
- reaches the agent: yes. acts page: describe by user; recent acts: describe by user; selection changes: none; since: views, time, paths moved
- the agent can do it: yes. 1 call (viz.dispatch describe) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 4 parts change: commit log, time bar, branch map, editor of sizes; editor of sizes, commit log say what was done

**`accept-proposal`** Accept proposed words

- recorded: yes. 1 commit by user, with the reason; opt-in journal: describe by user
- reaches the agent: yes. acts page: describe by user; recent acts: describe by user; selection changes: none; since: views, time, paths moved
- the agent can do it: **no**, gap new. the call viz.dispatch describe is refused: viz.dispatch does not take the argument "accept". It takes only: verb, viewId, field, value, seed, walk, va...
- shows on screen: **no**, gap new. the tool call is refused, so there is nothing to show

**`decline-proposal`** Decline proposed words, with a reason

- recorded: yes. 1 commit by user, with the reason; opt-in journal: describe by user
- reaches the agent: yes. acts page: describe by user; recent acts: describe by user; selection changes: none; since: views, time, paths moved
- the agent can do it: **no**, gap new. the call viz.dispatch describe is refused: viz.dispatch does not take the argument "decline". It takes only: verb, viewId, field, value, seed, walk, v...
- shows on screen: **no**, gap new. the tool call is refused, so there is nothing to show

**`note`** Write a note on the dashboard

- recorded: yes. 1 commit by user, with the reason; opt-in journal: describe by user
- reaches the agent: yes. acts page: describe by user; recent acts: describe by user; selection changes: none; since: notes, time, paths moved
- the agent can do it: yes. 1 call (viz.dispatch describe) ends in the person's state; every entry it added names agent; it also leaves basis (what an agent's words rest on, which the library demands of an agent only): notes.prose.record is {"text":"Coffee sells in bigger orders.","author":"who"} for the person and {"text":"Coffee sells in bigger orders.","author":"who","basis":{"columns":["units"]}} for the agent (the same at commits.value)
- shows on screen: yes. the same 4 parts change: commit log, time bar, branch map, note n1; note n1 says what was done

**`phrase-seek`** Click a cited phrase in a note

- recorded: **no**, gap L3. path event switch, no who, no reason; the reason an agent's call gives is not kept; opt-in journal: seek by user, the only record that names who acted: a host opens it with openOrderedHistory
- reaches the agent: yes. acts page: seek by user; recent acts: seek by user; selection changes: unavailable before the gesture (unsupported-value); since: views, notes, activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts named: products, grid (sizes: the row is gone, and the row held before lists them); row counts read: products 3, grid 3
- the agent can do it: yes. 1 call (viz.fork) ends in the person's state; no entry it added names who acted, as none of the person's does
- shows on screen: yes. the same 9 parts change: chart sizes, chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map, path pill; time bar, path pill say what was done

**`point-phrase`** Point at a cited phrase in a note

- recorded: not applicable: pointing at a cited phrase is never an act on a screen shared with an agent: it tells the host (`ProseTextProps.onPoint`) and moves nothing (`ui/src/panels/PhraseLink.tsx`). Measured: nothing in the log, the stores or the path events; opt-in journal: nothing
- reaches the agent: not applicable: pointing at a cited phrase is never an act on a screen shared with an agent: it tells the host (`ProseTextProps.onPoint`) and moves nothing (`ui/src/panels/PhraseLink.tsx`). Measured: acts page: no new act; recent acts: no new act; selection changes: unavailable before the gesture (unsupported-value); since: nothing moved; not told: point
- the agent can do it: not applicable: pointing at a cited phrase is never an act on a screen shared with an agent: it tells the host (`ProseTextProps.onPoint`) and moves nothing (`ui/src/panels/PhraseLink.tsx`). Measured: no sequence of the port's tools reaches it: pointing is not an act a tool can make
- shows on screen: not applicable: pointing at a cited phrase is never an act on a screen shared with an agent: it tells the host (`ProseTextProps.onPoint`) and moves nothing (`ui/src/panels/PhraseLink.tsx`). Measured: no tool call to show; a pointer and the focus on a cited phrase: the host is told 2 times, and nothing seeks

**`link-words`** Link words of a note to a commit, typing [words](#s1)

- recorded: yes. 1 commit by user, with the reason; opt-in journal: describe by user
- reaches the agent: yes. acts page: describe by user; recent acts: describe by user; selection changes: unavailable before the gesture (unsupported-value); since: notes, time, paths moved
- the agent can do it: yes. 1 call (viz.dispatch describe) ends in the person's state; every entry it added names agent; it also leaves basis (what an agent's words rest on, which the library demands of an agent only): notes.prose.record is {"text":"3 orders came from the South.","author":"who","refs":[{"span":[0,8],"commit":"s1","label":"region = South — the South"}]} for the person and {"text":"3 orders came from the South.","author":"who","basis":{},"refs":[{"span":[0,8],"commit":"s1","label":"region = South — the South"}]} for the agent (the same at commits.value)
- shows on screen: yes. the same 4 parts change: commit log, time bar, branch map, note n1; note n1 says what was done

**`check-number`** Ask the record to check a number a linked phrase states

- recorded: yes. 1 commit by user, with the reason; opt-in journal: describe by user
- reaches the agent: yes. acts page: describe by user; recent acts: describe by user; selection changes: unavailable before the gesture (unsupported-value); since: notes, time, paths moved
- the agent can do it: yes. 1 call (viz.dispatch describe) ends in the person's state; every entry it added names agent; it also leaves basis (what an agent's words rest on, which the library demands of an agent only): notes.prose.record is {"text":"3 orders came from the South.","author":"who","refs":[{"span":[0,8],"commit":"s1","claim":{"measure":"rows","value":3}}]} for the person and {"text":"3 orders came from the South.","author":"who","basis":{},"refs":[{"span":[0,8],"commit":"s1","claim":{"measure":"rows","value":3}}]} for the agent (the same at commits.value)
- shows on screen: yes. the same 4 parts change: commit log, time bar, branch map, note n1; note n1 says what was done

**`uncheck-number`** Take that check off

- recorded: yes. 1 commit by user, with the reason; opt-in journal: describe by user
- reaches the agent: yes. acts page: describe by user; recent acts: describe by user; selection changes: unavailable before the gesture (unsupported-value); since: notes, time, paths moved
- the agent can do it: yes. 1 call (viz.dispatch describe) ends in the person's state; every entry it added names agent; it also leaves basis (what an agent's words rest on, which the library demands of an agent only): notes.prose.record is {"text":"3 orders came from the South.","author":"who","refs":[{"span":[0,8],"commit":"s1"}]} for the person and {"text":"3 orders came from the South.","author":"who","basis":{},"refs":[{"span":[0,8],"commit":"s1"}]} for the agent (the same at commits.value)
- shows on screen: yes. the same 4 parts change: commit log, time bar, branch map, note n1; note n1, commit log say what was done

**`annotate`** Leave an annotation on a chart

- recorded: yes. 1 commit by user, with the reason; opt-in journal: annotate by user
- reaches the agent: yes. acts page: annotate by user; recent acts: annotate by user; selection changes: none; since: time, paths moved; the default port alone does not tell it (since does not say look at the top right); the opt-in acts page, recent acts do
- the agent can do it: yes. 1 call (viz.dispatch annotate) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 3 parts change: commit log, time bar, branch map; commit log says what was done

**`analyze`** Run a declared analysis

- recorded: yes. 1 commit by user, with the reason; opt-in journal: analyze by user
- reaches the agent: yes. acts page: analyze by user; recent acts: analyze by user; selection changes: none; since: views, columns, time, paths moved
- the agent can do it: yes. 1 call (viz.declare_analysis) ends in the person's state; every entry it added names agent; it also leaves declaredBy (whose analysis the agent ran, which a person's run of the same one need not say): commits.value is {"id":"revenue","table":"sales","def":{"builtin":"formula","expression":"units * price","name":"revenue","table":"sales","id":"revenue"}} for the person and {"id":"revenue","table":"sales","def":{"builtin":"formula","expression":"units * price","name":"revenue","table":"sales","id":"revenue"},"declaredBy":"definition"} for the agent
- shows on screen: yes. the same 6 parts change: commit log, time bar, branch map, editor of sizes, editor of regions, editor of grid; editor of sizes says what was done

**`add-column`** Add a computed column

- recorded: yes. 1 commit by user, with the reason; opt-in journal: analyze by user
- reaches the agent: yes. acts page: analyze by user; recent acts: analyze by user; selection changes: none; since: views, analyses, columns, time, paths moved
- the agent can do it: **no**, gap new. the call viz.dispatch analyze is refused: viz.dispatch does not take the argument "def". It takes only: verb, viewId, field, value, seed, walk, value...
- shows on screen: **no**, gap new. the tool call is refused, so there is nothing to show

**`add-aggregate`** Add a grouped summary table

- recorded: yes. 1 commit by user, with the reason; opt-in journal: analyze by user
- reaches the agent: yes. acts page: analyze by user; recent acts: analyze by user; selection changes: none; since: tables, relations, analyses, columns, time, paths moved
- the agent can do it: **no**, gap new. the call viz.dispatch analyze is refused: viz.dispatch does not take the argument "def". It takes only: verb, viewId, field, value, seed, walk, value...
- shows on screen: **no**, gap new. the tool call is refused, so there is nothing to show

**`propose-chart`** Propose a new chart

- recorded: yes. 2 commits by user, no reason; opt-in journal: commit by user
- reaches the agent: yes. acts page: commit+commit by user; recent acts: commit+commit by user; selection changes: none; since: fdr, time, paths, charts moved
- the agent can do it: yes. 1 call (viz.propose_chart) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 4 parts change: commit log, time bar, branch map, ledger; ledger says what was done

**`go-back`** Go back to an earlier step

- recorded: **no**, gap L3. path event switch, no who, no reason; the reason an agent's call gives is not kept; opt-in journal: seek by user, the only record that names who acted: a host opens it with openOrderedHistory
- reaches the agent: yes. acts page: seek by user; recent acts: seek by user; selection changes: unavailable before the gesture (unsupported-value); since: views, activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts named: products, grid (sizes: the row is gone, and the row held before lists them); row counts read: products 3, grid 3
- the agent can do it: yes. 1 call (viz.fork) ends in the person's state; no entry it added names who acted, as none of the person's does
- shows on screen: yes. the same 9 parts change: chart sizes, chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map, path pill; time bar, path pill say what was done

**`go-back-replaced`** Go back to a step whose data was replaced since

- recorded: **no**, gap L3. path event switch, no who, no reason; the reason an agent's call gives is not kept; opt-in journal: seek by user, the only record that names who acted: a host opens it with openOrderedHistory
- reaches the agent: yes. acts page: seek by user; recent acts: seek by user; selection changes: unavailable before the gesture (unsupported-value); since: views, activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts named: products, grid (sizes: the row is gone, and the row held before lists them); row counts not judged: products, grid (time.notJudged: sales replaced since)
- the agent can do it: yes. 1 call (viz.fork) ends in the person's state; no entry it added names who acted, as none of the person's does
- shows on screen: yes. the same 9 parts change: chart sizes, chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map, path pill; time bar, path pill say what was done

**`step-back`** Step back one

- recorded: **no**, gap L3. path event switch, no who, no reason; the reason an agent's call gives is not kept; opt-in journal: seek by user, the only record that names who acted: a host opens it with openOrderedHistory
- reaches the agent: yes. acts page: seek by user; recent acts: seek by user; selection changes: unavailable before the gesture (unsupported-value); since: views, activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts named: products, grid (sizes: the row is gone, and the row held before lists them); row counts read: products 3, grid 3
- the agent can do it: yes. 1 call (viz.dispatch fork) ends in the person's state; no entry it added names who acted, as none of the person's does
- shows on screen: yes. the same 9 parts change: chart sizes, chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map, path pill; time bar, path pill say what was done

**`go-forward`** Step forward one

- recorded: **no**, gap L3. path event switch, no who, no reason; the reason an agent's call gives is not kept; opt-in journal: seek by user, the only record that names who acted: a host opens it with openOrderedHistory
- reaches the agent: yes. acts page: seek by user; recent acts: seek by user; selection changes: unavailable (unsupported-value); since: views, activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts named: products, grid; row counts read: products 3, grid 2
- the agent can do it: yes. 1 call (viz.fork) ends in the person's state; no entry it added names who acted, as none of the person's does
- shows on screen: yes. the same 9 parts change: chart sizes, chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map, path pill; time bar, path pill say what was done

**`return-to-now`** Return to the latest step

- recorded: **no**, gap L3. path event switch, no who, no reason; the reason an agent's call gives is not kept; opt-in journal: seek by user, the only record that names who acted: a host opens it with openOrderedHistory
- reaches the agent: yes. acts page: seek by user; recent acts: seek by user; selection changes: unavailable (unsupported-value); since: views, activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts named: products, grid; row counts read: products 3, grid 2
- the agent can do it: yes. 1 call (viz.fork) ends in the person's state; no entry it added names who acted, as none of the person's does
- shows on screen: yes. the same 9 parts change: chart sizes, chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map, path pill; time bar, path pill say what was done

**`undo`** Undo one step

- recorded: yes. 1 commit by user, no reason; opt-in journal: clear by user
- reaches the agent: yes. acts page: clear by user; recent acts: clear by user; selection changes: unavailable before the gesture (unsupported-value); since: views, activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts named: products, grid (sizes: the row is gone, and the row held before lists them); row counts read: products 3, grid 3
- the agent can do it: **no**, gap new. 1 call (viz.dispatch filter) is accepted and does not leave what the person's gesture leaves in: commits (cause.revertOf); it also leaves clearedSelections (0 against 1)
- shows on screen: **no**, gap new. the tool calls do not reach the act, so they make nothing of it to show

**`bring-over`** Bring a step over from another path

- recorded: yes. 1 commit by user, no reason; opt-in journal: select by user
- reaches the agent: yes. acts page: select by user; recent acts: select by user; selection changes: unavailable before the gesture (unsupported-value); since: views, activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts named: grid; row counts read: grid 0
- the agent can do it: **no**, gap new. 1 call (viz.dispatch select) is accepted and does not leave what the person's gesture leaves in: commits (cause.replayedFrom)
- shows on screen: **no**, gap new. the tool calls do not reach the act, so they make nothing of it to show

**`bookmark`** Bookmark the current step

- recorded: **no**, gap L3. bookmark store: 1 entry by user, no reason; the reason an agent's call gives is not kept; opt-in journal: bookmark by user
- reaches the agent: yes. acts page: bookmark by user; recent acts: bookmark by user; selection changes: none; since: bookmarks, time moved
- the agent can do it: yes. 1 call (viz.bookmark) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 2 parts change: time bar, branch map; time bar says what was done

**`bookmark-rename`** Rename a bookmark

- recorded: yes. bookmark store: 1 entry by user, no reason; opt-in journal: bookmark by user
- reaches the agent: yes. acts page: bookmark by user; recent acts: bookmark by user; selection changes: none; since: bookmarks moved
- the agent can do it: **no**, gap new. 1 call (viz.bookmark) is accepted and does not leave what the person's gesture leaves in: bookmarks (name, editedBy, editedAt), time (bookmarks); it also leaves bookmarks (1 against 2)
- shows on screen: **no**, gap new. the tool calls do not reach the act, so they make nothing of it to show

**`bookmark-describe`** Write a bookmark's description

- recorded: yes. bookmark store: 1 entry by user, no reason; opt-in journal: bookmark by user
- reaches the agent: yes. acts page: bookmark by user; recent acts: bookmark by user; selection changes: none; since: bookmarks moved
- the agent can do it: **no**, gap new. no sequence of the port's tools reaches it: no tool writes a bookmark's description (viz.bookmark takes a label)
- shows on screen: **no**, gap new. no tool call to show

**`bookmark-forget`** Forget a bookmark

- recorded: **no**, gap L3. bookmark store: 1 entry gone, and nothing says who took it; opt-in journal: bookmark by user, the only record that names who acted: a host opens it with openOrderedHistory
- reaches the agent: yes. acts page: bookmark by user; recent acts: bookmark by user; selection changes: none; since: bookmarks, time moved; the default port alone does not tell it (since does not say first look); the opt-in acts page does
- the agent can do it: **no**, gap new. no sequence of the port's tools reaches it: no tool forgets a bookmark
- shows on screen: **no**, gap new. no tool call to show

**`new-path`** Start a named path from an earlier step

- recorded: **no**, gap L3. path event create, no who, no reason; opt-in journal: new-path by user, the only record that names who acted: a host opens it with openOrderedHistory
- reaches the agent: yes. acts page: new-path by user; recent acts: new-path by user; selection changes: unavailable before the gesture (unsupported-value); since: views, activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts named: products, grid (sizes: the row is gone, and the row held before lists them); row counts read: products 3, grid 3
- the agent can do it: yes. 1 call (viz.paths new) ends in the person's state; no entry it added names who acted, as none of the person's does
- shows on screen: yes. the same 9 parts change: chart sizes, chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map, path pill; path pill says what was done

**`switch-path`** Switch to another path

- recorded: **no**, gap L3. path event switch, no who, no reason; opt-in journal: switch-path by user, the only record that names who acted: a host opens it with openOrderedHistory
- reaches the agent: yes. acts page: switch-path by user; recent acts: switch-path by user; selection changes: unavailable (not-ancestor); since: views, activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts named: grid (products: the row is gone, and the row held before lists them); row counts read: grid 2
- the agent can do it: yes. 1 call (viz.paths switch) ends in the person's state; no entry it added names who acted, as none of the person's does
- shows on screen: yes. the same 9 parts change: chart sizes, chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map, path pill; path pill says what was done

**`rename-path`** Rename a path

- recorded: **no**, gap L3. path event rename, no who, no reason; opt-in journal: rename-path by user, the only record that names who acted: a host opens it with openOrderedHistory
- reaches the agent: yes. acts page: rename-path by user; recent acts: rename-path by user; selection changes: none; since: paths moved
- the agent can do it: yes. 1 call (viz.paths rename) ends in the person's state; no entry it added names who acted, as none of the person's does
- shows on screen: yes. the same 3 parts change: time bar, branch map, path pill; path pill says what was done

**`archive-path`** Archive a path

- recorded: yes. path event archive, with who, no reason; opt-in journal: archive by user
- reaches the agent: yes. acts page: archive by user; recent acts: archive by user; selection changes: none; since: paths moved
- the agent can do it: yes. 1 call (viz.paths archive) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 2 parts change: time bar, branch map; branch map says what was done

**`restore-path`** Restore an archived path

- recorded: yes. path event restore, with who, no reason; opt-in journal: restore by user
- reaches the agent: yes. acts page: restore by user; recent acts: restore by user; selection changes: none; since: paths moved
- the agent can do it: yes. 1 call (viz.paths restore) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 2 parts change: time bar, branch map; branch map says what was done

**`discard`** Discard everything after a step

- recorded: yes. path event create+archive+discard, with who, no reason; opt-in journal: discard by user
- reaches the agent: yes. acts page: discard by user; recent acts: discard by user; selection changes: unavailable before the gesture (unsupported-value); since: views, activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts named: products, grid (sizes: the row is gone, and the row held before lists them); row counts read: products 3, grid 3
- the agent can do it: yes. 1 call (viz.paths discard) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 8 parts change: chart sizes, chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map; time bar says what was done

**`adopt-path`** Adopt another path's steps into this one

- recorded: yes. 1 commit by user, no reason; opt-in journal: select by user
- reaches the agent: yes. acts page: select by user; recent acts: select by user; selection changes: unavailable before the gesture (unsupported-value); since: views, activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts named: grid; row counts read: grid 0
- the agent can do it: yes. 1 call (viz.paths adopt) ends in the person's state; every entry it added names agent
- shows on screen: yes. the same 7 parts change: chart sizes, chart regions, chart grid, selection chips, commit log, time bar, branch map; selection chips says what was done

**`save-selection`** Save the current selection under a name

- recorded: yes. saved-selection store: 1 entry by user, no reason; opt-in journal: nothing
- reaches the agent: yes. acts page: no new act; recent acts: no new act; selection changes: unavailable before the gesture (unsupported-value); since: saved moved
- the agent can do it: **no**, gap new. no sequence of the port's tools reaches it: no tool writes the saved-selection store
- shows on screen: **no**, gap new. no tool call to show

**`rename-saved`** Rename a saved selection

- recorded: yes. saved-selection store: 1 entry by user, no reason; opt-in journal: nothing
- reaches the agent: yes. acts page: no new act; recent acts: no new act; selection changes: unavailable before the gesture (unsupported-value); since: saved moved
- the agent can do it: **no**, gap new. no sequence of the port's tools reaches it: no tool writes the saved-selection store
- shows on screen: **no**, gap new. no tool call to show

**`apply-saved`** Apply a saved selection

- recorded: yes. 2 commits by user, with the reason; opt-in journal: select+filter by user
- reaches the agent: yes. acts page: select+filter by user; recent acts: filter+select by user; selection changes: unavailable before the gesture (unsupported-value); since: views, activeSelections, filters, clearedSelections, selectedRowCount, analyses, time, paths moved; linked charts named: products, grid; row counts read: products 3, grid 2
- the agent can do it: **no**, gap new. 2 calls (viz.dispatch select, viz.dispatch filter) are accepted and do not leave what the person's gesture leaves in: commits (correlationId)
- shows on screen: **no**, gap new. the tool calls do not reach the act, so they make nothing of it to show

**`forget-saved`** Forget a saved selection

- recorded: **no**, gap L3. saved-selection store: 1 entry gone, and nothing says who took it; opt-in journal: nothing
- reaches the agent: **no**, gap new. acts page: no new act; recent acts: no new act; selection changes: unavailable before the gesture (unsupported-value); since: saved moved; not told: big in the South
- the agent can do it: **no**, gap new. no sequence of the port's tools reaches it: no tool writes the saved-selection store
- shows on screen: **no**, gap new. no tool call to show

**`approve-agent-act`** Approve an act an agent asked for

- recorded: yes. 1 commit by agent, approved by user, with the reason; opt-in journal: select by agent
- reaches the agent: yes. acts page: select by agent; recent acts: select by agent; selection changes: 1; since: views, activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts named: sizes, products, grid; row counts read: sizes 3, products 3, grid 3; the default port alone does not tell it (since does not say "approvedBy":"user"); the opt-in acts page does
- the agent can do it: not applicable: a person's yes or no is the host's statement about that person, so the library keeps it out of every tool on purpose: it enters beside the act, through the host's own door on a held call (`VizPrepared.land`, `VizPrepared.decline`). Measured: no sequence of the port's tools reaches it: no tool takes an approval or a decline, and one named in a tool's arguments never reaches the record
- shows on screen: yes. onScreen shows the held act: the pointer waits at its place, the person is asked, nothing lands before the answer; then the press, 1 commit carrying the yes the person gave, {"by":"user","approver":"the analyst"}, and 8 parts change: chart sizes, chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map

**`decline-agent-act`** Decline an act an agent asked for

- recorded: yes. gap declined, by user, with the reason; opt-in journal: refused by agent
- reaches the agent: yes. acts page: refused by agent; recent acts: refused by agent; selection changes: none; since: gaps moved; the default port alone does not tell it (since does not say "declinedBy":"user", not the South); the opt-in acts page does
- the agent can do it: not applicable: a person's yes or no is the host's statement about that person, so the library keeps it out of every tool on purpose: it enters beside the act, through the host's own door on a held call (`VizPrepared.land`, `VizPrepared.decline`). Measured: no sequence of the port's tools reaches it: no tool takes an approval or a decline, and one named in a tool's arguments never reaches the record
- shows on screen: yes. onScreen shows the held act: the pointer waits at its place, the person is asked, nothing lands before the answer; then no press, the pointer says it was declined, nothing lands, and 1 parts change: gaps

## Where the rows come from

| registry | where it is | members | in a row | not an act | not measured |
|---|---|---|---|---|---|
| store: the screen store's doors: what a panel or a chart can ask of the session for a person | `ui/src/adapter/session/contract.ts · interface SessionView` | 43 | 38 | 5 | 0 |
| session: the session's own doors | `src/session/contract.ts · interface InteractionSession` | 60 | 21 | 39 | 0 |
| callback: what a renderer can say to its host | `ui/src/contract/protocol/handshake.ts · interface RendererCallbacks` | 5 | 5 | 0 | 0 |
| emission: the kinds of selection a renderer can emit | `ui/src/contract/protocol/capabilities.ts · type EmissionKind` | 5 | 5 | 0 | 0 |
| prop: the handler props of every component | `ui/src/**/*.{ts,tsx} · every `on…` prop of every component, and of every interface declared in a .tsx or props.ts file, read by the TypeScript checker` | 142 | 104 | 30 | 8 |
| tool: the agent's tools | `vizfootprint/agent · vizToolDescriptors({ selectionHistory: true }) and openRecentActs(...).descriptor()` | 11 | 6 | 5 | 0 |
| enum: every closed list in a tool's input schema (the verbs, the path actions, the link kinds and responses, ...) | `the same descriptors · every `enum` of every tool's inputSchema` | 44 | 34 | 3 | 7 |
| act: the kinds of act the ordered journal names | `vizfootprint/session · ORDERED_ACT_KINDS` | 20 | 19 | 1 | 0 |

Rows with no registry member filed under them (see "Parts with no registry"): `vertical-drag`, `legend-click`, `reencode-after-many`, `link-words`, `uncheck-number`, `go-back-replaced`, `approve-agent-act`, `decline-agent-act`.

### Registry members that are not an act

- A hit reports which point or interval the person inspected. Selecting a point uses the separate onSelect callback: `prop.XYPlotProps.onHit`
- moving the map sketch updates a draft. The selection stays unchanged until the person chooses Apply filter and the host accepts the request: `prop.SketchProps.onChange`
- the slider reports a temporary period as the thumb moves, with no change to the session until confirmation: `prop.DataTimeProps.onPreview`
- a listener observes changes after an act. Subscribing leaves the session and its history unchanged: `session.onSessionChange`
- a read: it answers and changes nothing: `store.getState`, `store.subscribe`, `store.refresh`, `store.compare`, `store.dispose`, `session.log`, `session.id`, `session.revision`, `session.defaultTable`, `session.defaultActor`, `session.head`, `session.cursor`, `session.branches`, `session.paths`, `session.compare`, `session.charts`, `session.hasAnalysis`, `session.analysisDeclaredBy`, `session.analysisIds`, `session.why`, `session.commits`, `session.gaps`, `session.gapLedger`, `session.ledger`, `session.bookmarkViews`, `session.selectedRows`, `session.clausesFor`, `session.viewQuery`, `session.findInView`, `session.tablesAt`, `session.saved`, `session.savedRows`, `session.rowsAt`, `session.bookmarks`, `session.viewEncodings`, `session.overview`, `session.countMark`, `session.countRows`, `tool.viz.whats_here`, `tool.viz.why`, `tool.viz.compare`, `tool.viz.selection_changes`, `tool.viz.recent_acts`, `viz.paths.action.list`, `viz.selection_changes.mode.changes`, `viz.selection_changes.mode.rebaseline`, `prop.CompareModalProps.onCompare`, `prop.BranchMapProps.onCompare`
- a host's set-up, made before anybody acts: restoring what was stored, declaring an analysis in code, telling the session a chart is on the screen: `session.replay`, `session.restoreSaved`, `session.restoreBookmarks`, `session.registerAnalysis`, `session.mountView`
- it opens, closes or folds a surface of the screen and touches neither the data, a selection, a chart nor the record: `prop.AdoptToastProps.onDismiss`, `prop.BranchPillProps.onClick`, `prop.CompareModalProps.onClose`, `prop.DiscardModalProps.onClose`, `prop.ForkToastProps.onOpenPaths`, `prop.PathsModalProps.onClose`, `prop.EncodingPickerProps.onClose`, `prop.EditorDrawerProps.onClose`, `prop.CockpitChart.onEdit`, `prop.CockpitMenuItem.onSelect`, `prop.CockpitAside.onClose`, `prop.VizModalProps.onClose`, `prop.VizPanelProps.onToggle`, `prop.AxisLabelProps.onOpen`, `prop.HeaderCellProps.onMenu`, `prop.BookmarkModalProps.onClose`, `prop.MenuItem.onPick`
- a mode of the screen the host keeps (presenting or not, read-only, a slide show and its place): the session moves only through the going back the host makes for it, which is the row go-back: `prop.TimeTravelBarProps.onPresent`, `prop.TimeTravelBarProps.onStopPresenting`, `prop.StorySlidesProps.onIndexChange`, `prop.CockpitSlideshow.onPrev`, `prop.CockpitSlideshow.onNext`, `prop.CockpitSlideshow.onExit`
- nothing was landed: a new note cancelled before its first save, and a cell edit the sheet refuses: `prop.NoteCellProps.onDiscard`, `prop.SheetRowProps.onRefuseEdit`
- what the journal writes when an act is refused: a refusal is the absence of the act, and no row is about failing. A person's no on an agent's act is written with the same kind, and the row `decline-agent-act` measures it: `act.refused`

### Registry members that are an act this table does not measure yet

- Composed marks request a record key or a clear. To measure a session change, bind the key to a fixture field and dispatch the accepted selection: `prop.LayerProps.onSelect`
- A dense plot reports record IDs and a snapshot version. To measure a session change, validate the version in a live fixture and dispatch a match on the accepted IDs: `prop.VizDenseProps.onPick`
- An infographic requests a record key or a clear. The host chooses whether to change a session. To measure that choice, map the record key to a field in the fixture and dispatch the accepted change: `prop.ObservationProps.onSelect`
- A candlestick asks its host to select or clear a period. The host decides whether to commit it. To measure a session change, bind the fixture to a period field and dispatch the accepted request: `prop.VizCandlestickProps.onSelect`, `prop.CandleGlyphProps.onSelect`
- Apply filter sends a spatial request to the host. To measure it, give the fixture an authorized map layer and a row that follows the request through spatialKeySelection and view.emit: `prop.SpatialBrushProps.onApply`
- refreshing the data is a door of the dashboard, not of a session or a tool, and the fixture holds fixed rows in memory, which a refresh reads back unchanged. To measure: a world whose table has a source that changes, and one row: `prop.SourcesProps.onRefresh`, `prop.TableRow.onRefresh`
- what a linked chart does when its source clears, and taking a link edit back, are settings of the row link-edit, which is measured once, setting a response. To measure: one row for each value: `viz.dispatch.onClear.leave`, `viz.dispatch.onClear.showAll`, `viz.dispatch.onClear.excludeAll`, `viz.dispatch.response.null`
- the other direction and the other place for missing values are settings of the row view-sort, which is measured once, sorting highest first with missing values last. To measure: one row for each value: `viz.dispatch.sort.dir.asc`, `viz.dispatch.sort.absent.first`
- the generic door's bookmark verb is a second way to the act the row bookmark makes through viz.bookmark. To measure: a second agent call in that row: `viz.dispatch.verb.bookmark`

<!-- loop-table:end -->

## Parts with no registry

The rows come from eight registries in the code, read when the test runs. A member the code gains has no home in `doors.ts`, and the test fails until it has one.

One part has no registry: what a component does with a pointer and tells nobody. A handler that ends in the component's own state adds no handler prop and no callback, so no registry sees it. The rule those rows were found by:

1. List every DOM handler in every component file of `ui/src` (`onClick`, `onPointerDown` and the like).
2. Read each one that does not end in a handler prop or a renderer callback.
3. Keep a row for each gesture that changes what a chart shows. The table-sort row began here and now maps to the header callback in the registry.
4. The vertical-drag row opts the scatter into y brushing and compares its emitted range with the agent’s filter. The default scatter still brushes x.
5. No row for looking without changing: finding text in the sheet, scrolling, the workbook's tabs, pointing at a node of the node-link chart.

One more row has no registry member of its own: `reencode-after-many`. It is the row `reencode` made again after a multi-select, kept because its evidence line pins that the acts page and `viz.selection_changes` stay unavailable for every act that comes after one value they cannot carry.

Two more rows have no registry member: `approve-agent-act` and `decline-agent-act`. A person's yes or no on an act an agent asked for goes through the host's own door on a held call (`VizPrepared.land` with an approval, `VizPrepared.decline`). That door is not a session method, a tool or a component prop, so no registry lists it. Their `the agent can do it` cells are `not applicable` by law, and nothing is compared for them, so `compare.ts · AGENT_ONLY` does not name `approval`. Their `shows on screen` cells are `no`: the screen does not draw an approval or a decline yet.

This part can go stale. A new gesture kept inside a component adds no member to any registry, and this test will not see it. The smallest change that would close that: a rule in `ui/src` that every pointer handler ends in a handler prop or a callback, held by a test there.

## Not measured

- **The browser.** The screen is jsdom, not a browser. A layout that depends on measured sizes is not drawn. The Sheet's grid needs a measured viewport, so the `sheet arrangement` part of the screen is the four readers the Sheet draws from, not the grid.
- **The node-link chart.** The row `select-neighbourhood` runs in a second world with a node-link chart. That chart is a stack of two layers, which this screen does not draw. Its `shows on screen` cell compares the panels only.
- **The journal's other receivers.** The acts page is read through the ordinary reader. The enrolled receivers for the journal's other formats (match, link, undo, value omission) need a host that keeps an inbox and custody of its own. They are not opened here, so an evidence line that says `acts page: unavailable (unsupported-value)` is about the ordinary reader.
- **One form per row.** A row is measured in one form. `describe` writes a caption, not the four other slots. `brush` drags a closed range. `select-neighbourhood` takes the default walk. Removing words, an open-ended range and the other walks are not run.
- **The neighbours of a node-link pick in the chart itself.** The panels say "flu and its 1 neighbour" and never name it, which is the `select-neighbourhood` screen cell's `no`. The chart that might show which one is not drawn here.
- **What the linked table does with `navigate` and `mirror`.** The declared link's target is the table chart, and it draws nothing different under those two responses. The `linked-navigate` and `linked-mirror` screen cells hold the drag's own facts (its chip), not the target's response.
- **A polled host.** The agent's screen is drawn after the host re-reads the session. A host that polls a server sees the act on its next poll, which is not timed here.
- The registry members listed above under "an act this table does not measure yet".

## Why the test lives in `test/`

`test/` holds the tests that need more than the library on its own (`test/README.md` calls them consumer integrations). This one needs the library (`src/`), the agent's port and the UI package (`ui/src`) in one run, so it belongs to neither package. The root test command runs it. Its helpers are not under `src/` or `ui/src`, so they are not shipped and not counted by the coverage gate. It has its own `tsconfig.json`, which `npm run typecheck` runs, because it needs JSX and the DOM types the rest of `test/` does not.

## Files

| file | one job |
|---|---|
| `table.ts` | the table: the rows and their cells. The one owner |
| `doors.ts` | where each registry member belongs: a row, or a reason |
| `registries.ts` | reads the registries out of the code |
| `registries.test.ts`, `fixtures/` | the prop reader, read against one small component of each form a component is written in |
| `acts.ts`, `actsOnCharts.ts`, `actsOnWords.ts`, `actsOnHistory.ts`, `actsOnApprovals.ts`, `hand.ts` | how each row is performed, by the person and by the agent |
| `world.ts` | one world: session, screen store, agent port |
| `screen.tsx` | the screen, from real components |
| `judge.ts` | the four rules, and who acted |
| `compare.ts`, `compare.test.ts` | the one standard of the agent column: two records compared whole, who and when by presence, `AGENT_ONLY`; read against four small records |
| `measure.ts` | one row measured: two worlds, one gesture, the agent's tool calls |
| `readme.ts` | prints the table for this file |
| `loopTable.test.tsx` | the test |

## Changing a cell

1. Change the cell in `table.ts`.
2. Run `UPDATE_LOOP_TABLE=1 npx vitest run test/loop-table` to print this file again.
3. Run `npx vitest run test/loop-table`.

A new member in a registry: add it to a row in `doors.ts`, or add a row to `table.ts` and its performance to `acts.ts`, or give the reason it is not an act. Name it in full: `doors.ts` has no wildcard, so a value added to a list later cannot slip in under one.
