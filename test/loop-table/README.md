# The loop table

The library promises a closed loop. A person does something on the screen and it is recorded. An agent can read that it happened. The agent can do the same thing through a tool. What the agent did shows on the screen.

This folder says for which gestures each of the four holds today, and holds that answer with a test. It measures and pins. It fixes nothing: a gap stays in the table as a `no`, and the test asserts that it is still a gap.

## How to read the table

One row is one gesture a person can make, or one act a door or a tool can perform. Each row has four cells.

| column | the cell is `yes` when |
|---|---|
| recorded | the gesture adds an entry to the record every session keeps with no set-up by the host (the commit log, the bookmark store, the saved-selection store, the path events), the entry names the person, and it keeps the reason whenever a door for the act is handed one. That holds for the agent's door too: when the agent's tool call for the same act is handed a reason and the agent's session keeps it nowhere, the cell is `no`. |
| reaches the agent | one of the agent's four reading ports has news after the gesture, every fact the row lists is in that news, and every chart the gesture reached through a link is named in it. The ports are `viz.whats_here` with `since`, the acts page (`viz.whats_here` with `of: ['acts']`), `viz.recent_acts` and `viz.selection_changes`. |
| the agent can do it | a tool call is accepted and leaves the agent's session in the state the person's gesture left the person's session in: the session's overview and its commits, without who acted and when. |
| shows on screen | the gesture changes at least one part of the person's screen, and after the agent's call and the host's re-read every part of the agent's screen is the same as the person's, who acted aside. |

A cell is one of three things, each with the one line of evidence the measurement gave.

- `yes`: the fact holds.
- `no`: a known gap. The tag says which card owns it: `L2` (linked interactions reach the record), `L3` (missing acts), `L4` (an agent can list chart kinds and options), or `new` (no card yet).
- `not applicable`: the fact does not hold and that is not a gap. The cell gives the reason. The measurement still has to say no.

The test fails when a `yes` breaks. It also fails when a `no` is closed, so the person who closes a gap has to come here and change the cell. The pattern has a known name: a characterisation test with strict expected failures (what pytest calls `xfail(strict=True)`).

No cell carries `L4`. The table asks whether an agent can do an act. It does not ask whether an agent can find out which acts and which chart kinds exist.

## What is run

Every cell is measured by running the real thing. Nothing is decided by reading code.

- **The world** (`world.ts`). `buildDashboard(...).createSession()`, the person's screen store over it acting as `user`, and `vizAsTools` over it acting as `agent`. The host opens the ordered journal and gives the agent every permission its reading ports take. The data is six sales rows. There are four charts: a scatter plot (`sizes`), a bar chart (`regions`), a table (`products`) and a heat map (`grid`). One link is declared, from `sizes` to `products`.
- **The screen** (`screen.tsx`). Real components of `ui/src`, mounted in jsdom. A chart goes the whole way: `session.viewQuery`, `viewFrameFor`, `selectionForView`, `bindRenderer(...).update(state)`. Each chart is mounted once and stays mounted through the act, as on a person's screen, so what a chart keeps for itself is on the picture. The panels are the real components rendered from the store's state.
- **A row** (`measure.ts`). Two worlds start the same. In the first the person makes the gesture. In the second the agent makes a tool call. The four cells are read from the two.
- **The gesture** (`acts.ts`). The person acts through the real thing nearest the hand: a pointer event on a mounted chart where the gesture is one, the screen store where a panel calls it, the session door where the store has none.

Three things the measurement leaves out on purpose, so that they are not mistaken for answers:

- The record a host may open in addition (the ordered journal) does not make a `recorded` cell `yes`. What it holds is in the evidence line.
- The static `links` part of `viz.whats_here` lists every edge of the dashboard. It does not move when a person acts, so it is not news. `viz.why` asked about one chart names the commit that reaches it. That is a question per chart the agent has to know to ask. The evidence line says how many linked charts it answers for. Neither makes a `reaches the agent` cell `yes`.
- "Who acted aside" on the screen means: the words `agent`, `user`, `human` and `the analyst` (the screen's name for an agent author), and the tag a note carries only when an agent wrote it.

<!-- loop-table:start (printed from table.ts by readme.ts: do not edit by hand) -->

## The table: 59 rows

| | yes | no | not applicable |
|---|---|---|---|
| recorded | 42 | 16 | 1 |
| reaches the agent | 28 | 30 | 1 |
| the agent can do it | 39 | 18 | 2 |
| shows on screen | 38 | 2 | 19 |

Gaps by card: L2 23, L3 23, L4 0, new 20.

| row | what a person does | recorded | reaches the agent | the agent can do it | shows on screen |
|---|---|---|---|---|---|
| `select` | Click one mark (a bar) | yes | **no** (L2) | yes | yes |
| `select-many` | Shift-click a second mark | yes | **no** (L2) | yes | yes |
| `exclude` | Flip a selection to "all but these" | yes | **no** (L2) | yes | yes |
| `brush` | Drag across a scatter plot (a range on x) | yes | **no** (L2) | yes | **no** (new) |
| `select-cell` | Click a heat-map cell | yes | **no** (L2) | yes | yes |
| `select-neighbourhood` | Pick a node and its neighbours in a node-link chart | yes | yes | yes | yes |
| `clear` | Clear one chart's selection | yes | **no** (L2) | yes | yes |
| `clear-all` | Clear every selection | yes | **no** (L2) | yes | yes |
| `vertical-drag` | Drag down a scatter plot (a range on y) | **no** (L3) | **no** (L3) | **no** (L3) | not applicable |
| `zoom-pan` | Zoom or pan, asked of the chart | **no** (L3) | **no** (L3) | **no** (L3) | not applicable |
| `zoom-pan-host` | Zoom or pan, asked of the store by a host with its own zoom control | **no** (L3) | **no** (L3) | **no** (L3) | **no** (L3) |
| `legend-click` | Click a legend entry | **no** (L3) | **no** (L3) | **no** (L3) | not applicable |
| `table-sort` | Click a column header of the table chart | **no** (L3) | **no** (L3) | **no** (L3) | not applicable |
| `hover` | Point at a mark | not applicable | not applicable | not applicable | not applicable |
| `export-rows` | Export the selected rows as files | **no** (new) | **no** (new) | not applicable | not applicable |
| `sheet-sort` | Sort the sheet by a column | yes | yes | yes | yes |
| `sheet-arrange` | Hide, reorder or freeze sheet columns | yes | yes | yes | yes |
| `layout` | Rearrange the dashboard | yes | yes | yes | yes |
| `linked-filter` | Drag on a chart whose link makes another chart filter | yes | **no** (L2) | yes | yes |
| `linked-highlight` | Drag on a chart whose link makes another chart highlight | yes | **no** (L2) | yes | yes |
| `linked-navigate` | Drag on a chart whose link makes another chart move its view | yes | **no** (L2) | yes | yes |
| `linked-mirror` | Drag on a chart whose link makes another chart mirror the range | yes | **no** (L2) | yes | yes |
| `linked-none` | Drag on a chart whose link to another chart is turned off | yes | **no** (L2) | yes | yes |
| `linked-follow` | Rebind an axis on a chart that another chart follows | yes | yes | yes | yes |
| `reencode` | Put another column on an axis | yes | yes | yes | yes |
| `reencode-after-many` | Put another column on an axis, after an earlier multi-select | yes | yes | yes | yes |
| `reencode-several` | Rebind several axes in one act | yes | yes | yes | yes |
| `link-edit` | Change what one chart's selection does to another | yes | yes | yes | yes |
| `describe` | Write a chart's words | yes | yes | yes | yes |
| `propose-words` | Propose words for a chart, for someone to accept | yes | yes | yes | yes |
| `accept-proposal` | Accept proposed words | yes | yes | **no** (new) | not applicable |
| `decline-proposal` | Decline proposed words, with a reason | yes | yes | **no** (new) | not applicable |
| `note` | Write a note on the dashboard | yes | yes | yes | yes |
| `annotate` | Leave an annotation on a chart | yes | yes | yes | yes |
| `analyze` | Run a declared analysis | yes | yes | yes | yes |
| `add-column` | Add a computed column | yes | yes | **no** (new) | not applicable |
| `add-aggregate` | Add a grouped summary table | yes | yes | **no** (new) | not applicable |
| `propose-chart` | Propose a new chart | yes | yes | yes | yes |
| `go-back` | Go back to an earlier step | **no** (L3) | **no** (L2) | yes | yes |
| `step-back` | Step back one | **no** (L3) | **no** (L2) | yes | yes |
| `go-forward` | Step forward one | **no** (L3) | **no** (L2) | yes | yes |
| `return-to-now` | Return to the latest step | **no** (L3) | **no** (L2) | yes | yes |
| `undo` | Undo one step | yes | **no** (L2) | **no** (new) | not applicable |
| `bring-over` | Bring a step over from another path | yes | **no** (L2) | **no** (new) | not applicable |
| `bookmark` | Bookmark the current step | **no** (L3) | yes | yes | yes |
| `bookmark-rename` | Rename a bookmark | yes | yes | **no** (new) | not applicable |
| `bookmark-describe` | Write a bookmark's description | yes | yes | **no** (new) | not applicable |
| `bookmark-forget` | Forget a bookmark | **no** (L3) | yes | **no** (new) | not applicable |
| `new-path` | Start a named path from an earlier step | **no** (new) | **no** (L2) | yes | yes |
| `switch-path` | Switch to another path | **no** (new) | **no** (L2) | yes | yes |
| `rename-path` | Rename a path | **no** (L3) | yes | yes | yes |
| `archive-path` | Archive a path | yes | yes | yes | yes |
| `restore-path` | Restore an archived path | yes | yes | yes | yes |
| `discard` | Discard everything after a step | yes | **no** (L2) | yes | yes |
| `adopt-path` | Adopt another path's steps into this one | yes | **no** (L2) | yes | yes |
| `save-selection` | Save the current selection under a name | yes | yes | **no** (new) | not applicable |
| `rename-saved` | Rename a saved selection | yes | yes | **no** (new) | not applicable |
| `apply-saved` | Apply a saved selection | yes | **no** (L2) | **no** (new) | not applicable |
| `forget-saved` | Forget a saved selection | **no** (new) | **no** (new) | **no** (new) | not applicable |

## The evidence, cell by cell

**`select`** Click one mark (a bar)

- recorded: yes. 1 commit by user, with the reason; opt-in journal: select by user
- reaches the agent: **no**, gap L2. acts page: select by user; recent acts: select by user; selection changes: 1; since: activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts not named: sizes (filter), products (filter), grid (filter); viz.why, asked chart by chart, names a reaching commit for 3 of 3
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 8 parts change: chart sizes, chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map

**`select-many`** Shift-click a second mark

- recorded: yes. 1 commit by user, with the reason; opt-in journal: select by user
- reaches the agent: **no**, gap L2. acts page: unavailable (unsupported-value); recent acts: select by user; selection changes: unavailable (unsupported-value); since: activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts not named: sizes (filter), products (filter), grid (filter); viz.why, asked chart by chart, names a reaching commit for 3 of 3
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 8 parts change: chart sizes, chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map

**`exclude`** Flip a selection to "all but these"

- recorded: yes. 1 commit by user, with the reason; opt-in journal: select by user
- reaches the agent: **no**, gap L2. acts page: unavailable (unsupported-value); recent acts: select by user; selection changes: unavailable (unsupported-value); since: activeSelections, filters, time, paths moved; linked charts not named: sizes (filter), products (filter), grid (filter); viz.why, asked chart by chart, names a reaching commit for 3 of 3
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 8 parts change: chart sizes, chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map

**`brush`** Drag across a scatter plot (a range on x)

- recorded: yes. 1 commit by user, with the reason; opt-in journal: filter by user
- reaches the agent: **no**, gap L2. acts page: filter by user; recent acts: filter by user; selection changes: unavailable (unsupported-value); since: activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts not named: regions (filter), products (highlight), grid (filter); viz.why, asked chart by chart, names a reaching commit for 3 of 3
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: **no**, gap new. after the agent's call the screen differs from the person's in: chart sizes

**`select-cell`** Click a heat-map cell

- recorded: yes. 1 commit by user, with the reason; opt-in journal: select by user
- reaches the agent: **no**, gap L2. acts page: unavailable (unsupported-value); recent acts: select by user; selection changes: unavailable (unsupported-value); since: activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts not named: sizes (filter), regions (filter), products (filter); viz.why, asked chart by chart, names a reaching commit for 3 of 3
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 8 parts change: chart sizes, chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map

**`select-neighbourhood`** Pick a node and its neighbours in a node-link chart

- recorded: yes. 1 commit by user, with the reason; opt-in journal: select by user
- reaches the agent: yes. acts page: unavailable (unsupported-value); recent acts: select by user; selection changes: unavailable (unsupported-value); since: activeSelections, filters, time, paths moved
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 4 parts change: selection chips, commit log, time bar, branch map

**`clear`** Clear one chart's selection

- recorded: yes. 1 commit by user, with the reason; opt-in journal: clear by user
- reaches the agent: **no**, gap L2. acts page: clear by user; recent acts: clear by user; selection changes: 1; since: activeSelections, filters, clearedSelections, selectedRowCount, analyses, time, paths moved; linked charts not named: sizes (cleared), products (cleared), grid (cleared); viz.why, asked chart by chart, names a reaching commit for 0 of 3
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 8 parts change: chart sizes, chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map

**`clear-all`** Clear every selection

- recorded: yes. 2 commits by user, with the reason; opt-in journal: clear by user
- reaches the agent: **no**, gap L2. acts page: clear+clear by user; recent acts: clear+clear by user; selection changes: unavailable before the gesture (unsupported-value); since: activeSelections, filters, clearedSelections, selectedRowCount, analyses, time, paths moved; linked charts not named: products (cleared), grid (cleared); viz.why, asked chart by chart, names a reaching commit for 0 of 2
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 8 parts change: chart sizes, chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map

**`vertical-drag`** Drag down a scatter plot (a range on y)

- recorded: **no**, gap L3. 1 commit by user, with the reason; the entry does not hold: "price"; opt-in journal: clear by user
- reaches the agent: **no**, gap L3. acts page: clear by user; recent acts: clear by user; selection changes: unavailable (unsupported-value); since: time, paths moved; not told: "price"
- the agent can do it: **no**, gap L3. no tool performs it
- shows on screen: not applicable: no tool performs the act, so an agent has made nothing to show. Measured: no tool call to show; a drag down the plot is read as a click: it emits interval null

**`zoom-pan`** Zoom or pan, asked of the chart

- recorded: **no**, gap L3. nothing in the log, the stores or the path events; opt-in journal: nothing
- reaches the agent: **no**, gap L3. acts page: no new act; recent acts: no new act; selection changes: none; since: nothing moved; not told: [10,20]
- the agent can do it: **no**, gap L3. no tool performs it
- shows on screen: not applicable: no tool performs the act, so an agent has made nothing to show. Measured: no tool call to show; the chart refuses to zoom (navigate-unsupported)

**`zoom-pan-host`** Zoom or pan, asked of the store by a host with its own zoom control

- recorded: **no**, gap L3. nothing in the log, the stores or the path events; the reason an agent's call gives is not kept; opt-in journal: nothing
- reaches the agent: **no**, gap L3. acts page: no new act; recent acts: no new act; selection changes: none; since: currentView moved; not told: [10,20]
- the agent can do it: **no**, gap L3. the tool call is accepted and matches the person's state, which does not hold [10,20] either
- shows on screen: **no**, gap L3. the part the gesture is about does not change: chart sizes (changed: time bar)

**`legend-click`** Click a legend entry

- recorded: **no**, gap L3. nothing in the log, the stores or the path events; opt-in journal: nothing
- reaches the agent: **no**, gap L3. acts page: no new act; recent acts: no new act; selection changes: none; since: nothing moved; not told: legend
- the agent can do it: **no**, gap L3. no tool performs it
- shows on screen: not applicable: no tool performs the act, so an agent has made nothing to show. Measured: no tool call to show; a click on the legend: it emits nothing, and the chart does not change

**`table-sort`** Click a column header of the table chart

- recorded: **no**, gap L3. nothing in the log, the stores or the path events; opt-in journal: nothing
- reaches the agent: **no**, gap L3. acts page: no new act; recent acts: no new act; selection changes: none; since: nothing moved; not told: "units", sort
- the agent can do it: **no**, gap L3. no tool performs it
- shows on screen: not applicable: no tool performs the act, so an agent has made nothing to show. Measured: no tool call to show; a click on the units header: it emits nothing, and the table re-orders its rows

**`hover`** Point at a mark

- recorded: not applicable: the renderer contract keeps pointing out of the record on purpose (`RendererCallbacks.hover`: it "never reaches the trace"). Measured: nothing in the log, the stores or the path events; opt-in journal: nothing
- reaches the agent: not applicable: the renderer contract keeps pointing out of the record on purpose (`RendererCallbacks.hover`: it "never reaches the trace"). Measured: acts page: no new act; recent acts: no new act; selection changes: none; since: nothing moved; not told: hover
- the agent can do it: not applicable: the renderer contract keeps pointing out of the record on purpose (`RendererCallbacks.hover`: it "never reaches the trace"). Measured: no tool performs it
- shows on screen: not applicable: the renderer contract keeps pointing out of the record on purpose (`RendererCallbacks.hover`: it "never reaches the trace"). Measured: no tool call to show; a pointer over a mark: the chart calls hover 0 times and it emits nothing

**`export-rows`** Export the selected rows as files

- recorded: **no**, gap new. nothing in the log, the stores or the path events; opt-in journal: nothing
- reaches the agent: **no**, gap new. acts page: no new act; recent acts: no new act; selection changes: none; since: nothing moved; not told: export
- the agent can do it: not applicable: an export changes neither the session nor the screen, so there is no state and no picture for a tool call to match. Measured: no tool performs it
- shows on screen: not applicable: an export changes neither the session nor the screen, so there is no state and no picture for a tool call to match. Measured: no tool call to show; the export hands over 2 files

**`sheet-sort`** Sort the sheet by a column

- recorded: yes. 1 commit by user, with the reason; opt-in journal: navigate by user
- reaches the agent: yes. acts page: navigate by user; recent acts: navigate by user; selection changes: none; since: layouts, time, paths moved
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 4 parts change: commit log, time bar, branch map, sheet arrangement

**`sheet-arrange`** Hide, reorder or freeze sheet columns

- recorded: yes. 1 commit by user, with the reason; opt-in journal: navigate by user
- reaches the agent: yes. acts page: navigate by user; recent acts: navigate by user; selection changes: none; since: layouts, time, paths moved
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 4 parts change: commit log, time bar, branch map, sheet arrangement

**`layout`** Rearrange the dashboard

- recorded: yes. 1 commit by user, with the reason; opt-in journal: navigate by user
- reaches the agent: yes. acts page: navigate by user; recent acts: navigate by user; selection changes: none; since: layouts, time, paths moved
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 4 parts change: commit log, time bar, branch map, layout

**`linked-filter`** Drag on a chart whose link makes another chart filter

- recorded: yes. 1 commit by user, with the reason; opt-in journal: filter by user
- reaches the agent: **no**, gap L2. acts page: filter by user; recent acts: filter by user; selection changes: unavailable (unsupported-value); since: activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts not named: regions (filter), products (filter), grid (filter); viz.why, asked chart by chart, names a reaching commit for 3 of 3
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 7 parts change: chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map

**`linked-highlight`** Drag on a chart whose link makes another chart highlight

- recorded: yes. 1 commit by user, with the reason; opt-in journal: filter by user
- reaches the agent: **no**, gap L2. acts page: filter by user; recent acts: filter by user; selection changes: unavailable (unsupported-value); since: activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts not named: regions (filter), products (highlight), grid (filter); viz.why, asked chart by chart, names a reaching commit for 3 of 3
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 7 parts change: chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map

**`linked-navigate`** Drag on a chart whose link makes another chart move its view

- recorded: yes. 1 commit by user, with the reason; opt-in journal: filter by user
- reaches the agent: **no**, gap L2. acts page: filter by user; recent acts: filter by user; selection changes: unavailable (unsupported-value); since: activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts not named: regions (filter), products (navigate), grid (filter); viz.why, asked chart by chart, names a reaching commit for 3 of 3
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 6 parts change: chart regions, chart grid, selection chips, commit log, time bar, branch map

**`linked-mirror`** Drag on a chart whose link makes another chart mirror the range

- recorded: yes. 1 commit by user, with the reason; opt-in journal: filter by user
- reaches the agent: **no**, gap L2. acts page: filter by user; recent acts: filter by user; selection changes: unavailable (unsupported-value); since: activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts not named: regions (filter), products (mirror), grid (filter); viz.why, asked chart by chart, names a reaching commit for 3 of 3
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 6 parts change: chart regions, chart grid, selection chips, commit log, time bar, branch map

**`linked-none`** Drag on a chart whose link to another chart is turned off

- recorded: yes. 1 commit by user, with the reason; opt-in journal: filter by user
- reaches the agent: **no**, gap L2. acts page: filter by user; recent acts: filter by user; selection changes: unavailable (unsupported-value); since: activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts not named: regions (filter), grid (filter); viz.why, asked chart by chart, names a reaching commit for 2 of 2
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 6 parts change: chart regions, chart grid, selection chips, commit log, time bar, branch map

**`linked-follow`** Rebind an axis on a chart that another chart follows

- recorded: yes. 1 commit by user, with the reason; opt-in journal: reencode by user
- reaches the agent: yes. acts page: reencode by user; recent acts: reencode by user; selection changes: none; since: views, encodings, effectiveEncodings, time, paths moved
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 5 parts change: chart sizes, commit log, time bar, branch map, editor of grid

**`reencode`** Put another column on an axis

- recorded: yes. 1 commit by user, with the reason; opt-in journal: reencode by user
- reaches the agent: yes. acts page: reencode by user; recent acts: reencode by user; selection changes: none; since: views, encodings, effectiveEncodings, time, paths moved
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 4 parts change: chart sizes, commit log, time bar, branch map

**`reencode-after-many`** Put another column on an axis, after an earlier multi-select

- recorded: yes. 1 commit by user, with the reason; opt-in journal: reencode by user
- reaches the agent: yes. acts page: unavailable (unsupported-value); recent acts: reencode by user; selection changes: unavailable before the gesture (unsupported-value); since: views, encodings, effectiveEncodings, time, paths moved
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 4 parts change: chart sizes, commit log, time bar, branch map

**`reencode-several`** Rebind several axes in one act

- recorded: yes. 1 commit by user, with the reason; opt-in journal: reencode by user
- reaches the agent: yes. acts page: unavailable (unsupported-value); recent acts: reencode by user; selection changes: none; since: views, encodings, effectiveEncodings, time, paths moved
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 4 parts change: chart sizes, commit log, time bar, branch map

**`link-edit`** Change what one chart's selection does to another

- recorded: yes. 1 commit by user, with the reason; opt-in journal: link by user
- reaches the agent: yes. acts page: unavailable (unsupported-value); recent acts: link by user; selection changes: none; since: links, time, paths moved
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 6 parts change: commit log, time bar, branch map, link matrix, editor of regions, editor of products

**`describe`** Write a chart's words

- recorded: yes. 1 commit by user, with the reason; opt-in journal: describe by user
- reaches the agent: yes. acts page: unavailable (unsupported-value); recent acts: describe by user; selection changes: none; since: views, time, paths moved
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 4 parts change: commit log, time bar, branch map, editor of sizes

**`propose-words`** Propose words for a chart, for someone to accept

- recorded: yes. 1 commit by user, with the reason; opt-in journal: describe by user
- reaches the agent: yes. acts page: unavailable (unsupported-value); recent acts: describe by user; selection changes: none; since: views, time, paths moved
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 4 parts change: commit log, time bar, branch map, editor of sizes

**`accept-proposal`** Accept proposed words

- recorded: yes. 1 commit by user, with the reason; opt-in journal: describe by user
- reaches the agent: yes. acts page: unavailable (unsupported-value); recent acts: describe by user; selection changes: none; since: views, time, paths moved
- the agent can do it: **no**, gap new. the tool call is refused: viz.dispatch does not take the argument "accept". It takes only: verb, viewId, field, value, seed, walk, va...
- shows on screen: not applicable: the tool call is refused, so an agent has made nothing to show. Measured: the tool call is refused, so there is nothing to show

**`decline-proposal`** Decline proposed words, with a reason

- recorded: yes. 1 commit by user, with the reason; opt-in journal: describe by user
- reaches the agent: yes. acts page: unavailable (unsupported-value); recent acts: describe by user; selection changes: none; since: views, time, paths moved
- the agent can do it: **no**, gap new. the tool call is refused: viz.dispatch does not take the argument "decline". It takes only: verb, viewId, field, value, seed, walk, v...
- shows on screen: not applicable: the tool call is refused, so an agent has made nothing to show. Measured: the tool call is refused, so there is nothing to show

**`note`** Write a note on the dashboard

- recorded: yes. 1 commit by user, with the reason; opt-in journal: describe by user
- reaches the agent: yes. acts page: unavailable (unsupported-value); recent acts: describe by user; selection changes: none; since: notes, time, paths moved
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 4 parts change: commit log, time bar, branch map, note n1

**`annotate`** Leave an annotation on a chart

- recorded: yes. 1 commit by user, with the reason; opt-in journal: annotate by user
- reaches the agent: yes. acts page: annotate by user; recent acts: annotate by user; selection changes: none; since: time, paths moved
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 3 parts change: commit log, time bar, branch map

**`analyze`** Run a declared analysis

- recorded: yes. 1 commit by user, with the reason; opt-in journal: analyze by user
- reaches the agent: yes. acts page: unavailable (unsupported-value); recent acts: analyze by user; selection changes: none; since: views, columns, time, paths moved
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 6 parts change: commit log, time bar, branch map, editor of sizes, editor of regions, editor of grid

**`add-column`** Add a computed column

- recorded: yes. 1 commit by user, with the reason; gap needs-backend-data; opt-in journal: analyze by user
- reaches the agent: yes. acts page: unavailable (unsupported-value); recent acts: analyze by user; selection changes: none; since: analyses, gaps, time, paths moved
- the agent can do it: **no**, gap new. the tool call is refused: viz.dispatch does not take the argument "def". It takes only: verb, viewId, field, value, seed, walk, value...
- shows on screen: not applicable: the tool call is refused, so an agent has made nothing to show. Measured: the tool call is refused, so there is nothing to show

**`add-aggregate`** Add a grouped summary table

- recorded: yes. 1 commit by user, with the reason; opt-in journal: analyze by user
- reaches the agent: yes. acts page: unavailable (unsupported-value); recent acts: analyze by user; selection changes: none; since: tables, relations, analyses, columns, time, paths moved
- the agent can do it: **no**, gap new. the tool call is refused: viz.dispatch does not take the argument "def". It takes only: verb, viewId, field, value, seed, walk, value...
- shows on screen: not applicable: the tool call is refused, so an agent has made nothing to show. Measured: the tool call is refused, so there is nothing to show

**`propose-chart`** Propose a new chart

- recorded: yes. 2 commits by user, no reason; opt-in journal: commit by user
- reaches the agent: yes. acts page: unavailable (unsupported-value); recent acts: commit+commit by user; selection changes: none; since: fdr, time, paths, charts moved
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 4 parts change: commit log, time bar, branch map, ledger

**`go-back`** Go back to an earlier step

- recorded: **no**, gap L3. path event switch, no who, no reason; the reason an agent's call gives is not kept; opt-in journal: seek by user
- reaches the agent: **no**, gap L2. acts page: seek by user; recent acts: seek by user; selection changes: unavailable before the gesture (unsupported-value); since: activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts not named: products (filter), grid (filter); viz.why, asked chart by chart, names a reaching commit for 2 of 2
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 8 parts change: chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map, path pill

**`step-back`** Step back one

- recorded: **no**, gap L3. path event switch, no who, no reason; the reason an agent's call gives is not kept; opt-in journal: seek by user
- reaches the agent: **no**, gap L2. acts page: seek by user; recent acts: seek by user; selection changes: unavailable before the gesture (unsupported-value); since: activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts not named: products (filter), grid (filter); viz.why, asked chart by chart, names a reaching commit for 2 of 2
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 8 parts change: chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map, path pill

**`go-forward`** Step forward one

- recorded: **no**, gap L3. path event switch, no who, no reason; the reason an agent's call gives is not kept; opt-in journal: seek by user
- reaches the agent: **no**, gap L2. acts page: seek by user; recent acts: seek by user; selection changes: unavailable (unsupported-value); since: activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts not named: products (filter+highlight), grid (filter); viz.why, asked chart by chart, names a reaching commit for 2 of 2
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 8 parts change: chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map, path pill

**`return-to-now`** Return to the latest step

- recorded: **no**, gap L3. path event switch, no who, no reason; the reason an agent's call gives is not kept; opt-in journal: seek by user
- reaches the agent: **no**, gap L2. acts page: seek by user; recent acts: seek by user; selection changes: unavailable (unsupported-value); since: activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts not named: products (filter+highlight), grid (filter); viz.why, asked chart by chart, names a reaching commit for 2 of 2
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 8 parts change: chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map, path pill

**`undo`** Undo one step

- recorded: yes. 1 commit by user, no reason; opt-in journal: clear by user
- reaches the agent: **no**, gap L2. acts page: clear by user; recent acts: clear by user; selection changes: unavailable before the gesture (unsupported-value); since: activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts not named: products (filter), grid (filter); viz.why, asked chart by chart, names a reaching commit for 2 of 2
- the agent can do it: **no**, gap new. no tool performs it
- shows on screen: not applicable: no tool performs the act, so an agent has made nothing to show. Measured: no tool call to show

**`bring-over`** Bring a step over from another path

- recorded: yes. 1 commit by user, no reason; opt-in journal: select by user
- reaches the agent: **no**, gap L2. acts page: select by user; recent acts: select by user; selection changes: unavailable before the gesture (unsupported-value); since: activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts not named: grid (filter); viz.why, asked chart by chart, names a reaching commit for 1 of 1
- the agent can do it: **no**, gap new. no tool performs it
- shows on screen: not applicable: no tool performs the act, so an agent has made nothing to show. Measured: no tool call to show

**`bookmark`** Bookmark the current step

- recorded: **no**, gap L3. bookmark store: 1 entry by user, no reason; the reason an agent's call gives is not kept; opt-in journal: bookmark by user
- reaches the agent: yes. acts page: bookmark by user; recent acts: bookmark by user; selection changes: none; since: bookmarks, time moved
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 2 parts change: time bar, branch map

**`bookmark-rename`** Rename a bookmark

- recorded: yes. bookmark store: 1 entry by user, no reason; opt-in journal: bookmark by user
- reaches the agent: yes. acts page: bookmark by user; recent acts: bookmark by user; selection changes: none; since: bookmarks moved
- the agent can do it: **no**, gap new. no tool performs it
- shows on screen: not applicable: no tool performs the act, so an agent has made nothing to show. Measured: no tool call to show

**`bookmark-describe`** Write a bookmark's description

- recorded: yes. bookmark store: 1 entry by user, no reason; opt-in journal: bookmark by user
- reaches the agent: yes. acts page: bookmark by user; recent acts: bookmark by user; selection changes: none; since: bookmarks moved
- the agent can do it: **no**, gap new. no tool performs it
- shows on screen: not applicable: no tool performs the act, so an agent has made nothing to show. Measured: no tool call to show

**`bookmark-forget`** Forget a bookmark

- recorded: **no**, gap L3. bookmark store: 1 entry gone, and nothing says who took it; opt-in journal: bookmark by user
- reaches the agent: yes. acts page: bookmark by user; recent acts: bookmark by user; selection changes: none; since: bookmarks, time moved
- the agent can do it: **no**, gap new. no tool performs it
- shows on screen: not applicable: no tool performs the act, so an agent has made nothing to show. Measured: no tool call to show

**`new-path`** Start a named path from an earlier step

- recorded: **no**, gap new. path event create, no who, no reason; opt-in journal: new-path by user
- reaches the agent: **no**, gap L2. acts page: new-path by user; recent acts: new-path by user; selection changes: unavailable before the gesture (unsupported-value); since: activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts not named: products (filter), grid (filter); viz.why, asked chart by chart, names a reaching commit for 2 of 2
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 8 parts change: chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map, path pill

**`switch-path`** Switch to another path

- recorded: **no**, gap new. path event switch, no who, no reason; opt-in journal: switch-path by user
- reaches the agent: **no**, gap L2. acts page: switch-path by user; recent acts: switch-path by user; selection changes: unavailable (not-ancestor); since: activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts not named: grid (filter); viz.why, asked chart by chart, names a reaching commit for 1 of 1
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 9 parts change: chart sizes, chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map, path pill

**`rename-path`** Rename a path

- recorded: **no**, gap L3. path event rename, no who, no reason; opt-in journal: rename-path by user
- reaches the agent: yes. acts page: rename-path by user; recent acts: rename-path by user; selection changes: none; since: paths moved
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 3 parts change: time bar, branch map, path pill

**`archive-path`** Archive a path

- recorded: yes. path event archive, with who, no reason; opt-in journal: archive by user
- reaches the agent: yes. acts page: archive by user; recent acts: archive by user; selection changes: none; since: paths moved
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 2 parts change: time bar, branch map

**`restore-path`** Restore an archived path

- recorded: yes. path event restore, with who, no reason; opt-in journal: restore by user
- reaches the agent: yes. acts page: restore by user; recent acts: restore by user; selection changes: none; since: paths moved
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 2 parts change: time bar, branch map

**`discard`** Discard everything after a step

- recorded: yes. path event create+archive+discard, with who, no reason; opt-in journal: discard by user
- reaches the agent: **no**, gap L2. acts page: discard by user; recent acts: discard by user; selection changes: unavailable before the gesture (unsupported-value); since: activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts not named: products (filter), grid (filter); viz.why, asked chart by chart, names a reaching commit for 2 of 2
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 7 parts change: chart regions, chart products, chart grid, selection chips, commit log, time bar, branch map

**`adopt-path`** Adopt another path's steps into this one

- recorded: yes. 1 commit by user, no reason; opt-in journal: select by user
- reaches the agent: **no**, gap L2. acts page: select by user; recent acts: select by user; selection changes: unavailable before the gesture (unsupported-value); since: activeSelections, filters, selectedRowCount, analyses, time, paths moved; linked charts not named: grid (filter); viz.why, asked chart by chart, names a reaching commit for 1 of 1
- the agent can do it: yes. the tool call ends in the person's state
- shows on screen: yes. the same 7 parts change: chart sizes, chart regions, chart grid, selection chips, commit log, time bar, branch map

**`save-selection`** Save the current selection under a name

- recorded: yes. saved-selection store: 1 entry by user, no reason; opt-in journal: nothing
- reaches the agent: yes. acts page: no new act; recent acts: no new act; selection changes: unavailable before the gesture (unsupported-value); since: saved moved
- the agent can do it: **no**, gap new. no tool performs it
- shows on screen: not applicable: no tool performs the act, so an agent has made nothing to show. Measured: no tool call to show

**`rename-saved`** Rename a saved selection

- recorded: yes. saved-selection store: 1 entry by user, no reason; opt-in journal: nothing
- reaches the agent: yes. acts page: no new act; recent acts: no new act; selection changes: unavailable before the gesture (unsupported-value); since: saved moved
- the agent can do it: **no**, gap new. no tool performs it
- shows on screen: not applicable: no tool performs the act, so an agent has made nothing to show. Measured: no tool call to show

**`apply-saved`** Apply a saved selection

- recorded: yes. 2 commits by user, with the reason; opt-in journal: select+filter by user
- reaches the agent: **no**, gap L2. acts page: select+filter by user; recent acts: filter+select by user; selection changes: unavailable before the gesture (unsupported-value); since: activeSelections, filters, clearedSelections, selectedRowCount, analyses, time, paths moved; linked charts not named: products (filter+highlight), grid (filter); viz.why, asked chart by chart, names a reaching commit for 2 of 2
- the agent can do it: **no**, gap new. no tool performs it
- shows on screen: not applicable: no tool performs the act, so an agent has made nothing to show. Measured: no tool call to show

**`forget-saved`** Forget a saved selection

- recorded: **no**, gap new. saved-selection store: 1 entry gone, and nothing says who took it; opt-in journal: nothing
- reaches the agent: **no**, gap new. acts page: no new act; recent acts: no new act; selection changes: unavailable before the gesture (unsupported-value); since: saved moved; not told: big in the South
- the agent can do it: **no**, gap new. no tool performs it
- shows on screen: not applicable: no tool performs the act, so an agent has made nothing to show. Measured: no tool call to show

## Where the rows come from

| registry | where it is | members | in a row | not an act | not measured |
|---|---|---|---|---|---|
| store: the screen store's doors: what a panel or a chart can ask of the session for a person | `ui/src/adapter/sessionView.ts · interface SessionView` | 41 | 36 | 5 | 0 |
| session: the session's own doors | `src/session/session.ts · interface InteractionSession` | 54 | 21 | 33 | 0 |
| callback: what a renderer can say to its host | `ui/src/contract/types.ts · interface RendererCallbacks` | 4 | 4 | 0 | 0 |
| emission: the kinds of selection a renderer can emit | `ui/src/contract/types.ts · type EmissionKind` | 5 | 5 | 0 | 0 |
| prop: the handler props of every component | `ui/src/**/*.{ts,tsx} · every `on…` prop of every component, and of every interface declared in a .tsx file, read by the TypeScript checker` | 114 | 84 | 28 | 2 |
| tool: the agent's tools | `vizfootprint/agent · vizToolDescriptors({ selectionHistory: true }) and openRecentActs(...).descriptor()` | 11 | 6 | 5 | 0 |
| enum: every closed list in a tool's input schema (the verbs, the path actions, the link kinds and responses, ...) | `the same descriptors · every `enum` of every tool's inputSchema` | 39 | 31 | 3 | 5 |
| act: the kinds of act the ordered journal names | `vizfootprint/session · ORDERED_ACT_KINDS` | 20 | 19 | 1 | 0 |

Rows with no registry member filed under them (see "Parts with no registry"): `vertical-drag`, `legend-click`, `table-sort`, `reencode-after-many`.

### Registry members that are not an act

- a read: it answers and changes nothing: `store.getState`, `store.subscribe`, `store.refresh`, `store.compare`, `store.dispose`, `session.log`, `session.id`, `session.revision`, `session.defaultTable`, `session.defaultActor`, `session.head`, `session.cursor`, `session.branches`, `session.paths`, `session.compare`, `session.charts`, `session.hasAnalysis`, `session.analysisIds`, `session.why`, `session.commits`, `session.gaps`, `session.gapLedger`, `session.ledger`, `session.bookmarkViews`, `session.selectedRows`, `session.clausesFor`, `session.viewQuery`, `session.findInView`, `session.tablesAt`, `session.saved`, `session.bookmarks`, `session.viewEncodings`, `session.overview`, `tool.viz.whats_here`, `tool.viz.why`, `tool.viz.compare`, `tool.viz.selection_changes`, `tool.viz.recent_acts`, `viz.paths.action.list`, `viz.selection_changes.mode.changes`, `viz.selection_changes.mode.rebaseline`, `prop.CompareModalProps.onCompare`, `prop.BranchMapProps.onCompare`
- a host's set-up, made before anybody acts: restoring what was stored, declaring an analysis in code, telling the session a chart is on the screen: `session.replay`, `session.restoreSaved`, `session.restoreBookmarks`, `session.registerAnalysis`, `session.mountView`
- it opens, closes or folds a surface of the screen and touches neither the data, a selection, a chart nor the record: `prop.AdoptToastProps.onDismiss`, `prop.BranchPillProps.onClick`, `prop.CompareModalProps.onClose`, `prop.DiscardModalProps.onClose`, `prop.ForkToastProps.onOpenPaths`, `prop.PathsModalProps.onClose`, `prop.EncodingPickerProps.onClose`, `prop.EditorDrawerProps.onClose`, `prop.CockpitChart.onEdit`, `prop.CockpitMenuItem.onSelect`, `prop.CockpitAside.onClose`, `prop.VizModalProps.onClose`, `prop.VizPanelProps.onToggle`, `prop.AxisLabelProps.onOpen`, `prop.HeaderCellProps.onMenu`, `prop.BookmarkModalProps.onClose`, `prop.MenuItem.onPick`
- a mode of the screen the host keeps (explore or present, read-only, a slide show and its place): the session moves only through the going back the host makes for it, which is the row go-back: `prop.TimeTravelBarProps.onModeChange`, `prop.TimeTravelBarProps.onReadOnlyChange`, `prop.TimeTravelBarProps.onPlay`, `prop.PresentBodyProps.onPlay`, `prop.CockpitSlideshow.onPrev`, `prop.CockpitSlideshow.onNext`, `prop.CockpitSlideshow.onExit`
- nothing was landed: a new note cancelled before its first save, and a cell edit the sheet refuses: `prop.NoteCellProps.onDiscard`, `prop.SheetRowProps.onRefuseEdit`
- what the journal writes when an act is refused: a refusal is the absence of the act, and no row is about failing: `act.refused`

### Registry members that are an act this table does not measure yet

- refreshing the data is a door of the dashboard, not of a session or a tool, and the fixture holds fixed rows in memory, which a refresh reads back unchanged. To measure: a world whose table has a source that changes, and one row: `prop.SourcesProps.onRefresh`, `prop.TableRow.onRefresh`
- what a linked chart does when its source clears, and taking a link edit back, are settings of the row link-edit, which is measured once, setting a response. To measure: one row for each value: `viz.dispatch.onClear.leave`, `viz.dispatch.onClear.showAll`, `viz.dispatch.onClear.excludeAll`, `viz.dispatch.response.null`
- the generic door's bookmark verb is a second way to the act the row bookmark makes through viz.bookmark. To measure: a second agent call in that row: `viz.dispatch.verb.bookmark`

<!-- loop-table:end -->

## Parts with no registry

The rows come from eight registries in the code, read when the test runs. A member the code gains has no home in `doors.ts`, and the test fails until it has one.

One part has no registry: what a component does with a pointer and tells nobody. A handler that ends in the component's own state adds no handler prop and no callback, so no registry sees it. The rule those rows were found by:

1. List every DOM handler in every component file of `ui/src` (`onClick`, `onPointerDown` and the like).
2. Read each one that does not end in a handler prop or a renderer callback.
3. One row for each that changes what a chart shows: `table-sort`.
4. One row for each gesture a person would expect and no handler answers: `vertical-drag`, `legend-click`. The row proves that nothing answers.
5. No row for looking without changing: finding text in the sheet, scrolling, the workbook's tabs, pointing at a node of the node-link chart.

One more row has no registry member of its own: `reencode-after-many`. It is the row `reencode` made again after a multi-select, kept because its evidence line pins that the acts page and `viz.selection_changes` stay unavailable for every act that comes after one value they cannot carry.

This part can go stale. A new gesture kept inside a component adds no member to any registry, and this test will not see it. The smallest change that would close that: a rule in `ui/src` that every pointer handler ends in a handler prop or a callback, held by a test there.

## Not measured

- **The browser.** The screen is jsdom, not a browser. A layout that depends on measured sizes is not drawn. The Sheet's grid needs a measured viewport, so the `sheet arrangement` part of the screen is the four readers the Sheet draws from, not the grid.
- **The node-link chart.** The row `select-neighbourhood` runs in a second world with a node-link chart. That chart is a stack of two layers, which this screen does not draw. Its `shows on screen` cell compares the panels only.
- **The journal's other receivers.** The acts page is read through the ordinary reader. The enrolled receivers for the journal's other formats (match, link, undo, value omission) need a host that keeps an inbox and custody of its own. They are not opened here, so an evidence line that says `acts page: unavailable (unsupported-value)` is about the ordinary reader.
- **One form per row.** A row is measured in one form. `describe` writes a caption, not the four other slots. `brush` drags a closed range. `select-neighbourhood` takes the default walk. Removing words, an open-ended range and the other walks are not run.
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
| `acts.ts`, `actsOnCharts.ts`, `actsOnWords.ts`, `actsOnHistory.ts`, `hand.ts` | how each row is performed, by the person and by the agent |
| `world.ts` | one world: session, screen store, agent port |
| `screen.tsx` | the screen, from real components |
| `judge.ts` | the four rules |
| `measure.ts` | one row measured: two worlds, one gesture, one tool call |
| `readme.ts` | prints the table for this file |
| `loopTable.test.tsx` | the test |

## Changing a cell

1. Change the cell in `table.ts`.
2. Run `UPDATE_LOOP_TABLE=1 npx vitest run test/loop-table` to print this file again.
3. Run `npx vitest run test/loop-table`.

A new member in a registry: add it to a row in `doors.ts`, or add a row to `table.ts` and its performance to `acts.ts`, or give the reason it is not an act. Name it in full: `doors.ts` has no wildcard, so a value added to a list later cannot slip in under one.
