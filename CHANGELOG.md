# Changelog

## 4.13.0 — 2026-12-09

- Fixed: a channel named `constructor`, `toString` or any other `Object.prototype` member is an ordinary channel in the encoding plane. `CHANNEL_NAMES` and the maps keyed by a channel (`fitsFor`, `acceptsOf`, `whatFits`, `proposeCharts`, `frameDomains`) have no prototype, and bindings and frame entries are read only where they are owned; before, ranking such a channel threw (`CHANNEL_NAMES['constructor']` was `Object`), an unbound one was refused as a column named after `Object`, and a `__proto__` channel was lost from the answer.
- Values a host computed land as a real column, with a receipt. A new builtin record, `keyedColumn` (`{ builtin: 'keyedColumn', table, name, values: [[key, value], …], id?, receipt? }`, `vizfootprint/def`), joins `(key → value)` pairs on the table's DECLARED key (`data[table].key`) in one walk, linear in rows plus pairs, and lands the result through `analyze` like any column: filterable, charted, carried on one commit with the pairs, and landed again by a replay from the log alone. Before, a score, a rank or a cluster computed outside the library could land only as one `case` with a branch per key, whose cost grew with the square of the rows. Nothing is guessed: keys match by value and kind (`1` is not `'1'`), a row whose key has no value is a missing cell, and the act's answer counts them (`output.join`: rows, matched, missing, values, unmatched, and the first 20 keys no row holds, `UNMATCHED_NAMED`), so a value whose key is not in the table is never dropped silently. A table that declares no key, a repeated key, a value that is not a finite number, text or true/false, and values of two kinds are each refused in a sentence before anything lands. A `derive` or `keyedColumn` record may carry a `receipt`: a small free-form record of how the values were made (formula, parameters, digests of the inputs), stored on the declaration, so it rides the commit and is served back unchanged; the library never reads it. It must be plain data, at most 4,096 bytes as JSON and 16 levels deep (`RECEIPT_MAX_BYTES`, `RECEIPT_MAX_DEPTH`, `judgeReceipt`), and is refused in words past either bound; the bound is counted before anything is expanded, and a getter is never run. `viz.declare_analysis` takes such a record as data (`def`, and `table`), so a column an agent lands carries its call identity like any other act; a `def` that is not a builtin record is refused, and the `dispatch` tool's `analyze` verb is unchanged. Who declared an analysis is read from the record (the new `session.analysisDeclaredBy(id)`), so a replay answers the same; the rule an agent's declaration meets is the next entry. `BUILTIN_ANALYSES` gains `keyedColumn` (a `Record` over `BuiltinAnalysisName` must answer for it). Old definitions and old logs read exactly as before. See `src/derive/README.md` law 14 and `src/def/README.md`.
- Behaviour change: an agent's act may not put its own computation under a name the dashboard, the host or a person gave a meaning. It is decided in one function in the session (`src/session/names/`), for every door an agent's act arrives through: `declareAnalysis` with an agent actor (the session's default actor is `agent`, so a call with no `cause` and no `as` is one), the `dispatch` tool, and `viz.declare_analysis`. Acts that are not an agent's are never refused by it and run exactly as before; a differential test runs seeded overlapping interleavings of a person's, the system's and the host's acts against the build before the rule and requires the same answers, commits, tables, rows and registered analyses (`test/declaration-runs.test.mjs`). A name an analysis landed is HELD; a name a declaration in force that no agent made says it will land is RESERVED. An agent's declaration may take a name nothing holds or reserves, its own, or one an agent's analysis holds (its commit then records `supersedes`, once, on the commit that displaced it); a name held or reserved by an analysis the definition declares, the host registered or a person's act declared is refused in a sentence naming the name and its holder (gap `guard-failed`), and so is one that READS LIKE such a name — the same after NFKC, case folding and removal of characters a renderer may draw as nothing. A name an agent introduces (an id, a column, a measure, a table) is 1 to 128 characters (code points) with at least one a reader can see; it holds no control, format or surrogate character, no line or paragraph separator, no character a renderer may draw as nothing (`Default_Ignorable_Code_Point`, and the blank braille pattern U+2800), no white space but U+0020, never two spaces in a row and no space at either end; one space between words and combining marks stand (`nameProblem`, `readsAs`, `NAME_MAX_CHARACTERS` in `src/name/visible.ts`, which uses the character classes `visible` already used). Names are compared with white space removed too, so `host Score` reads like `hostScore`. An accent is part of the spelling: `hostScoré` is another name and is not refused. A known limit: letters of another script that look the same (a Cyrillic `о` for a Latin `o`) are not caught. An agent's record may carry only the id it is declared under (a record's `id` names the analysis in `why` and the false-discovery ledger); a person's record is not asked. An agent's declaration is private until its commit: nothing it brings is registered while its act runs, it is judged before it runs and again at its commit, and the judgement, the commit and the registration are one synchronous step; an agent yields to a person or the host who took the id or a name meanwhile, and between two agents the later commit stands. A person who declares an agent's very record again adopts it (`adopts` on that act). A source column or declared table stays refused for every actor, as before.
- Behaviour change: an agent's act runs an analysis no agent declared as declared, or not at all. It may name no table, the session's default table, or the table the record FIXES — the one the record names, else the one its builtin has of its own (`nodes` for a layout, `edges` for a bringOver; `fixedTableOf`). Any other table, and any `input` rows, is refused in words before any row is read: "an agent runs that analysis as declared, or not at all", naming the tables it may name. This holds for every kind alike; a record that names no table and whose builtin has none (a group-by, a correlation, an aggregate naming no table) and a module fix no table. An analysis an agent declared, the agent may run over any rows. Who is affected: a host that never says who is acting (no `cause`, no `as` on the call or on the session) and runs such an open declaration over a table that is not the default, or hands it rows, because the session's default actor is `agent`. The fix is one line: say who acts, `as: 'system'` or a person's `cause` on the call, or `createSession({ as })`. When no actor was stated, every refusal of the name rule now ends by saying so: "this call named no actor, so it counts as an agent's; if a person or the host is acting, say so: `as` or `cause` on the call, or `as` when the session is opened". The dashboard join's `analyze()` records its act exactly as before (an agent's); the join profile fixed its table, and the library's join door vouches for it (`src/session/names/hostDoor.ts`, a module on no package entry: a field, a key, a copy, a tool argument and a replayed log carry no vouch; a host that imports that file by its path can vouch, and a host can already state any actor), so the act is not refused for it. The vouch is about the table only: rows handed to the run are refused on a vouched act as on any other, and a vouched act takes no name it could not take without it.
- `analysisDeclaredBy(id)` (new in this release) answers `{ by: 'unlanded', actor, ended }` for a declaration that an act no agent made brought and whose commit has not landed: still running (`ended: false`) or ended without landing (`ended: true`, a refused or failed act, whose declaration stays registered as it always did). It never answers `host` for an act's declaration, and an agent refused over it is told which actor's act brought it and that its commit did not land.
- Behaviour change: the tool port is an agent's door. `vizAsTools(session)` and `mcpServer(session)` stamp every act they make as an agent's (`requestedBy: 'agent'`) unless the host states another principal on the port itself (`vizAsTools(session, { as })`, the same option on `mcpServer`); they no longer take the session's default actor, so a port over a session opened with `createSession({ as: 'user' })` acted as that person. A tool argument still cannot name an actor: `cause` and `as` are refused by name.
- Behaviour change: an agent's declaration is bounded. Its whole record is at most `AGENT_DECLARATION_MAX_BYTES` (65,536 bytes as JSON, `vizfootprint/session`), and a keyed column brings at most one pair per row of its table; each is refused in a sentence. A person's and the host's declarations are not bounded. Every commit of a declared analysis carries its record, so a plain run carries the whole record again.
- A declaration is copied and frozen where it is admitted: a caller who changes the `values` or the `receipt` it passed changes no commit and no declarer, live or after a replay. A replay checks what a log says: `adopts` only on an act that is not an agent's over the very record an agent declared, and `supersedes` only naming an analysis the log shows holding that name there, as an agent's; a log that says otherwise is refused in words. A log is otherwise trusted input: the name rule is not asked again on replay. Old logs replay as before.
- `readCSVRecords(text, { delimiter? })` (`vizfootprint/data`) reads delimited text BY POSITION: each record's cells in order (`cells.length` is how many it carried), the line of the text it starts on, and `openQuote: { line, swallowed }` when the text ends inside quotes (the line the quote opened on, and how many lines after it were read into its cell). `parseCSV` keys every record by header name, so a header written twice kept one column, a cell past the header's width was lost with no count, a short row could not be told from empty cells, and a quote that never closed swallowed the rest of the file with nothing said; a reader that needs any of that now has it. A last line written as only `""` is a record of one empty cell, with or without a line end after it, and a delimiter that is not exactly one character, or is a quote, a carriage return or a line feed, is refused in a sentence. It is the one tokenizer: `parseCSV` is built on it, and its output is unchanged for every input, those two cases included (there a last `""` with no line end is no row, and the delimiter is not judged) (a generated test compares it with the old parser on random text with quotes, CRLF, a lone CR, a byte-order mark and empty lines). Counts and line numbers only: what a long or short row means is the caller's question. A header named `__proto__` or `constructor` is a cell like any other. See `src/data/README.md`, *Delimited text, by position*.
- `tableNotes(input, options?)` (`vizfootprint/data`) reads a table once and says which columns will mislead a picture, as counted facts. Each note has a kind, its columns, its counts and one sentence that states them. The kinds are a closed list (`TABLE_NOTE_KINDS`): a column with no values; a column with one value (in two cells or more: one cell proves nothing); columns whose cells are identical in every row; the columns the identical-cells check did not reach; a number column of whole numbers with at most 12 different ones; text whose values are nearly all different and long; cells holding a JSON array or object; cells holding several values joined by `;` or `|`, claimed only when at least two cells are joined that way and a piece recurs across cells that differ as wholes or every piece is one token with no inner space (prose with a semicolon is not a list); one decimal value written two ways in a text column, compared as exact decimal text and never as floating point (two long ids differing in one digit are two values; a text that is not a plain decimal literal is not judged; two long spellings whose quotes show the same first 40 characters are quoted again, cut around the first place they differ); and column names that differ only by a number or one short last part. A note never says what to do, and nothing is reshaped. Memory is bounded: at most 10,000 distinct values per column. The work is bounded too: identical columns are found by a per-column signature, then an exact compare against the first column of each signature group, spending at most `compareBudget` cells (default `COMPARE_BUDGET`, 2,000,000); when it runs out a `same-cells-not-looked-for` note says so with counts, and no column is called identical unless it was compared in full. At most `notesPerKind` notes of one kind come back (default 20), and `omitted` counts the rest. On one machine, 100,000 rows by 10 columns took about 55 to 80 ms; 100,000 by 200 took about 1.0 to 1.7 s, and the worst case built (200 columns sharing one signature) about 1.35 to 1.55 s. `describeTable`'s output is unchanged.
- A declared view mounts without a fold of its own. `vizfootprint-ui` has one door for each of five built-in chart kinds, beside the renderers that take prepared rows: `barMarks`, `histogramMarks`, `pointMarks`, `lineMarks` and `tableMarks` take a view's rows, the channels it draws with and the selection that reaches it, and give back the marks the chart takes as its data (`barRows` and `histogramRows` hand them to `barRenderer` and `histogramRenderer` as rows). Each mark lists the rows it stands for by id, so the shared hover and the locate port work from the door's output with no second pass. Every row is accounted for: it is inside exactly one mark, or counted under the one reason it draws nothing (`filtered`, `noValue`, `notANumber`, `outside`), and `undrawnWords` says those counts, naming in its `notANumber` clause only the kinds the caller says the axis takes (`takes`: a scatter's numbers, a line's numbers or dates). The doors read cells by the cell law, so a column named `constructor` or `__proto__` is a column like any other, and they reach no React, so a worker or a test can fold a view. A date on the histogram's and the line's axis is a valid `Date` (at its ISO instant) or an ISO date that exists, the locate port's rule for text (`epochDayOf`, then the epoch), one rule both doors share: `'5'` is not a date, and neither is `2026-02-30` or an invalid `Date`. A date-time with no offset is read in the reader's own time zone, as everywhere in the library. A bar whose rows hold both `7` and `'7'` keeps both cells, so its press is refused by the slot law instead of landing one of them; a fixed category's own value stands in only for a bar no row is behind, so `categories: [7]` over a row holding `'7'` lands `'7'`. The bin a value is COUNTED in now has one owner in `vizfootprint/data`, `binLocator`: d3-array's `bin` rule, `[x0, x1)` with the last bin closed, which the histogram door, `equalWidthBins` and `recountBins` all ask, so a bin's listed rows equal its count. What a pressed bin SELECTS does not follow that rule yet: the bar lands `[x0, x1]` and the session keeps both ends. With rows `0`, `5` and `10` in two bins, the first bar counts 1 row and its hover lights 1, but its press selects 2. A heatmap cell and a brush that snaps to bin edges have the same gap; a test pins it as a known limit until the session holds an interval with an open end. `equalWidthBins` no longer throws when two finite values are further apart than any number (`1e308` and `-1e308`): its edges stay finite and its counts still add up to the rows. The studio's wizard folds its bars, lines and tables through the same doors; its private fold is gone, and a test keeps the old fold as the oracle and finds the same picture. Behaviour change: `equalWidthBins` counts a value printed on an interior edge in the bin that edge opens, so such a value moves UP one bin; before, float rounding could put it in the bin below (`[-3, -2.95, -2.9]` in two bins counted 2 and 1, and now counts 1 and 2, as `recountBins` always did). Behaviour change: a studio bar over a number or true/false category now lands the column's own value when pressed (`7`, `true`), where it landed the category's text (`'7'`, `'true'`). Not yet: doors for the box plot, heatmap, map and network, a summed or averaged bar, grouped bars and bins, and a highlighted part.
- `VizTable` is one stop in the tab order. A table with many rows used to put every row, and every sortable header, in the tab order, so a keyboard reader pressed Tab once per row to get past it. The table now follows the WAI-ARIA grid's roving `tabindex`: Up and Down move between rows, Home and End go to the first and the last, Page Up and Page Down move ten, and a sortable header is a second list (Up from the first row, Left and Right along it, Down back to the rows). Enter and Space still select a row and sort a column, and a key press lands the same act as a click. The row or header cell that last held focus keeps the stop, by key, so Tab comes back to it, even after a re-sort. When the row holding focus leaves the data, focus moves to the row that takes the stop; focus outside the table is never taken. Exactly one row is the stop: rows sharing an id (unique ids stay the caller's duty) are one stop, held by the first of them. Every row is still drawn and the default look is unchanged. The roving focus is a public primitive, `useRovingFocus` (with `rovingTarget`), in `vizfootprint-ui`. The table also takes the charts' hover port as a new optional `hover` prop, and the table renderer hands it the host's hover both ways: a row whose id is hovered wears the hover look, wholly or in part by the charts' rule, and says so in its name, and pointing at or focusing a row says its id. Only a string id names a row. Not yet: a cell-by-cell grid (Left and Right between cells of a row) and a page size taken from the scrolled height.
- A person can set a condition on any column, as an agent can. An agent could filter or select on any column of a view's table; a person could select only through a chart that draws the column. `vizfootprint-ui` adds `<ColumnFilter>` beside `SelectionChips`: a column, a comparison (at least, at most, between, equal to, not equal to, one of) and a value, landed by one press of its button as the `ChartEmission` a chart would emit, so a host wires `onEmit={(e) => view.emit(address, e)}` on a declared view address that draws no chart. The record is the one the session's own `filter` (`[v, null]`, `[null, v]`, `[a, b]`) or `select` (a value, or `values` with `exclude`) lands, so the condition shows in the chips, the commit log and the history reader's sentence, clears from its chip, and steps back and forward. Each column is named by its declared label and unit and is offered only what its declared type allows: a number or a date the three bounds, text equal, not equal and one of, a true/false column equal and not equal, an untyped column nothing. A date bound is exactly a `YYYY-MM-DD` day that exists (`epochDayOf`: `2026-02-30`, a time and an offset are refused), and a true/false value exactly `true` or `false`; a number, a date and true/false are read after trimming, while a text value lands exactly as typed, spaces included (the items of one of are trimmed around each comma). What the control shows is what one press lands: typed text belongs to the column it was typed for, so another column starts from its own default (an empty box, or `true`). A column the host drops is forgotten with its text, and the control stays on the column it moved to; sent back, the column starts from its own default when chosen again. A value the column cannot hold, an empty value and a between whose low end is above its high end are refused in a sentence before anything lands, and a sentence that repeats typed text quotes it through the library's `quote` (quoted, escaped, cut). The rules are public too: `conditionsFor`, `conditionEmission`, `conditionColumnName`, `CONDITION_WORDS`. Not yet: a date bound compares as text, so on a column holding times "at most 2026-01-05" leaves out `2026-01-05T10:00Z` (a test pins it); more than and less than, which wait for an exact strict bound; more than one condition per address (a second replaces the first, as a second brush does); a value containing a comma in one of.
- A scatter can brush a box. `brushAxis: 'xy'` on `VizScatter`, `scatterRenderer` and a point layer of `layeredRenderer` makes a drag select on both axes and land ONE `cell` emission on the two bound fields `[x, y]` (each side `[lo, hi]`), the same clause an agent's `select` with `fields: [x, y]` lands. The box drawn is the cell in force; a tap, or a box with no extent on one side, emits the cleared cell; a cancelled pointer lands nothing. The keyboard path has four thumbs, x "from", x "to", y "from", y "to", each its own tab stop in that order; Enter lands the box as one cell, and a bound not moved stays as the record holds it. In box mode the hello says so: `scatterRenderer({ brushAxis: 'xy' })` and a point layer with `brushAxis: 'xy'` declare `emissionKinds: ['cell']` (on one axis they declare `['interval']`, as before), so the conformance check's `gesture-emits` step holds a box's drag and its Enter to a kind the view promised; a generated test asks every brush mode of every brushing chart, on both doors, that each kind it lands is one its hello declares. `'x'` stays the default and is byte for byte today's brush; `'y'` is unchanged; any other value is still `'x'`.
- A brushing chart has a keyboard path. `VizHistogram`, `VizLine` and `VizScatter`, given `onEmit`, draw their range as a multi-thumb slider (the WAI-ARIA slider pattern): each end is a `role="slider"` named by the axis's declared title and "from" or "to", each its own tab stop (two for a range, four for a scatter's box, in a fixed order, before the axis labels), described by hidden instructions through `aria-describedby`. A thumb says the bound the record holds (`aria-valuenow`, `aria-valuetext`), even past the drawn axis, and says so ("beyond the drawn axis"; "no lower limit" for an open bound; for a range wholly outside the axis, both true bounds and "the selected range lies outside the drawn axis"). Its limits follow the other thumb: "from" runs from the axis's lowest value to "to", "to" from "from" to the highest. An arrow key moves a thumb one step, Page Up and Page Down (or Shift with an arrow) ten, Home and End to its limits; Space does nothing. A step is what the chart's drag snaps to: one bucket edge on a histogram, one data date on a line over dates, one slot on a line over a band, and one hundredth of the drawn axis on a scatter or a line over numbers. A thumb past the plot comes in at the plot's edge on its first move inwards. A thumb's value is written in the axis's own format, at the precision of one step (d3-format's `precisionFixed` of the step on a linear axis, the axis's significant digits on a log one; a histogram says its edges as its axis does, or in full where two edges would read alike, and on a date axis a bound recorded as an epoch number as a date, never the number), so one step never reads like the next. Moving a thumb is a preview and records nothing; the group says so ("a preview, not applied until Enter"). Enter lands the range as one act through the same completion a drag's release runs, and a bound not moved is landed exactly as the record holds it: with `[-50, 25]` in force, ArrowRight on "to" then Enter lands `[-50, 25.33]`. Enter with nothing changed, or with a preview moved back to the range in force, lands nothing. Escape, or leaving the brush, puts the range in force back. A range by keys is a range, however narrow: a drag under 4 svg units is a tap and clears, but keys that move one step (under 4 units) land that range, because a key, unlike a pointer, has no tremor to filter out; a preview with no width lands nothing and stays. With nothing in force there is one control, a button named for the column ("Select a range of Mass (kg)"); Enter or Space on it starts a preview at the axis's ends. Enter on it and Enter again, with no end moved (or one moved and moved back), lands nothing and keeps the preview, on one axis and on a box alike: a range is landed only once an end has moved. A chart with no `onEmit` has no keyboard path (it cannot land an act) and still draws the range in force. The markup of each brushing chart with `onEmit` gains one `<g class="vzf-brush-keys">` group, unseen until a control is focused. Its controls are keyboard controls and never a pointer target: each carries `pointer-events: none` as an inline style, so no stylesheet rule gives the pointer back (a frame's upper layer gives its shapes the pointer), and a click on a mark beneath the plot-sized start button reaches the mark, in a frame's lower and upper layers alike. The hidden instructions take their id from React's `useId`, so it is unique among everything one copy of React draws on a page: two charts over one field, or two layers of one frame, never share one. Known limit: two copies of the library, or of React, on one page each count from the start and can repeat an id (a layer bundled with its own React, for one), and then a thumb's `aria-describedby` can name the other copy's text. The layer conformance check (`checkLayerAdapter`) now compares an update with a fresh mount up to the names of their ids: an id is a name, and a layer that takes ids per instance names them otherwise in a second mount. Markup that is the same character for character passes first, as it always did, so a layer whose ids are the same on every draw is never refused. For markup that differs, it renames an id only where it is declared (`id="…"`) and where it is referred to in a known form: the IDREF attributes (`aria-describedby`, `aria-labelledby`, `aria-controls`, `aria-owns`, `aria-activedescendant`, `aria-details`, `aria-errormessage`, `aria-flowto`, `for`, `headers`, `list`, `form`), an `href` or `xlink:href` of `#` and the id, and `url(#id)`, `url("#id")` or `url('#id')` in any attribute. Every other byte is compared as written (`fill="#abc"` is a colour, not a name). Markup that writes a declared id anywhere else (an unknown attribute such as `data-for`, or a `<style>` element) is refused: the lifecycle step fails with a sentence naming the id and where it was written. Known: a frame of two line layers over one x has two stops of one name, "Select a range of date", acting on different layers. The public `useHorizontalBrush` takes an optional `keys` (`BrushKeyOptions`, now exported with `BrushRange`, `Said` and `valueOnScale`) and returns the controls to draw as `edges`; without `keys` it draws none.
- Behaviour change: a brushing chart draws the range its own selection holds, not the last drag. `VizHistogram`, `VizLine` (on a run of numbers or of dates) and `VizScatter` read their own clause (the one under `selfClauseId` in the `selection` they are handed) at every render, mounted directly and through the renderer contract alike. A range set by an agent, a restored session, a step back or forward and a clear are drawn as the record holds them; a drag is drawn only while it lasts, and a drag the host refuses or snaps shows the record's range. A range that reaches past the drawn axis is cut at the plot's edge with a dashed end and marks the band `data-continues="low"`, `"high"` or `"both"` (in data terms). A range wholly outside the axis, one it cannot place (a bound that is not a finite number, `NaN` or `±Infinity`, is one, on the histogram as on the scatter and the line, through one shared check: nothing is drawn for it, no thumb holds it, and the bound is written as recorded), or one on a field no axis draws is said in the chart's accessible name, naming the column by its declared title (`fieldLabels`), as the axis does. A scatter draws its own `cell` on its two fields as a box. A line over a band reads its match as its outlined slots and keeps no band after a drag. The public `useHorizontalBrush` takes an optional `held` (the range in force, in viewBox units): given, `brush` is the drag only; absent, the last drag stays drawn, as before. What a drag emits is unchanged.
- Behaviour change: a brushing chart with a keyboard path is a `role="group"`, not a `role="img"`. A scatter or a line given `onEmit` (a histogram already was a group) holds focusable controls, and an image's children are hidden from assistive technology, so the controls could not be reached; the chart now follows the rule the charts already follow for labels and series controls. Its accessible name and description are unchanged, and each mark keeps its own `role="img"`. Tests or hosts that find such a chart by `getByRole('img', …)` find it by `getByRole('group', …)`; the chart markup pins were taken again for this one attribute (with `role="img"` restored they give the old fingerprints). A chart without `onEmit` is still an image.
- Travel below the screen, and the steps of one request said together. Which commit back and forward reach is now the library's rule: `stepBackTarget(records, cursor)` and `stepForwardTarget(records, cursor, head)` in `vizfootprint/session`, beside `seek` (back is the cursor's parent; forward is the child on the active path, else the earliest child), so a caller with no screen moves as the cockpit's buttons do; `branchPathOf(records, position)`, the root→position walk under that rule, is now exported beside them, and `vizfootprint-ui`'s adapter passes the same rule, walk and `StepNode` on under its existing names (`pathToRoot` is the library's walk) and answers as before (a test holds the two equal over generated histories). `session.seek(commitId, actor, { agentCall })` now names the call that moved the cursor, checked the way a dispatch checks it (a malformed one is refused before the cursor moves). An ordered history keeps it beside the move's row, never on it: one optional checkpoint part, `moveCalls`, keyed by the row id, present only when a move names a caller, so a history whose moves name none checkpoints to the same bytes; a restore checks every value strictly and refuses a key that names no seek row; `history.at()` and the readers never give it. A rollback costs this one thing: the previous release restores such a checkpoint and reads every act, but does not know the part, so the identities are lost when it writes its next checkpoint. A commit made as one step of a larger request keeps that label: the cockpit's "clear all" of two or more selections gives each of its clears one new `correlationId` (the record's existing label; a single clear is stored as before), `history.at()` and the ordinary reader give a commit's `correlationId` (the version-1 receivers and the value-omission reader do not), and `groupedSentences(acts)` says consecutive steps with one `correlationId` by one actor in one sentence ("user: cleared 3 selections", "agent: 2 acts together: …"). The demo host passes a `correlationId` it is given through to the session. The agent door offers no `seek`, so it offers no back or forward (`src/session/stepTargets.ts`, `src/session/orderedHistory/moveCalls.ts`, `src/session/orderedHistory/README.md`).
- A session from a definition with no screen code: `openSession(definition, { build?, session? })` in `vizfootprint/def` (and the package root, beside `buildDashboard`) parses, builds and opens, or says why not. It takes the definition as data or as JSON text and answers `{ ok: true, session, dashboard, def }` or `{ ok: false, refusals }`: the parse's sentences word for word, then what the build threw as sentences, each naming the path it is about, and for text that is not JSON one sentence naming the definition. It never throws: a definition whose reading throws (a getter, a Proxy whose traps throw) is refused in one sentence that quotes what was thrown, escaped and cut, and nothing it imports names React, a component, `window` or `document`. `buildRefusals(error)`, the one translation from a thrown build refusal to sentences, moves into `vizfootprint/def` with it. The studio's `openDesk` now opens through it and adds only the view store and the cells' plan; its sessions, plans and refusal words are unchanged, and it still refuses JSON text as before (`vizfootprint-studio/make` still exports `buildRefusals`, now the library's). A session id (`sess1`, `sess2`, …) is now documented as what it always was: unique within one built dashboard and nowhere else, so two dashboards, even of one definition, each open `sess1`. The library keeps no store by it (every grant and reader holds the session object), and it hands it out in one reference, a compact analysis result's `retrieval.sessionId` (`AnalysisRetrievalReference`, now documented there); a host that keeps parts or references across dashboards keys them by its own dashboard name too (`src/def/openSession.ts`, `src/session/README.md`).
- Behaviour change: the ordinary ordered-history reader (`openHistoryReader` with no receiver) delivers every act the session can record, and a value it cannot carry no longer stops it. Its delivered shape changed: an act may now carry `fields` (a cell's or a neighbourhood's pair of columns), `correlationId` (the record's label), and `omitted`; a `value` may now be a cell, two sides each a point or an interval (`[[100, 150], "Formal"]`), or a walk, `{ seed, derivation, hops, to?, ids }`. A value too large for a page, or of a kind it does not decode (an analysis act, a prose record, an edited link, a match, a number that is not finite, an array with holes), is left out and named in `omitted`, field by reason (`{"omitted":{"value":"too-large"}}`, the reasons in `OMISSION_REASONS`), and the next act follows; such an act has no `value`, so a reader that folds acts into state checks `omitted` first. An act too large for a page even alone loses its largest parts, each named, until it fits. These used to answer `unsupported-value` or `entry-too-large` and keep the reader at that act for good. Still refused: an act whose identity (`id`, `at`, `kind`, who) cannot be carried or alone overflows a page. `history.at()` gives a cell or a neighbourhood commit its `fields` and a commit its `correlationId` too. The receiver formats are unchanged at version 1: a `native-match`, `native-undo`, `native-link` or `value-omission` receiver is handed exactly the shapes, value kinds and reason words the previous release gave it, and refused where it refused (a differential test drains generated histories on both releases and holds every page equal byte for byte). The projection is chosen by door in one place (`src/session/orderedHistory/delivery/`). A match receiver opened over an ordinary reader whose page waits makes that page again for its own format, under the same ID, when its inbox does not hold it, so the bytes for that ID change once, at the upgrade, where before a delivery ID's bytes never changed: nothing may still be in flight on the ordinary route when `openPartition` returns true (its documentation and the reader's README say what a host that breaks this sees, and how it gets out); a page the ordinary reader already accepted reaches it only through `history.at()`, which is also how a host reads a match value the ordinary reader named as omitted. New in `vizfootprint/session`, one owner of the words for any act: `actSentence(act)` says an act `history.at()` projects or a reader delivers in one line, `who: what` ("user: price 100 – 150 and category = Formal", "agent: moved to step s3", "user: category (its value is not shown: too large to deliver)"), with `actWords` and `whoWords` for its two parts; it never throws on any JSON (`null`, a number, an array or a `kind` that is not text is said as an act that cannot be said, with the reason). A move, a fork, a path act, a bookmark and a recorded refusal have words for the first time, and names, values and ids from outside are quoted or escaped and cut by the library's one owner of caller text. A commit's words are `commitWords`, which the commit log's chips now print (moved from `vizfootprint-ui`; `formatCommitValue` reads the same owner), so a person's log and a reader of the record say every commit in the same words, with outside text escaped and cut in the sentence where the chip prints it as given. Behaviour change in those words: a cleared point read `category = ∅` and a cleared interval `price = (cleared)`, an equality the act never made; every cleared point, interval or match now reads `category (cleared)`, as a cleared match already did. A value missing or malformed for its kind, which printed `[object Object]`, read `(cleared)` or `∅`, or threw, now reads `category (a value these words cannot say)`; "cleared" is said only for a `null` value on a selection (`src/session/orderedHistory/sentence/`).
- A view drawn through the renderer contract prints the label and unit a person declared for a column, as the same view mounted directly does. Renderer protocol 2.3 adds `RenderState.fieldLabels` and `RenderLayer.fieldLabels`: one `{ field, label?, unit? }` entry for each field the view (or the layer, against its own table) draws that has a declared label or unit, each key only when declared, and nothing else about the column. It is a list searched by `field`, so a column named `constructor` or `__proto__` is found only where one is declared. A host fills it with `renderFieldLabelsOn(columns, table, encodings)` (new in `vizfootprint-ui`, beside `renderHoverOn`), reading `SessionViewState.columns`; the answer is `{}` when nothing is declared for a drawn field, so such a state is exactly what it was. The first-party renderers (scatter, line, bar, histogram, box plot, heatmap, and every layer of a frame) title their axes through the built-in charts' one owner (`axisTitleOf` over `columnTitle`): "label (unit)", a long title cut to its axis with the whole kept in a `<title>`. A frame's merged axis is titled the same way when every layer drawing its field agrees on the words, and keeps the field's name when two tables declare different ones; a caller's own `xLabel` or `yLabel` still wins. The six charts take an optional `fieldLabels` prop, read for the titles per field: a field's entry there wins over its entry in `columns`, a field it does not name is still titled from `columns`, and a caller's own words win over both. The declared words reach a renderer uncut: the definition door admits any string, of any length. A 2.2 renderer still binds and prints the field's name. The hello of every renderer now says `2.3`, so the ten hello fingerprints change in the version string only.
- A host can show an act where it happens (`vizfootprint-ui/pointer`, its own entry, loaded with `await import('vizfootprint-ui/pointer')`; nothing else in the package imports it, so an app that never shows an act never loads it). `createPointer()` gives `play(placement, land, { signal })`: an arrow glides to the place, presses a mark or a control or drags across a range, and calls `land` at the press. A placement is plain data: a chart's locate port with a question, or a desk control by its stable hook, a gesture (`press`, `drag`, `point`) and optional words. The pointer never dispatches and holds no session. It asks the place twice, before the glide and at the press, and never presses a place that is gone, moved, covered or cannot be seen: the play ends `pressed`, `shown`, `no-place`, `not-seen`, `moved`, `stopped` or `overtaken`, each with its sentence. The act lands at the press (`pressed`) or at the highlight (`shown`), and where nothing was pressed it still lands with the sentence unless the host says otherwise (`landOn`; a host whose act cannot be undone passes `['pressed']`). A stopped play (an `AbortSignal`, `clear()` or `dispose()`) or an overtaken one (another act began) never lands: liveness is asked again after every await and every call into the host (each stage method, the `Where`, `announce`, the speed and reduced-motion questions, the frame source's `now()` and `request()`), so a stop between any two steps of a play is seen, and the listener on the signal is removed on every way out and before `land` is awaited. A host call that throws ends the act: nothing more is drawn or landed, the stage is cleared (a throw from that clear is swallowed, so the first error wins), the listener and any frame asked for are let go, and `play` and `wait` reject, `point` throws, with the port's own error. Words are announced only for a live act, so a stopped or overtaken act announces nothing more. The tests sweep this: an interrupt (a stop of the signal, `clear()`, `dispose()`, a new `play`, `wait` or `point`, inside the call or 1 to 5 microtasks after it, or the call throwing) inside every call the pointer makes into a port (each stage method, `where`, `frames.now`, `frames.request` and the cancel it hands back, `speed`, `reducedMotion`, `announce`, and `land`), with a census that each of those calls was reached. `wait(placement, words)` goes there and does not press; `point(placement, words)` highlights a step a sentence cites. Motion is timed by the clock on animation frames (an injectable frame source of the scheduler's shape; speeds `slow`, `normal`, `fast`, `instant`); under reduced motion, at `instant` or with no frames there is no glide, only a short highlight (`shown`). The place is brought into view at once (`behavior: 'instant'`), so a page with smooth scrolling is measured where its scroll ends. `dispose()` ends what is playing and removes the layer the pointer made, whatever ended the act before it (a second `dispose()` does nothing); the layer is made at first use, so a pointer can be made where there is no page, and with no document every placement has no place, in a sentence. What it draws sits behind a stage port; the built-in layer has `pointer-events: none`, is hidden from assistive technology, wears the theme's tokens, and hands its words to the host's live region. `placementOf(act, views)` turns a recorded act (a range, a pick of a row, a bar or a value, a clear, a step back or forward, a bookmark) into a placement, or answers why it has none; a pick of any kind on a channel drawn as a band (`ViewOnScreen.bands`) is asked as the category the band draws it under, by the band's own rule (`slotName` in `ui/src/primitives/slotValues.ts`, now the one owner of a band's slot names), so a bar of a number or a boolean field is found by its pick (`true` under `"true"`; a match of `[null]` under `"null"`, while `value: null` stays a clear). A recorded place is true only on the view it was made on: a value, range or category question of the locate port may now name its `field`, and a chart whose channel shows another field answers the new reason `other-field` ("the chart does not show that field there"); `placementOf` always passes the act's field, so a range brushed on `price` is never shown on a channel that now shows `weight`. A question without `field` is answered as before.
- A host can ask a drawn chart where something is on screen, and the chart answers from its own scales (`ui/src/charts/locate/`, the port in `ui/src/contract/locate.ts`). Make a port with `locatePort()`, hand it to `VizScatter`, `VizLine`, `VizHistogram`, `VizBar` or `VizTable` as `locate={port}`, and ask `port.locate(question)`: a value on `x` or `y` gives a position on its axis, a range gives a box across the plot, a range on each channel gives their box, and a mark (by a row id from its `rowIds`, a bar's category, a histogram bin's `x0`, a table row's id) gives the box of the element drawn for it. Linear, logarithmic, date and band axes are read (a date string only when it is an ISO date that exists: `2024-02-30` is not placed on 1 March); a place is in viewport CSS pixels, the space `getBoundingClientRect` uses, read at the moment of asking through the SVG's screen matrix. It never guesses: a value outside the domain is not clamped, a mark not drawn has no box, a datum whose value is NaN or infinite has none, no answer ever holds a number that is not finite, and an empty histogram has no scale. Only the render on the page answers: one React holds back or throws away does not. The answer is then `found: false` with one of eleven reasons (`not-mounted`, `no-plot`, `not-laid-out`, `not-answered`, `no-scale`, `not-placeable`, `outside-domain`, `no-mark`, `not-drawn`, `not-drawn-yet`, `other-field`) and a sentence naming what is missing, which quotes outside text by the library's one rule (`quote`). A chart given no port attaches nothing, keeps nothing and draws the same markup. A renderer, layer adapter or custom chart may answer through the same port (`port.attach`); one drawn in SVG can hand its scales to `locateInPlot`. Not yet: the box plot, heatmap, map, network and frame do not answer, and no first-party renderer passes a port on through the renderer contract. Whether a place can be seen (inside the window, not covered) is a separate DOM function, `seenAt(element, point)` (`ui/src/onScreen/`), which no chart imports; it walks down through open shadow roots, and answers `unknown` where a closed one holds the element. A selection chip's remove button now carries `data-vzf="selection-clear"` and the clear-all button `data-vzf="selection-clear-all"`; the desk's other stable hooks are listed in `ui/src/charts/locate/README.md`. New exports: `locatePort`, `noPlace`, `questionWords`, `NO_PLACE_REASONS`, `locateInPlot`, `seenAt` and their types, and `epochDayOf` (the library's reader of an ISO date that exists) from `vizfootprint/def`.
- An axis prints the label and unit a person declared for its column. `ColumnView` (the column projection a chart reads, `SessionViewState.columns`) carries the declared `label` and `unit` from the library's facet, and the built-in scatter, line, histogram, bar, box plot and heatmap title their axes and their accessible names "label (unit)" ("Mass (kg)") when handed that list; a host no longer reaches back into the definition to draw the words. With nothing declared the markup is exactly as before. A declared title longer than its axis is cut the way a slanted tick is (its head and an ellipsis, `clipToWidth`, which now cuts between the characters a reader sees: grapheme clusters where the platform can segment text, code points otherwise, so an emoji or a combining mark is never split), and the whole title stays in a `<title>` and in the axis button's name. A label or unit of only invisible characters is not printed. A caller's own `xLabel`, `yLabel` or `label` still wins. A chart drawn through the renderer contract prints them too: the words reach a renderer as `fieldLabels` (renderer protocol 2.3, its own entry in this release). New: `columnTitle` and `titleIsDeclared` (`vizfootprint/def`), and `AxisLabel`'s optional `room`.
- The chart chooser reads the facts it is handed, never proposes a picture that shows nothing, and names in a reason only the fact that decided. `proposeCharts` never binds a column with no value in any row (`nonMissing: 0`) or a column declared with the new role `note` (free text a chart does not read), under any recommender, and names each in `notEnumerated`; a combination in which every bound column holds one value is skipped with a sentence saying why, so a table of only such columns is proposed nothing. The default ranking (`policyRecommender`) reads coverage first: a column with a value in fewer than half the rows (`SPARSE_SHARE`) goes behind every column that covers the rows, and only then does its reason say so ("only 10 of 315 rows have a value, …"); a column that covers the rows, or whose count was not given, keeps the rule's sentence alone. `FitColumn`, `ColumnInfo` and `ColumnFacet` carry an optional `rows`, the row count the counts were taken over (`describeTable`'s `rows`). Text whose values are nearly all different (at least 10 cells, 90% distinct) is offered at the end on a category channel only — where the requirement in force is discrete: a bar's x, a heatmap's axes, a colour, not a map's region, a line's x or a network's key (`nearly-all-different-last`) — and a column of one value is offered at the end on every channel (`one-value-last` moves from `last` to the new place `end`, after a declared identifier too). `Recommender.rank` and `RankingRule.when` receive a `RankContext` (the chart kind and the requirement in force) so a rule can ask where it speaks. A number column declared a `dimension` now fits a channel that needs a discrete column, and `an-order-on-an-axis` no longer calls it continuous. `ColumnMeaning` (so a def's column declaration and an act's landed column) may declare `better` (`lower` / `higher`), `origin` (`measured` / `predicted` / `derived`) and `group`; they reach the facet for a host's own ranking, and the default reads none of them. A ranking rule's sentence may use `{cardinality}` `{nonMissing}` `{rows}` `{better}` `{origin}` `{group}`. For a host that hands none of these new facts, every proposal's bindings, order and reasons equal what it offered before this change, pinned by a test over every proposable chart kind. The studio's wizard now hands the counts it already reads (`nonMissing`, `cardinality`, `rows`) to the chooser. New exports: `coverageOf`, `COVERAGE_SENTENCES`, `SPARSE_SHARE`, `DISTINCT_SHARE`, `DISTINCT_AT_LEAST`, `COLUMN_BETTER`, `COLUMN_ORIGINS`, and the types `Coverage`, `RankContext`, `ColumnBetter`, `ColumnOrigin`. **Behaviour change:** where the new facts are given, the order changes for a column that is sparse, one value, or nearly-all-different text on a category channel, a picture of only one-value columns is no longer proposed, `RANKING_POLICY` has nine rules, and a bar's x now admits a number declared a dimension.
- A column may be named anything, `__proto__`, `constructor` and `toString` included. A CSV file whose header named `__proto__` could not be opened (the typed reader threw), rows handed in as JSON lost that column's cells, so a condition on it counted 0 rows with full confidence, and a row without a column named like an inherited member (`constructor`, `valueOf` …) read that member as its cell. The rule is now one reading law and one writing law, in `vizfootprint/data` (`src/data/rowRecord.ts`). Reading: a cell is a property of the row, and a name that `Object.prototype` also carries is a cell only when the row owns it (`cellOf`, `hasCell`, and `cellReader` for a loop, which decides once per column); the list of such names is read from `Object.prototype` itself (`isInheritedName`). An ordinary name is read as before, so a host's class row whose column is a getter on its prototype is still read. Writing: rows stay plain objects, and a cell is written as the row's own under any name (`setCell`, `cellWriter` for a loop, `rowFromEntries`, `copyRow`); a map keyed by names that is not a row has no prototype (`nameRecord`). The CSV parser, both memory layouts, the wasm engine (which reads Arrow's own `[name, value]` pairs, because Arrow's `toJSON()` drops a `__proto__` field), the folds, the predicate, the derives, the analyses, the session and the UI's marks, frame, sheet and table follow both. The memory engine now decides a filter's test once per walk (`clauseMatcher`, new beside `matchesClause`), so with ordinary column names it is no slower than the code before this change: measured against it at 200,000 rows, a row-layout build and a column-layout read take about the same time and an interval count takes less, and the 100,000-row overview count takes less. A column named like an inherited member takes the careful path and is slower to filter than an ordinary one. Behaviour change: a cell named like an inherited member that a row does not own now reads as missing everywhere, where it read the inherited member (a row without a column named `constructor` read the `Object` function as that cell); and a clause judged in the browser (`clausePredicate`) now keeps a row that lacks a column named `constructor` or `toString` as unjudgeable, like a row lacking any other column, where it dropped it. A host's plain object that already lost a `__proto__` cell hands in a table without that column, and a condition on it is refused by name (`no column "__proto__" in table "t"`). A derived column cannot be named `__proto__`, `constructor` or `prototype`, because the run's state refuses those keys; such an act is now refused by that name instead of for having "produced no values". A formula's functions are a `Map`: `constructor * 2` reads the column `constructor` (it was refused as a function without its arguments), and `toString(v)` is refused as no function of the formula language (it threw a `TypeError`). The studio wizard keeps the declaration of a column named `__proto__` (it was dropped, and later columns inherited it). Parsing a hostile file never changes `Object.prototype`, and a test asserts it.
- Behaviour change: a correlation's default p is now the exact two-sided t test on n − 2 degrees of freedom, `correlationPValue(r, n)` (new in `vizfootprint/analysis`, `src/analysis/tdist.ts`: ln Γ, the regularised incomplete beta by continued fraction, the tail; deterministic, no dependency). `correlationAnalysis` and a declared `correlation` used the large-sample normal approximation with no lower bound on n: r = 0.9796 over 3 rows was p = 0.0000011, where t on one degree of freedom gives about 0.129; two rows were p = 0, a discovery from two points. Where no p exists (fewer than 3 rows, an r that is not finite, |r| above 1) `correlationPValue` answers `undefined`, and the correlation is not tested: the run returns `degenerate-fit` with its n and a new optional `missing: 'p-value'` (`DegenerateResult.missing` is `'fit'` when no honest fit came of the rows, `'p-value'` when the r was computed but no p-value exists; absent means the fit), no hypothesis is emitted, and the false-discovery procedure neither counts it nor rejects it. A caller's `pValue` judge may now answer `undefined` the same way; a host writes a minimum-rows policy as its own judge. `pearson` keeps r inside [−1, 1]: rounding put about one exact line in four at 1.0000000000000002, which the exact test would have refused. `normalApproxPValue` stays exported but no default uses it; where no p exists it returns 1, never 0. New in `vizfootprint/session`: `formatPValue(p)`, the one way a p is put into words (`p = 0.0312`, and `p < 0.0001` below that, never `p = 0`; `no p` for anything `isPValue` refuses). The FDR ledger panel, the compare view and the demos print through it, and the demo says "not tested: no p-value exists for this pair" with the r it computed, where it said "no r computed"; so the ledger's `p=0.0000` now reads `p < 0.0001` and the compare view's `p = 0.004` reads `p = 0.0040`.
- `VizScatter` and `VizLine` keep their marks in three layers (`ui/src/charts/markLayers/`): all the marks, built once for the data, the encoding and the plot's size; the selection; and the hover, found through an index of row id → marks. A hover or a selection change no longer builds every mark again: an untouched mark is handed to React as the same element, so only the marks whose look changed are written. The markup of a chart of up to 10,000 points is unchanged. Past 10,000 points the marks are drawn in batches of 1,000 (32 batches at most, so bigger ones past 32,000 points; a batch is one commit, and holds one stretch of a long series or many whole short ones, so a line of 2,000 series is drawn in as many batches as one series of the same size) on the frame scheduler, which is loaded with a dynamic `import()` on first need (the ES bundles keep it as their own `scheduler.js`; the UMD bundle holds it inline): the marks stand in `<g class="vzf-mark-slice">` groups, the first batch is in the first render, and until the last is in the chart is `aria-busy`, its name ends `— drawing: 40,000 of 120,000 points`, the same words stand in the picture, and a screen reader is told once at the start and once at the end. Selection, hover, counts and words are decided from all the rows throughout; a point that is not drawn yet has no element to point at, and is drawn already in its look when its batch arrives. **Past 10,000 points the whole draw now FINISHES LATER than it did.** A draw in batches pays a browser frame a batch, and each frame that adds marks to an SVG costs the browser time for every mark already in it. On the bench machine, each chart mounted as a host mounts it (`bench/draw/results/2026-12-09-host-one-pass.md` and `…-host-layers.md`): 100,000 points are all drawn after 0.78 s (scatter) and 0.98 s (line), where the one pass took 0.48 s and 0.63 s; a million after 7.6 s and 17.3 s, where it took 4.8 s and 12.6 s. What that buys is the first frame (76 ms and 131 ms at 100,000 points; 0.49 s and 1.3 s at a million, where the one pass showed nothing until it was done) and a page that gets its turn between batches; from about 80,000 points one batch is itself longer than the scheduler's 8 ms budget, so the page is held for that batch and the scheduler logs an overrun for it. A draw that fails or is cancelled stops where it is and says so in the chart's warnings; other data, another encoding or another size cancels the running draw and starts the new picture in the same render. With no browser (a server render) every mark is drawn in one pass. Both charts take an optional `draw` prop (`MarkDrawOptions`: the slice rule, the scheduler, the clock), and a line's end labels appear with its last batch. The point and line renderers keep what they derive from their rows for as long as the rows read the same: every host update reads again the cells the marks are drawn from and compares them with the last reading (one pass over the rows, nothing built), so a hover or a selection from a host keeps the marks, and rows a host changed where they stand (a row pushed onto the same array, a cell edited, the array sorted) are drawn as they now are, as before. A line's series lists its row ids when it first has to say them (the pointer enters its path, or focus lands on it), no longer in the first render. `npm run bench:draw` now mounts each chart through its contract renderer with a voice on `hover`, as a host does, draws the line also as 2,000 short series, and times the first frame and the last batch apart, a hover move, the same rows pushed again, and the longest task of a hover and of a selection change; the runs are in `bench/draw/results/`.
- A frame scheduler, `vizfootprint-ui/scheduler` (`ui/src/scheduler/`), for drawing big data without holding the page. `createScheduler({ frames, budget })` → `startJob(owner, step, { priority, key })`: `step(deadline)` works until the deadline and returns its progress from 0 to 1, and 1 ends the job. A slice steps jobs `hover` first, then `selection`, then `draw`, each at most once, until the slice's deadline (the budget from its start, or the frame source's own if sooner). Every job ends exactly once, as `done`, `cancelled` (its owner's `AbortSignal` aborted, or a newer job took its layer `key`) or `failed` (its step threw or returned no progress, in which case only that job fails), and the end is said on `job.ended`, `job.end()` and the log, with no frame cap and nothing dropped. Priority is strict, with no ageing: a stream of hover jobs starves a draw for as long as it lasts, and a job passed over for `WAITING_LINE_SLICES` (60) slices says so in a `waiting` log line, once per 60 slices. A step past its deadline is logged as an overrun and counted on the end. A frame source that cannot give a slice (its request throws, runs inside itself, or it reports the slice lost through the optional `fail` callback) or a clock that throws or reads no finite time fails the waiting jobs in words and never leaves the scheduler stuck. `scheduler.log()` keeps the newest `LOG_LIMIT` (200) lines and counts the ones let go; it is a report, never the record. When a slice runs and how long it takes are ports passed in explicitly: `FrameSource` with `animationFrame` (the default in a browser), `postTask` (`scheduler.postTask`, or `scheduler.yield`), `idle` (`requestIdleCallback`), `timer` (the default elsewhere) and `manual` (for tests); `BudgetRule` with `fixed` (default `FRAME_BUDGET_MS`, 8 ms, half a 60 Hz frame) and `adaptive`. No adapter touches `window`; each asks `typeof` for its global. `checkSchedulerAdapter(adapter, cases)` checks a host's own frame source against the port's laws, one step per law, in sentences, like `checkLayerAdapter`. Framework-free and on its own door, imported statically by nothing else in the package, so a chart loads it with `import()` only when it has a big draw. `VizScatter` and `VizLine` use it for a draw of more than 10,000 points (their own entry in this release).
- A speed test for drawing (`npm run bench:draw`, `bench/draw/`): it mounts `VizScatter`, `VizLine` and `VizHistogram` in headless Chromium at 10,000, 100,000 and 1,000,000 seeded rows, one fresh page per run, and times the first draw (to the marks in the DOM and to the next painted frame), the longest main-thread task during it, and one hover and one selection change on the drawn chart. Each phase checks the DOM afterwards (every mark drawn, a hovered mark, the expected number of dimmed or outlined marks), and a refusal, a page error, a wrong mark count, a crash or a timeout is reported in words, never as a number; a deliberate 80 ms block checks the long-task detector first. It writes `bench/draw/results/<date>.json` and `.md` with the machine, Chromium and Node beside the median and range of the runs. It is not part of the test run; its data generator, arithmetic and table are tested in `bench/draw/draw.test.ts`. The checked-in results are one machine's run on today's charts, before any frame scheduler: on it every chart drew at every size, the scatter's first draw at a million rows took about 4.4 s to paint and the line's about 7.6 s, each in one main-thread task of about 2.6 s and 6.1 s, while the 40-bar histogram stayed near 0.1 s.

## 4.12.0 — 2026-12-06

- A story example (`examples/story`) builds a scrolling data story as one self-contained HTML file. It uses the story page door (`StoryPage` and the payload codec) and generated example data: a seeded tool-library loan table, which the page says is generated in its first lines. Six bookmarked beats move four live charts:
  - a filter;
  - grouped bars and overlaid histograms by branch;
  - a selection, shown on a timeline with two shaded bands (the loans kept past the limit, the season) and an arrow to the longest loan, each note's words in empty space, never over a loan;
  - a picture panel of an invented sketch map.

  Each beat's words are the dashboard's described caption. Their mentions cite commits, bookmarks and saved selections, and every phrase about a set of rows cites a saved selection. The words and the charts are linked both ways, through the page's one dashboard hover: pointing at or focusing a phrase that cites a saved selection lights its rows on the histogram, the bars and the timeline's points (all, or dashed for a bar or bin holding only some of them), and says in words the rows the live filter removed, per view; pointing at a bar, a bin or a point marks the phrases about its rows. The picture panel holds no rows and stays unlit. Commit and bookmark phrases are click-to-seek links and light nothing. `npm run build:story` writes the page (about 1.5 MB, no network). Its test opens the built file in jsdom and checks the file has no external URLs, every beat, every citation and claim, the synthetic-data sentence, and the linking both ways; a second test opens it in headless Chromium at 390, 800, 1024 and 1280 px and checks there is no sideways scroll, no chart is refused, every chart is drawn inside its box (the timeline shows its warnings behind a badge), and no note's words, arrowhead or line, nor the badge, lie over a loan. Below 821 px the scroll lens is one column. `npm run typecheck:examples` now types it too.
- Behaviour change: the story stage (`StoryStage`, so `StoryPage` too) draws a beat's words itself when they cite anything, so their phrases are controls rather than Markdown text: a phrase citing a saved selection is linked to the charts exactly as the strip's citation is (pointing or focus lights its rows, a press pins them, the charts pointing at its rows mark it `all` or `some`, and its tooltip and `aria-description` say what each view draws of them); a phrase citing a commit or a bookmark the story landed is a click-to-seek button (`data-vzf-seek`) that moves the stage there; a phrase whose ref the story dropped stays words, its tooltip saying why. What a section whose words cite something loses: its words are drawn as text, with only `**bold**` and `` `code` `` kept, as the dashboard's `ProseText` draws a note's words. Everything else Markdown would have made of them is not made: `*italic*`, backslash escapes, entities such as `&amp;` and links print as typed, and blank-line paragraphs run together into the slot's one paragraph. A section whose words cite nothing is printed as Markdown, as before, and the steps under the words stay Markdown in every section. Every cursor move reads a saved phrase's rows again; while they are read the phrase stays the same button, `aria-disabled` and saying so, so focus never drops to the page. A pin lasts while its section is the active beat: scrolling to another section's beat lets it go, and the phrase that held it is not lit again by the focus a click left on it, while the phrases of the beat being entered keep a focus a Tab put there, or a pointer resting there. A strip citation is a phrase of its section, so the strip lets go of its pin and held focus by the same rule while its button stays focused, also when the citation at its place changes kind at the next beat (a saved selection's toggle and a seek are the same `<button>`, so React keeps the element). Hover and a pin are never recorded. New in `vizfootprint-ui/story`: `storyBody(bookmarks, drawn?)`, the post's body (`toStory`'s `bodyMd` is `storyBody(post.bookmarks)`) with the words of the sections a page draws itself left out, and `STORY_SLOTS`, the slots a section prints. New in `vizfootprint-ui`: `marksBetween(text, from, to)`, `ProseText`'s marks for one stretch of a text.
- A linked phrase whose saved rows are being read again (`useSavedRows` asks the session again when the cursor moves) now answers `reading` from `useLinkedPhrases` instead of `undefined`: handlers that keep the pointer and focus it holds while saying nothing (new `HoverVoice.pending`, so a phrase still focused or pointed at when its rows arrive is lit with them; entering or focusing a pending mark never takes back the hover another mark holds, and a live mark still says its own ids on enter and focus, as before), no look, a pin whose press does nothing, and `aria-pressed` still true when the phrase holds the text's pin. A host keeps the same element on screen, so focus stays where it was. A pin on the phrase is taken off the charts while the rows are read, so the rows of the moment the reader left are never lit as current, and is pinned again with the new rows when they arrive, unless another text pinned meanwhile. Before, the phrase answered `undefined` for that moment, a host swapped its button for a span and back, focus dropped to the page and the pin was let go. `PhraseLink` draws the same markup as before. New: `useLinkedPhrases(linking, { active })` says whether the text's moment is the current one (a story's section while it is the active beat; absent means always active). When `active` goes from true to false, the text lets its pin go and its voice forgets the pointer and focus it holds (new `HoverVoice.forget(takeBack?)`), so a phrase that kept focus after its moment ended (the click that pinned it leaves it there) is not lit again when later rows arrive; only a fresh pointer or focus lights it. Becoming active does nothing, so a focus a Tab just put on the next moment's phrase, or a pointer resting there, stays lit. The take-back is the text's own: a hover a chart put on the dashboard since the text spoke is left alone. Also the `LinkedPhrasesOptions` type. `PhraseLinking.rowsOf` may be `undefined`: `usePhraseLinking` with no source says so, and its saved phrases are plain words, never `reading` (a page whose session has no `savedRows` keeps the words it had).
- A chart's warning badge (`warningPlacement: 'badge'`) marks its button `data-vzf-disclosure`: pressing it only shows or hides words the page already holds, so it records nothing, like a hover. The story stage's read-only guard lets a press (click, Enter, Space) on a marked control through, so the badge opens on a story's stage; every other press on the stage is still swallowed and lands no commit. Before, the guard swallowed the badge's press with the rest and its list could not be opened in the story lens.
- Behaviour change: a histogram, bar, scatter, line, box plot or heatmap given too little width or height to draw its plot readably is refused in words naming what is missing and the size that draws, for example `this scatter plot is 320 px wide and 63 px tall, too short to draw its plot readably — give it a height of at least 86 px at this width.` It used to draw anyway: with too little height its plot-high columns, brush and plot at no height or a negative one (a browser logs `<rect> attribute height: A negative value is not valid`); with too little width a histogram's bins mirrored, a bar chart's bars 0 px wide and a scatter plot's x backwards; and a little above that, axis labels on each other (a scatter plot 63 px tall drew its y labels 0.9 px apart). Each axis has room when its plot is at least 24 px long (two lines of tick text and their gap) and, on a number or date axis, the labels the chart draws along it keep the axes' gap, asked of the chart's own tick rule. A band's labels (a bar's categories, a band line's) are not judged: they slant and shorten to their slots and can still stand on each other when the slots are narrow (a 200-category bar 420 px wide draws them 1.8 px apart), which only the crowded-marks sentence says. The floors with no notes and the other side 320 px: histogram 104 × 92 px, bar 76 × 92, scatter 94 × 86, line over two dates 194 × 86, box plot 88 × 88, heatmap over two rows 100 × 108; notes the chart draws itself, a group key or a legend add their room. The sentence is drawn in the chart's place and listed in its warning list, beside the chart's other warnings. It names the size the host set: inside a plain view or a frame, the view's size, and the least view size that draws once the warning list, the frame's margins and the chart's own notes, key or legend have taken their room (`ui/src/charts/refusal/viewRoom.tsx`, the layout the view draws by). The size named is the least that draws: it is measured on the layout that will draw, without the refusal's own list line (it goes once the size is met), the least width first and then the least height at that width, and only a side that is short is named. A height is said at its width (`at this width`, `at that width`), because a wider chart can need less: its notes, key or labels wrap onto fewer lines. So a scatter plot at 60 × 90 asks only for a width of 94 px, and a one-bar chart at 60 × 60 for 76 × 92. One owner decides for every chart (`ui/src/charts/refusal/plotRoom.ts`). A chart given room draws the same markup as before.
- `CockpitChart.minWidth`: the least width a chart draws in, as its refusal names it. On the desktop flow band the cockpit searches every split of the charts, in order, into contiguous rows, and takes the fewest rows that give every chart its width. A tie goes to the split whose tightest chart has the most room to spare (`ui/src/layout/flowRows.ts`). Each row is shared by weight, and the rows share the band's height, so the cockpit still never scrolls. Without `minWidth`, or while every chart already has its width, the band is the one weighted row it was. The mobile carousel is unchanged; the grid and the focus rail honour the same widths (below). Only the width is asked: at a narrow or short window (the gallery at 702 × 640 or 900 × 500) the rows can still leave a chart too short, and it is refused for its height. The gallery declares its charts' least widths. At its 1180 × 640 desktop viewport its nine charts now sit on two rows and each draws; before, the line, histogram, heatmap and box plot were refused at 83–104 px wide.
- The cockpit's focus rail draws each thumbnail as a picture of the live chart. The chart is drawn at a size it draws in and scaled down to its slot (`ChartFrame` · `thumbnail`): at least its `minWidth` wide, and at least the larger of its new `CockpitChart.minHeight` (the twin of `minWidth`, declared from the chart's own refusal) and `THUMBNAIL_DRAW_HEIGHT` (160 px) tall. Before, a plot chart in a 103 × 74 slot was refused, and the rail showed refusals cut to a few words. A chart is still refused on the rail, scaled, only when its host declared less than it needs. The thumbnail is inert: no brush or tab stop reaches the scaled drawing, and the rail's overlay button still swaps the hero. Every `ChartFrame` now draws its chart inside one wrapper (`.vzf-chart-scale`, filling the frame), so a chart never remounts when it becomes a thumbnail.
- The cockpit's grid preset keeps equal cells, but a column holding a chart with a `minWidth` is never narrower than that width. When those widths do not fit, it takes the most columns that do (`ui/src/layout/gridColumns.ts`). Before, the gallery's grid at 1180 × 640 gave the line 191 px, and it was refused. Without `minWidth` the grid's template is the one it had.
- A `ChartFrame` given a `layout` (the cockpit names each cell's) never draws its chart at a size from a layout it has left. Until it has measured its new box, before paint, it keeps what it last drew. Before, leaving Focus for Flow mounted the rail's plot charts for a moment at their stale 103 × 74, each as a refusal.
- A histogram's or heatmap's edge labels no longer stand on each other when its buckets are of unequal width on the axis (a logarithmic axis over buckets of equal steps, or buckets given by hand): a stepped label that would crowd the label before it is dropped, as one that would crowd the last edge already was. Before, stepping spaced the labels a label width apart only for equally wide buckets. One function draws both charts' edge ticks (`ui/src/charts/edgeTicks.ts`). Buckets of equal width draw the same labels as before.
- A selected bin of an overlaid (grouped) histogram is now outlined round its tallest group, with an ink stroke and no fill, under the group outlines: the ungrouped histogram's selection. It used to be a column the plot's full height, filled with 8% ink and stroked 2 px, over every group in it. The bin's column keeps `aria-pressed` and loses the `vzf-selected` class and its stylesheet rule (`.vzf-hist-hit.vzf-selected`); the outline is `rect.vzf-hist-selected`. The outline is never shorter than 4 px (`MIN_SELECTED_HEIGHT`), so a selected bin whose groups all count zero is seen selected as a short outline on the baseline. A grouped histogram with no selection draws the same markup as before.
- A selected bin of the ordinary histogram that counts nothing is now seen selected: it wears a 4 px ink outline on the baseline (`rect.vzf-hist-selected`, `ui/src/charts/selectedBin.tsx`, shared with the overlaid histogram). Its bar has no height, and a browser draws no rect of no height, stroke and all, so its selection was invisible. A selected bar of 4 px or more carries its own stroke as before, and a histogram with no selection draws the same markup.
- A picture's caption (`imageRenderer`) puts its source line, its version line and its moved line in paragraphs of their own, styled as a caption (`.vzf-picture-caption`: small, soft ink). They used to be `<span>`s with no separator, so the source sentence ran into the provenance (`…a real place.resource "sketch" · version …`), on screen and in the figure's accessible name. The version line is now written for a reader without losing anything: a content-hash version is shown by its first 8 hex digits (`resource-sha256:4faf1a2b…`) with the whole value in the span's `title` and `data-version`, and in a `<details>` disclosure beneath the line, summary "full version" (`details.vzf-picture-full-version`), which a keyboard focuses and a screen reader announces, where a `title` reaches a mouse alone; and the read time is said in the reader's locale, to the minute, with its zone, inside `<time datetime>` holding the ISO text as given. A read time that is not an ISO 8601 instant with its zone is shown as given. Tests or hosts that read `figcaption > span` read `figcaption > p` now.
- Linked phrases: words linked to the charts both ways, through the one hover owner. Pointing at, or focusing, a phrase that cites a saved selection sets the dashboard's hover to the rows that selection holds, ON ITS TABLE, and every chart on that table draws them by the shared rule (a solid outline only when every row of a mark is hovered, dashed when only some); a chart on another table lights the same rows only when a relation the session holds carries them there, never by a bare id; leaving or blurring clears it. When the charts hover rows, every phrase citing a saved selection that holds any of them on the hover's table is marked the same way, and says it in its `aria-description` (`2 of 4 rows of this phrase are pointed at`). What the views draw of a phrase's rows is said per view, from each view's own window, so a view whose own clause is left off is never said to filter its rows out (`lit on 2 of 3 views; on "loans by month" 3 of 5 rows are filtered out`), and the phrase still lights every row it holds. A view left dark says why, per view (`not lit on "loans": no relation to "books"`; `more than one relation to "books", so its rows are ambiguous`; `its table "acts" is not a table at this moment`; `no row of "loans" is joined to them`). A row that stands for more rows than the selection holds, such as an aggregate's group of which it holds some, is drawn `some`, never `all`, and said (`on "by shelf" 1 of 2 rows is only partly in it`). A phrase citing a commit or a bookmark lights nothing and stays a click-to-seek link; a dropped ref stays plain words, as before. A touch tap never hovers, so it only clicks. Hover is never recorded. New in `vizfootprint-ui`: the hover on a named table, `hoverOn` (its wholly hovered ids, what an ids-only renderer is handed), `partlyOn`, `rowsOn` and `hoverPortOn` (`TableHover`, `HoverState`); `hoverPort` takes the ids hovered only in part as a third argument (`HoverPort.partly`), and `markHover` counts them (`MarkHover.partly`): such a mark is `some` and its words say `hovered only in part`; `createDashboardHover` and `useDashboardHover` (the dashboard's one hover; `DashboardHover`); `viewTableOf` (the table a view or layer draws); `usePhraseLinking`, `useSavedRows` and `savedRowsWhen` (`PhraseLinking`, `SavedRowsSource`); `useLinkedPhrases` and `bothHandlers` (`LinkedPhrase`, with `pin`, a press that keeps the rows lit: `PhrasePin`); and `phraseRows`, `drawnWords`, `filteredWords`, `partlyWords`, `pointedWords` (`PhraseRows`). Renderer protocol 2.2 adds `RenderState.hoverPartly`, the hovered row ids that are hovered only in part; `RenderState.hover` lists only the wholly hovered ids, and `renderHoverOn(hover, table)` fills both from the dashboard's hover. The first-party renderers (scatter, line, bar, histogram, plain view and every layer of a frame) draw such a row `some` and say `hovered only in part`. A 2.1 renderer still binds and ignores the field: it draws those rows unhovered, never as wholly hovered. A host that pushes none draws byte-identically. The hello of every renderer now says `2.2`, so the ten hello fingerprints change in the version string only. The dashboard's hover now holds a PIN beneath the transient hover (`DashboardHover · pin` / `pinned`, `useDashboardPin`, `HoverPin`; `PhraseLinking` gains `pinned` and `setPin`): a chart's or a phrase's hover shows over a pin while it lasts, and when it ends the pinned rows return; only a second press, Escape, the phrase undrawn (a seek) or its text unmounting lets the pin go, and `aria-pressed` is read from the dashboard's pin, so it is true exactly while those rows are pinned. `ProseText` and `NoteCell` take an optional `linking`, `PhraseLink` an optional `linked`; without them the markup is unchanged.
- `session.savedRows(savedId)` reads the rows a saved selection holds, for a pointer, through the same window read `viewQuery` uses (its version check and its `notJudged`): the default table's rows that pass every condition, one id per row by the ids a window names rows by (`rowIds`); the same rows on each other table one relation the session holds carries them to, by that table's own ids (`related` — a table no relation joins, or two relations join, gets none; `partly` lists the rows there that stand for more rows than the selection holds, such as an aggregate's group of which it holds some); and per view that draws rows, how many of them its own window keeps, and how many of those are only partly in it (`views`), or why it draws none (`unrelated`, `ambiguous`, `not-here`). Nothing lands. A picture whose rows cannot be read exactly is refused in words with a code (`not-held`, `empty`, `view`, `other-table`, `walk`, `unreadable`, `column`, `too-many`, `engine`, `version-moved`), never answered with fewer rows; past `SAVED_ROWS_LIMIT` (10,000) rows on any table it is refused. `vizfootprint/session` exports `SAVED_ROWS_LIMIT`, `SavedRowsResult`, `SavedRowsRefusal`, `SavedRowsRelated` and `SavedRowsInView`. `StoryPageSession` gains an optional `savedRows`.
- The `Sheet` takes `hover`, the dashboard's hover on a named table, and reads it on its own `table`: a row whose id is there wears the hover look and says `hovered` in its description; a grid with no `table` lights nothing.
- The studio's desk holds the dashboard's one hover and puts it on its projection (`desk.hover`, `desk.setHover`, and `desk.hoverPortOf(viewId)`, the port to hand each chart: it reads the hover on the table that view draws). `DeskProps` gains `hover` (share one beyond the desk) and `savedRows` (the session, so a note's phrases light the charts); `DeskFigure` takes `hover`. `StoryStage` takes `linking`, which links the strip's citations of saved selections to the stage's charts (a linked citation is a toggle button: pointing or focus lights its rows, and a press, a tap on touch or Enter / Space on the keyboard, pins them lit until it is pressed again or Escape; `aria-pressed` says so, and its `aria-description` reads its visible tooltip, then the views' words. A citation whose rows the session refused stays the name, its tooltip adding why. A pin is never recorded); `StoryPage` holds the page's one hover, hands it to both lenses on `StoryLens.hover` with `StoryLens.savedRows`, and links the strip.

## 4.11.0 — 2026-12-06

- `checkLayerAdapter(adapter, cases)` checks any layer adapter against the laws of the layer port, in the adapter's own test suite, beside `runConformance` for a whole-chart renderer. Each case (rows, bindings, spec and, optionally, the frame's scales) is drawn through `layeredRenderer`, with the adapter alone in its list, into a real `<g>`, and the report gives one step per check with a sentence, never a throw: the adapter and every case are read once, guarded, so `null`, a Proxy, a throwing getter or a field of the wrong type is a sentence in `draws` and the other cases are still judged. The steps: `draws` (every case draws; a throw from any hook is reported, including `unmount` and a timer or frame it set, which the frame contains silently), `callbacks` (law 1: no act while drawn, during a reader's hover — every pointer, mouse and focus event of it — or as it unmounts; a click, from pointer down to click, emits only kinds its facts declare, with nothing beside `rawValue` and `encoding`), `warnings` (law 2: each report a list of sentences, none on the console or drawn in its box, and a case marked `cannotDraw` said in the frame's list), `words` (law 3: words for the first draw and the update, the same each time, holding the case's `words`, and the mount's accessible name), `facts` (law 4: every field present and typed, for the rows and the next rows, channels the layer binds, the same answer twice and the same capabilities with no rows, a readable `extent`), `hover` (law 5: under the case's host hover, the elements wearing `data-hovered="all"` and `"some"` are the ones it names, and none once cleared) and `lifecycle` (while watched — its hooks, the hover, the click and the timers it set in them — no write outside its `<g>`; an update draws what a fresh mount draws; unmount leaves no node in its `<g>`, no listener and no running interval or self-renewing timer). Timers, intervals, animation frames and microtasks the adapter sets while watched are never armed: each phase ends by running them, whatever their delay, so a deferred act is caught and said as what it was ("from a timer it set on a pointer hover"), and a click's debounced emit is still a click's. A timer handler that is not a function is never run, and said. An act from work the check did not see begin (a promise's continuation, a timer set outside its watch) is never guessed into a phase: it is reported as deferred work the check could not tie to a phase. The check never waits on the page's timers (it settles on a `MessageChannel` turn), so it finishes under `vi.useFakeTimers()` without advancing them. What each step can check only in part is listed in its README. The library's five kinds and the notes layer pass it. `LayerConformanceCase`, `LayerConformanceReport`, `LayerConformanceStep` and `LayerConformanceStepName` are exported with it. `markHover`, `hoverAttrs`, `hoverWords` and the `MarkHover` type, the one hover rule the charts use, are now exported too, so a layer adapter can draw a partial hover the same way.
- A sequence-logo example (`examples/figure-adapters/sequenceLogo`) is a layer adapter written only against the package's public exports: positions on a band, letters stacked by information content in bits (WebLogo's and logomaker's convention), each letter drawn as itself in its colour, a position-by-position description, positions it cannot draw (frequencies that do not sum to 1 within ±0.01, a letter outside the alphabet) and gaps said in the frame's warning list; frequencies within the tolerance are divided by their sum first, so no stack rises above log2 of the alphabet's size. Its test runs `checkLayerAdapter` against the built package, and `npm run typecheck:examples` (a new CI step) types it against the built declarations. Its README says how to write an adapter, and how a molecule viewer would go on the whole-chart port instead.
- A bar or histogram can bind a `group` channel. A bar places each category's bars side by side in its band, one sub-slot per group (Vega-Lite's `xOffset`, ggplot2's `position_dodge`); a histogram draws each group's bins over the shared edges as an outline step with no fill, in its own dash as well as its own colour (Observable Plot's `rectY` + `binX` with `stroke`, ggplot2's `geom_step`). Rows arrive host-aggregated, one per category (or bin) and group. A group is its value with its type (SameValueZero; a date by its instant), decided by one owner in the library, `groupValueOf` (`vizfootprint/def`, with `groupList` and `GROUP_CHANNEL`). So `1` and `"1"` are two groups; because they print alike the chart is refused in words naming both, rather than drawing one bar for two rows. Across layers, alike values, or grouped layers bound to different columns, refuse the frame in words naming the layers, and the frame's key lists each group once under the grouped column (`FrameSeriesKey` gains an optional `heading` for a key the whole frame shares). `frameDomains` now folds the `group` channel as a list of its groups whatever the column's type (a number or date column too, sorted, over the table by default), `viewFrameFor` folds it for every plain view that binds it even when nothing was declared, and the renderers hand that list to every grouped layer as the new `ChartDomain.groups`. So a group keeps its sub-slot and hue across row orders, layers and filters; only a host passing rows by hand with no domain falls back to the rows' groups, sorted. Rows no group stands for are said in true words: no value (null), empty text, or a value no group can stand for, named (NaN, Infinity, Invalid Date). An object or array group value refuses the chart: a group value must be text, a number, a boolean or a date. A category with no row for a group leaves that place empty, a group of the list with no row is said in the chart's name, and a group with no row for a bin breaks its step there. Two rows for one category and group (or two bins for one group and pair of edges) draw the first and name the rest in the warning list. Groups whose bin edges differ (one group's 0–10 against another's 5–15) are refused in words naming the groups and edges, never drawn as overlapping columns. Each group wears a hue of a new eight-hue group palette, theme tokens `colors.groupBlue` … `colors.groupRed` (`--vzf-group-blue` … `--vzf-group-red`) with their own dark values, or the host's `colorOf(group)`. Each group is named in words: a key in the chart's own box (beside the plot on a frame, through the adapter's `seriesKey`, whose `FrameSeriesKey` gains an optional `dashOf`), every bar's accessible name (`East, 2024: 12 — selects East`), every histogram column's name, the chart's name and the layer's `describe`. More than `MAX_GROUPS` (8) groups are refused in words with the count; rows no group stands for are not drawn, and are counted and said in the warning list; a group past the fourth is drawn with a solid outline and said; a histogram sent a highlighted count while grouped says it does not draw it. A press still selects the category (or a bin's interval): a point clause carries one field. `VizBar` and `VizHistogram` take `groupField` (and `groupKey`), a datum takes `group`; `histogramRenderer` takes `colorOf`. `LayerAdapter.describe` is now handed the layer's bindings as an optional third argument. `viz.chart_kinds` lists `group` as an optional discrete channel of `bar` and `histogram`, never proposed. A chart that binds no `group` renders the same markup as before.
- A view with layers can declare notes on its chart, as data: `encodings[i].notes` holds `{ kind: 'text', at: { x?, y? }, text }`, `{ kind: 'arrow', from: { x, y }, to: { x, y }, text }` and `{ kind: 'region', x: [a, b] | y: [a, b], label }`, with coordinates as data values on the frame's own axes (a number, a category, a date as an ISO string). `src/def/notes.ts` owns the rules: the door refuses a malformed note with its path (the words need a visible character, the rule a picture's `alt` keeps, now in `src/name/visible.ts`), refuses notes on a view with no layers (with the way to draw them) or on a network, and refuses a list of more than `MAX_NOTES` (50) in words with its count, never cutting it short (a longer list is data, drawn as a layer from a table). The revision covers the notes; no act writes them. The session overview projects them verbatim on `views[].notes`, as it projects `frame`, and the ui adapter carries them on `ViewView.notes`. `vizfootprint/def` exports `NoteDecl`, `TextNote`, `ArrowNote`, `RegionNote`, `NoteValue`, `NotePoint`, `NOTE_KINDS`, `MAX_NOTES`, `noteListProblems`, `noteProblems` and `noteWords`.
- Renderer protocol 2.1 adds `RenderState.notes`: a host passes the view's notes as the overview serves them, the way it passes `layers`, and `layeredRenderer` draws them above every data layer, through `notesLayer`, a framework-free adapter on the layer port that the frame adds itself. A 2.0 renderer ignores the field and a host that pushes none draws byte-identically; the hello of every renderer now says `2.1`. A note stands where a mark of the same value stands, on a number, logarithmic, date or band axis. A note the axis cannot place (a category not on the band, a value outside declared bounds, zero or a negative number on a logarithmic axis, a date it cannot read, a value outside the span the axis is drawn on) is not drawn and is a warning in the frame's warning list, naming the note. On a number or date axis with no declared bounds a note the frame can draw widens the shared scale to hold it, through a new optional `LayerFacts.extent` any adapter may declare (one `ExtentMark` per thing it draws by data value); a mark with any value its axis cannot place moves no axis, on either side. A note's words stay inside the plot, decided from their real extent: each placement is measured in the browser (`getBBox`), and at an edge the words are anchored at their other end or set on their other side (the frame-anchor practice of d3-annotation and Observable Plot); words wider or taller than the plot are drawn cut at its edge and said in the warnings. Where nothing is laid out, an estimate of one em a character decides, so a cut is never hidden. Each note's words carry their own `direction` (their first strong letter), so a right-to-left label stays in its band and a `dir="rtl"` page does not turn a left-to-right anchor round. A note that cannot be placed names every reason, each once. The notes layer's accessible name lists every note; it takes no pointer, emits nothing and never records. Its elements carry `vzf-chart-note…` classes, which no stylesheet rule reaches. `VizFrame` takes an optional `overlay`, drawn above its layers over the plot box. A frame with no notes renders the same markup as before.
- A frame's layers are drawn through a layer port (`ui/src/contract/layers`). A `LayerAdapter` names the `kind` it draws, checks its spec, answers in `facts` everything the frame asks about that kind (the channels its axes bind, a band or a run on x, a count on y, its margin, capabilities, the two-scale edge it may take, and its own refusal sentences), says the layer in words (`describe`, the accessible name of its mount), and draws into the SVG `<g>` the frame gives it (`mount(g, draw, spec, context)` → `update`, `unmount`), with no framework required; its warnings go to the frame's warning collection through `context.report`. `layeredRenderer({ adapters })` draws with the list it is passed; the default is `defaultLayerAdapters`, the library's line, bar, point, histogram and box plot, which keep their React marks behind one bridge and draw byte-identical markup. A kind no adapter in the list draws is refused in words; a library kind left out of a passed list is told to pass its adapter. A throw from an adapter's `check`, `facts`, `describe`, `seriesKey`, `mount` or `update` replaces that layer alone with a sentence, in its place and in the warning list, and the other layers still draw; so does a `describe` with no words, or `facts` that put an axis on a channel other than the one the layer binds for it (`facts` is handed the layer's bindings). A bar bound on `x` instead of `category` (a layer declared `channels: ['x', 'y']`) now draws its slots from that column and stands on the frame's x; it used to read a column named `category`, and a frame beside a line refused it. The plain `barRenderer` handed `{ x: 'k' }` likewise draws the categories of `k` and emits `field: 'k'`; it used to label every slot `undefined` and emit `rawValue: 'undefined'` on `field: 'category'`. The frame no longer asks a kind's name: the y-target check reads whether a layer's y is a count, and the date-order note whether it reads its dates as text, so an adapter named `bar` or `line` inherits neither. Behaviour change: a histogram's y target is no longer checked against the cells of its bound y column, which it never draws (its y is its count, as a bar's already was). `LayerAdapter`, `LayerFacts` (and the types in their signatures, `LayerContext`, `MarkDraw` and `FrameSeriesKey` among them) and `defaultLayerAdapters` are exported from the contract. `VizFrame` layers take an optional `pad` and `countY`, so a kind the frame does not know can be placed; such a layer without a pad is refused in words. `VizFrameLayer.kind` is now typed `string`: code that reads it back as `FrameChartKind` narrows it with `isFrameChartKind`.
- A definition can declare pictures: `pictures: [{ viewId, resource, type, alt, source }]` draws a declared resource as an image in its own view. `type` is one of `png`, `jpeg`, `webp`, `svg`. `alt` (a text description) and `source` (who made it, where it comes from) are required, and the def door refuses a missing or blank one with a sentence naming the path. It also refuses an undeclared view or resource, two pictures for one view, a picture view with an encoding, and a png, jpeg or webp on a `text` resource. `pictureProblems`, `pictureFormatRefusal`, `PICTURE_TYPES` and the `PictureDecl` and `PictureType` types are exported from `vizfootprint/def`. A definition without `pictures` is judged as before.
- `imageRenderer({ picture, heldVersion? })` draws a picture on the renderer contract, from the bytes on the handshake's `resources`. The image is an `<img alt>` with `draggable=false`, never inline markup. An SVG is drawn from a `data:image/svg+xml;base64,` URL and never from a same-origin `blob:` URL, so opening it in a new tab cannot run its script in the page's origin. A png, jpeg or webp uses an object URL, revoked at unmount. It fills the host's box with `object-fit: contain`. Its caption shows the source line and the resource version it draws, and says when `heldVersion` reports that the resource has moved since. The bytes are checked against the declared type, and every way the picture cannot be drawn is a sentence in the panel. It declares no capability and emits nothing. `viz.chart_kinds` lists `image` with its two options. An SVG past `SVG_MAX_BYTES` (1,572,843 bytes, the largest whose `data:` URL fits Chromium's 2 MiB URL limit) is refused in words naming its size. When nothing is drawn, the caption says which version could not be drawn instead of crediting a drawn picture.
- A picture view makes no selection. `voiceOf` returns an empty voice for it, the session refuses every selection on it with `guard-failed` and a sentence, and the overview row says `selectionKinds: []`, `canProbe: false` and `silent: { reason: 'picture' }` (`ViewSilence.reason` gains `'picture'`). The link graph marks it `picture: true`, mints no edge into or out of it, and refuses a declared edge naming it. A capability that declares `canProbe: true` or `encodings` for a picture view is refused at build. An `alt` or `source` with no visible character (white space, zero-width or other format characters, controls such as NUL) is refused like an empty one. `quote` and `pictureSelectionRefusal` are exported from `vizfootprint/def`.

## 4.10.0 — 2026-12-05

- Behaviour change: a plain scatter, line, bar, histogram or box plot drawn through its renderer now shows a warning list above its plot when it has a warning. The list includes values outside an axis's given span, marks a pointer cannot separate, values a logarithmic axis cannot place, and a refused zero guide. These used to be drawn as text in the picture and named in the chart's accessible name. The list now carries them. It stands above the chart, at most a third of the view's height, and scrolls past that. The view stays inside the size its host gave it. The list box is one line per entry, at most a third of the view, and a longer entry scrolls inside it. The chart is drawn shorter by that box. The chart is never remounted when a warning comes or goes, and a view with no warning renders the same markup as 4.9.0.
- A mounted frame now lists its layers' logarithm and zero-guide sentences, and its own zero-guide refusal, in its warning list. Before, these were drawn as text in the picture. The frame's own refusal comes first and names no layer, and it is no longer part of the frame's accessible name. A frame rendered to static HTML keeps the refusal in its margin and its name until it mounts.
- A chart used directly (`VizScatter`, `VizLine`, `VizBar`, `VizHistogram`, `VizBoxPlot`, `VizHeatmap`) draws all its notes in one left-aligned stack in its top margin. With more than one line, the top margin grows and the plot is shorter. Before, some notes were drawn inside the plot or over axis labels, for example the line chart's crowded-marks sentence just above its x axis. The room is decided before the first render, so static HTML is laid out the same way.
- A host can pass `warningPlacement: 'badge'` to `VizFrame`, the layered renderer, and the scatter, line, bar, histogram and box plot renderers. The badge is a button, such as "2 warnings", in the top-right corner of the plot. It opens the same list over the plot, so the plot keeps its full size. A press outside, Escape, or moving focus away closes it. The default is `'list'`. Any other value is treated as `'list'`, the same rule `brushAxis` follows.
- The default ranking policy (`RANKING_POLICY`) offers a column whose every value is the same, in at least two cells, last on every channel, behind every preferred column and every column no rule names, with its own sentence. Missing cells (null, undefined, an empty CSV cell, `NaN`, an invalid Date) are not values; a text placeholder such as `"NA"` is. It reads two new facts, `cardinality` (distinct non-missing values) and `nonMissing` (cells holding a value): `describeTable` reports them, a `FitColumn` carries them, and the column facet copies them. A column nobody counted ranks as before. `ColumnDescription.nonMissing` is always present, so a hand-built `ColumnDescription` needs it. This changes the default ORDER only: which columns fit, and every refusal sentence, are unchanged, and no API was removed. `placeIn` now returns rank `7` rather than `6` for a declared identifier, because the identifier rule is one place further down the list; identifiers are still offered last.
- The scatter, line, bar and histogram renderers now speak the contract's `hover` both ways, through one shared rule (`ui/src/charts/hover`). A mark any of whose rows is in `RenderState.hover` wears an outline, solid only when every one of its rows is hovered and dashed when only some are; a line's path is widened, and long-dashed as well when only some of its rows are. The count is of rows, not of distinct ids: a row with no id keeps its mark partly hovered, and a bar or bin that counts more rows than it lists says `at least 2 of 14 rows hovered`. A bar, a bin, a line path and a line series button say how many in their accessible name, for example `select East (3) — 1 of 3 rows hovered`. The pointer entering a mark, or keyboard focus on a bar, a bin or a line series button, calls `hover` with the mark's row ids. Leaving or blurring calls `hover` with whatever mark still has the pointer or focus, else `null`; a chart whose hovered mark disappears in an update, or that is unmounted, calls `hover(null)` once. A touch pointer calls nothing, and neither does the focus its tap lands. A point or a line reads a row's id from `idField` (default `'id'`, new on the line renderer); a bar or bin reads the ids the host lists on `rowIdsField` (default `'rowIds'`, new). Only a string is an id, so `1` and `'1'` are never the same row; a row without a string id is never drawn hovered and calls nothing. A frame's layers read the frame's one hover and speak through their own bundles. Hover still records nothing, and with `hover: null` every chart renders the markup it rendered before. `viz.chart_kinds` lists the two new settings. `hoverPort` and the `HoverPort` and `HoverRows` types are exported for charts used directly.

## 4.9.0 — 2026-12-05

- A host can set `brushAxis` to `y` on a scatter chart or point layer to select a numeric interval on its vertical axis. The default brush still selects on x.

## 4.8.1 — 2026-12-05

- With series selection enabled, a displayed line legend selects its series by click or keyboard.

## 4.8.0 — 2026-12-05

- Hosts can opt separate stock line views into one inferred quantitative x scale. Each view retains its own guide and interactions.

## 4.7.0 — 2026-12-05

- Line charts can show series names at their last drawn ends. Captions that fit stay inside the plot, and the chart description includes the names when space is tight.

## 4.6.0 — 2026-12-05

- Line charts can opt into selecting and highlighting a series by its colour-field value. A tap on a drawn mark or Enter or Space on its named control selects the series. Drags still brush the x axis.

## 4.5.0 — 2026-12-05

- Line legends can show a chosen list of series names or be hidden. A split line with either setting can share a frame. Listed series appear in a key below the plot, and every series stays drawn.

## 4.4.0 — 2026-12-05

- Line charts can show dots at the ends of each continuous run, hide all dots, or keep the default dot at every plotted point.

## 4.3.0 — 2026-12-05

- A mounted layered frame shows one visible and accessible list of outside-axis and crowded-mark warnings. Matching warnings name every contributing layer. Different counts or bounds keep separate entries.

## 4.2.0 — 2026-12-05

- Scatter charts and point layers can use `labelField` to show names beside dots. Named points keep their accessible names and tooltips when their captions cannot fit.

## 4.1.0 — 2026-12-05

- Column-history checkpoints and profile statistic assertions now share the canonical text writer for validated data. Existing checkpoints reopen with their original row and definition digests, and saved assertions keep their comparison keys.

- Numeric y targets now show their label and value in the owning axis’s units. Automatic axes include valid targets. A target beyond fixed bounds is identified visibly and in the chart’s accessible name.

- Frames now use the definition’s y-target rules. A named layer on a shared y scale is refused with guidance to omit the layer ID. Histogram bins and references use one count scale. The new `yTargetOwner` helper in `vizfootprint/def` identifies the layer that owns a y target or explains why the reference cannot be assigned.
- Finished link graphs can be frozen through deeply nested plain records and arrays without exhausting the JavaScript call stack. Definitions and host locators use the same traversal and retain their existing validation limits and refusal paths.

- Internal: session position reads and linked-view row counts now share their table judgements through dedicated session modules. Existing saved records keep their count and version behaviour.

- A shared reader recognises the earlier 3.x spellings for source versions, dashboard revisions, answer names and offer stamps. Saved logs still replay, and each refusal keeps its instructions for obtaining a current value.

- The UI package now includes its implementation sources, types and guides without repository-only tests, fixtures or coverage helpers. The same entry points remain available for charts, rendering, editing and stories.
- Test maintenance: split the million-event paging, four-gesture browser and 10,000-seed simulation checks into bounded cases. Each suite still checks its full workload and original deadline.

## 4.0.1 — 2026-12-04

- Content-name refusals now print DEL and C1 controls in caller text as visible escapes, such as `\u007f`. Linked-note and agent refusals use the same escaping rule.

- Behind the head, the time bar now names a table even when a newer session supplies an unfamiliar reason its count was not judged. The banner, compact mark, analysis readiness and cited phrase use “reason not stated” for unfamiliar reasons. The adapter keeps the three known reasons in `notJudged`. When a response includes an unfamiliar reason, `notJudgedReports` supplies the complete list in wire order.
- Table headers now order mixed values and blanks consistently with the memory data provider. A table displays an explanation when it cannot apply a saved sort.

## 4.0.0 — 2026-12-04

- Breaking: an offer’s `asOf` now carries its cursor, for example `o-root` on an empty dashboard or `o-s7` at commit `s7`. Read a fresh offer from `whats_here` before acting with a saved 3.x stamp. Saving a bookmark leaves the offer current. Moving the cursor makes it stale until the cursor returns. The stamp grants no permission. The `vizfootprint/source` exports `fnv1a`, `fnv1aBytes`, `fnv1aFold` and `Fnv1aFold` are retired. Use the content-name functions on `vizfootprint/def` to verify content. Identifying its supplier requires separate evidence. Earlier Unreleased examples for answer and revision names measured replies before this cursor spelling changed. The [overview budget guide](src/agent/overviewBudget/README.md#reply-sizes-with-cursor-offers) gives the final tested sizes for the same fixtures.

- Breaking: inline table versions returned by `inlineVersion` and the dashboard builders now use `inline-sha256:<64 hex>`. Inline resources use `resource-sha256:<64 hex>`. Recompute a current name from the original text, structured table value or visible resource bytes. A matching name verifies the content. Identifying its supplier requires separate evidence. Saved 3.x inline stamps still replay, and comparisons involving them are reported as “not judged”.
- Breaking: `SourceVia` now includes `host`. Add a host case to exhaustive switches. A dashboard can load tables and resources through its own adapter with `buildDashboardAsync(def, { sources: [adapter] })`. The definition revision covers the locator, and the adapter supplies the data version.
- Breaking: renderer protocol 2.0 adds `onArrange({ property, value })` and the `canArrange` capability. Hosts that record table sorting wire the callback to the session layout writer and pass the saved arrangement back when drawing. A second header gesture before redraw advances the requested order. For asynchronous writes, each arrangement frame can supply `settledSortRequests`, the count of this table’s requests that have finished, including refusals. The next gesture then advances from the last request still pending or from the displayed order once they have all settled. A reopened table shows the saved direction, and a read-only header has no sort action. Upgrade the host and renderer to the same protocol major.
- Refreshing an append-only table now compares the full content of each previously landed row. Reordering fields within an object preserves the row, while reordering an array or replacing an explicit null with a non-finite measurement changes it. This check covers only rows that have already landed. The source supplies their keys and determines the order of future rows.

- A host can enable `chartKinds` on its agent port. The read-only `viz.chart_kinds` tool lists the library’s built-in charts, their encoding channels, supported zero guides and interval brushes, and required and optional renderer settings. Scatter and point admit dates on x and list the numeric brush their stock renderer can land. A line also lists its date brush. Call it with a kind for one chart. The default nine tools keep their existing names and descriptions.
- Charts with a bound numeric y axis can show a labelled target line or band. A target on an independent scale names its layer. The chart clips the target to the plot and includes its value or full range in its accessible name.
- Breaking: HTTP tables and resources without a server validator now use `data-sha256:<64 hex>` and `resource-sha256:<64 hex>` over the received bytes. Streaming a resource without retaining its body yields the same name as retaining it. Saved 3.x `hash:<8 hex>` stamps still replay, with affected data and resource comparisons labelled “not judged”. A content name verifies a match only when recomputed from the content. An ETag or Last-Modified is the server’s statement, and an unsigned recorded name cannot authenticate the source.
- Breaking: the asynchronous builder now refuses an inline byte resource when its declaration, landed body or version differs from the bytes the revision named, or its serialized declaration omitted those bytes. The builder records which carrier opened each resource and checks every inline byte view even if its declaration later names another carrier. Keep the input stable until the build finishes. Inline byte resources accept a `Uint8Array` from another JavaScript realm. Both dashboard builders use the visible byte range for the body and version, just as the revision does. The standalone inline reader also reports when a view’s bytes are gone.
- Long notes with unfinished bracketed mentions now read each line for a closing bracket at most once before matching names. Mention text, targets and offsets stay the same.
- The demo’s `GET /api/state` now includes `clearedSelections` from the session overview. Clearing a pick or range moves it out of `activeSelections`, and the cleared entry identifies its previous value and the commit that cleared it. Before any selection, both lists are empty.
- `viz.compare` now counts rows on each side using the recorded filters whose columns the default table has at that tip. If replay puts a selection on a table that lacks one of its columns, the count skips that whole selection and still applies the other filters. The comparison continues to show the original recorded changes.
- Bringing a cleared match or neighbourhood selection onto another path now records the same kind of clear on the receiving view.
- A histogram can set `highlightColor` on the chart, its renderer or its layer in a frame. It colours the solid highlighted count within each bin. The default is the bin colour.

- Breaking: in the ui (`vizfootprint-ui`), a cited phrase is now its own link, and it says what the record says about it. What changes for a consumer that styles, tests or reads the markup, each with its replacement: (1) the classes `vzf-prosetext-ref` (the underlined phrase) and `vzf-prosetext-anchor` (the numbered button after it) are gone, with no alias: style `vzf-phrase` (the phrase, a button when it links, a span when it does not), `vzf-phrase-<status>` and `vzf-phrase-status` (the words beside it) instead; (2) the accessible names `go to commit #…`, `go to bookmark "…"` and `go to saved selection "…"` are gone: the control's name is now the phrase followed by the status words in brackets (`8 (holds at #s2)`), or the phrase alone when the ref carries no check, so find it by its words; (3) `data-ref-commit`, `data-ref-bookmark` and `data-ref-saved` moved from a wrapper span onto the phrase element itself, so `[data-ref-commit] button` no longer matches: select `button[data-ref-commit]`; (4) the tooltip was the ref's label alone and now names the target, `commit #c2: <label or the host's words>`, `bookmark "<name>"` or `saved selection "<name>"`: match the new text; (5) a ref of any kind whose check is `not-held` or `off-branch` is drawn as plain words with no control, so `onSeek`, `onBookmark` and `onSaved` are no longer called for it: there is nothing in this log, or on this path, to go to, so a host that wants to go there must check the ref itself; (6) the text's `textContent` (and `innerText`) now includes the status words, `8 (holds at #s1) formal dresses` where 3.1.0 gave `81 formal dresses` with the anchor's number: `user-select: none` keeps them out of a person's copy only, so code that reads the text skips `.vzf-phrase-status` elements. What is new: `ProseText` draws each ref with the new `PhraseLink`; the phrase's own words are a button (Tab reaches it, Enter or Space acts) that does what the ref did before, `onSeek` for a commit, `onBookmark` for a bookmark, `onSaved` for a saved selection. Pointing at it or focusing it never moves the cursor; the new optional `onPoint(ref | null)` prop (on `ProseText` and `NoteCell`) only tells the host the ONE ref the text points at, on each change: the phrase under the pointer, else the focused phrase, else `null` (also re-applied when a phrase changes, turns into plain words or leaves). Each text reports its own phrases. The cockpit and the studio do not wire it yet. A host that draws `PhraseLink` itself gets the same rule from `usePointedRef` (exported) and passes each phrase its handlers through `pointing`. The check the session serves on a ref is now carried by the adapter (`ProseRefView.check`, typed `ClaimCheckView`, on the refs of every slot read at the cursor; the story's reading of a stored `describe` commit never carries one, since a check is never stored) and written beside the phrase in words: `holds at #s2`, `record holds 3 at #s1` (the author's words kept unchanged under a wavy mark), `cites #s1`, `cited #s9, not held` and `cites #s5, on another path` (both plain words, no link), and `not checked: <why>` with one phrase for each reason the session lists (`not checked` alone for a reason this build does not know, including a name such as `constructor`). The words beside the phrase are their own element marked `user-select: none`, so copying the text gives the author's words; a `cites` sentence that would only repeat the phrase (a `#s2` citing `#s2`) is not drawn, and the accessible name reads it once. A check whose status this build does not know is dropped, and a ref with no check says nothing about the record. The new optional `cursor` prop (on `ProseText` and `PhraseLink`) is for a host that keeps words on screen while the cursor moves: a commit phrase whose commit is the cursor is marked `aria-current="true"`; a bookmark or saved phrase never is. The built-in note, caption and summary never light it (their words are served only at or after their own commit, which comes after every commit they cite), so the studio does not pass it. A person asks the record to check a number from a note through a typed link (the next entry). `PhraseLink` and `phraseCheck` (the words, read from a ref) are exported. The loop table gains two rows, a click on a cited phrase and pointing at one. See "A cited phrase is its own link" in `ui/README.md`.

- A person can link their own words to a point in the record, and ask the record to check a number they wrote. In a note (`NoteCell`), typing `[words](target)` stores the words alone with one ref spanning them. The target is any mention the grammar already reads (`#s12`, `@[name]`, `@name`). The stored shape is the one an agent stores, through the same `describe` door, and the commit's cause says who wrote it. For a link to a commit whose words state one number, a checkbox "check this number" adds `claim: { measure: 'rows', value }` to that ref, the value read by the library's own digit rule. Words with two different numbers say so instead. A bookmark or saved-selection link, or a bare mention, offers no checkbox.
  - Opening a stored note writes its refs back in that notation, an agent's links included.
  - A claim follows an edit of its words by the rule freshly typed words follow: no number or several numbers, no claim; one number, a claim of it.
  - Saving an opened note unchanged sends the same text and refs, except a link no typed name reaches or a check the door refuses, each named by the cell before the save. Such a check is one on a bookmark or saved-selection link, one naming no table (or a table no longer held), or one the build cannot read. A stored check whose value the words do not state opens unchecked, with a line.
  - On a dashboard with several tables a check must name one, which a note cannot do yet: `NoteCell` takes an optional `tables` prop (`state.tables`, by name), and where it is given, the box is absent with one line saying so.
  - New on `vizfootprint/prose`: `readLinks`, `parseLinks`, `resolveLinks`, `unparseLinks`, `targetMention`, `bracketSafe` (moved from the ui, which re-exports it unchanged), `wordsNumber`, `claimAfterEdit`, `NO_NUMBER_REASONS`, `mentionAt`, `resolveMention`, and `digitRuns` (the digit rule, exported from its one home).
  - New in the ui: a served ref (`ProseRefView`) carries its stored `claim`.
  - Limits: commit refs only, rows only, one number per link, no table chosen from the cell.
- What changes for words typed and stored before. Nothing stored changes bytes without an edit, and no session reply changes. When a person edits a note:
  1. A ref the analyst wrote on words that are not a mention (`big orders`) now opens as `[big orders](#s1)` and is kept on save. Before, opening and saving such a note dropped every such ref silently, and a bare mention whose name now reached another record was saved pointing at that other record.
  2. Literal brackets in stored words open escaped (`\[a](#s1)`), and so does a backslash before a `#` or `@`, so nothing turns into a link by itself.
  3. A note that opens can be saved unchanged, except for what a line named when it opened: every mention-shaped word the note leaves unlinked opens escaped (`ranked \#1`, `see \#s12`), so the save neither links nor refuses it. A `#1` typed fresh is refused as before, and the sentence now ends "— to keep it as plain words, type \#1".
  4. A link whose target no typed name reaches (a commit the log does not hold, a bookmark no longer held, or a bookmark renamed to a name no link can type, such as `a]b`) opens as plain words with a line naming it, and the save keeps the words without it; nothing is rewritten until the person saves. `unparseLinks` hands such refs back in `dropped`, and `bracketSafe` now refuses a `\r` too, so the picker treats a name holding one like any other name the brackets cannot carry.
  5. A note the notation cannot say no longer opens for editing, and the cell says why in one sentence. That is a note whose links overlap (the library accepts them from an agent) or a link across a line. Such a note can still be read, its cited phrases clicked, and removed; it cannot be edited in the cell.

  For words a person types from now on, `[x](#s1)` is a link whose stored text is `x`; before, the brackets stayed and only `#s1` linked. Outside a link, a backslash before `[`, `#` or `@` is an escape, with a run of backslashes halved. Not labelled breaking: no export changes shape or meaning for code that uses 3.2.0.

- `viz.whats_here` now says how many rows each linked chart keeps, and `session.overview({ rowCounts: true })` does when asked. A row of `views` gains `rowCount`: the rows that chart keeps under the filters that reach it, the same number its `viewQuery` window counts (direct, narrowed across a table that cannot judge a clause, or travelled across a relation; a cleared selection a `leave` link holds counts its last clause, an `excludeAll` link keeps 0). It is the full count under that position's filters, not the size of a screen's window. Behind the head it counts the rows that position saw; where a table it reads was replaced since, or the record names no version for it, it is absent (see the `Fixed:` entry below). It is present only where at least one filter reaches the chart; a chart nothing filters keeps its table's rows (`sources[table].rows`). It is absent, never guessed, for a frame's own address, a mapped column the table lacks, an engine refusal, or a data refresh or a gesture during the read; a 0 is a real count. Reading it moves no cursor and adds no commit. It rides `views` in the full answer, `of`, the `since` delta and `applySurfaceDelta`; a byte budget counts it and drops it only with `views`. The `viz.whats_here` description says what it means.
- Who pays: `session.overview()` without the option is unchanged (the same engine calls, the same awaits, the same bytes). `viz.whats_here` always asks. Asked, the first read at a position costs one engine count per chart a filter reaches (there is no batch count) and a repeat read there costs none; a table a host answers through `providers` has no data version, so its count is asked on every read and never kept. `bench/row-count` (`npm run bench:row-count`) measures both reads.
- `selectedRowCount` is unchanged; its description now says that it ignores links and that `views[].rowCount` is the per-chart number.
- The screen's adapter (`vizfootprint-ui`) carries what the session states: `SelectionView.reaches`, `SelectionView.released` and `ViewView.rowCount`, each optional, an entry it cannot read dropped, never guessed (a `rowCount` must be a safe whole number at or above zero). Its in-process path does not ask for counts, so `rowCount` arrives only from a host whose own overview asks. No component reads them yet.
- `DashboardRuntime.hostTables` names the tables a host answers through `providers`. It is optional, so a runtime built by hand still compiles and runs: without it, no row count is kept for any table with no data version.
- Because the `viz.whats_here` description changed, the tool-menu digest pinned by the ordered-history consumer, the ordered-agent browser fixture, `toolDiscovery.test.ts` and `readPosition.test.mjs` is re-pinned, and the agent README's worked `since` example names a new answer, since its views now carry counts.
- Fixed: behind the head, over data replaced since, `selectedRowCount`, `analyses[].selectedRows` and `views[].rowCount` were counts over today's rows that the position never saw, and nothing said so; a count fed by a filter that travelled a relation from a replaced table was refolded over its new rows the same way. Every commit now stamps the data version of every sourced table in `CommitRecord.data` (the same map, the default table first; a 3.2.0 reader reads it as before), and a count reads its view's table and the source table of every filter that travelled a relation into it. One rule decides each table for the counts and the claims alike (`rowsAt`, beside `standAt`): the commit's version equals the table's now, or the source grows now and the commit stamped its extent. A count is judged only where every table it reads passes. Otherwise that view's `rowCount` is absent; over the default table `selectedRowCount` is `null` and `selectedRows` absent too; and the new `time.notJudged` (type `NotJudged`) lists each such table and why, `data-replaced`, or `version-unknown` where the record names no version for a table that has one (every second table of a log recorded before this release). A count that could not be read never passes a minimum: an analysis with `minPoints` is then not `ready`, `blockedBy` absent, and the new `AnalysisReadiness.guardNotJudged` says why (`data-replaced`, `version-unknown`, or `count-refused` when the engine refused the count, which used to report `ready: true`); the readiness panel says so and offers no run. A replay no longer writes today's extent onto a record that holds none. A refresh that brings the same version is not a replacement, a formula column is not one, and a table a host answers through `providers` (no version) is served as before. A `viewQuery` window there still serves today's rows under that position's clauses and lists the same tables in `notJudged`; the ui adapter carries the overview's list as `SessionViewState.notJudged` (new type `NotJudgedView`) and the readiness reason as `ReadinessView.guardNotJudged`, the time bar's past banner adds one sentence per table, and the in-process sheet's window carries the list (`SheetWindow.notJudged`). Over the same data every answer is byte-identical to before except in three places: the stamp itself, which now names every sourced table; an analysis with `minPoints` whose count the engine refused, which now reads not `ready` (`count-refused`) at every position, the head included; and the `tables` row (`TableInfo`) of a sourced table nothing on the dashboard reads (no view or layer draws it, it is the parent of no derived table one draws, and no declared relation ends at it), which gains `unread: true`. A refresh of a table the dashboard reads now marks the commits made before it `dataMoved` in the screen's commit log, a second table included; a refresh of an `unread` table marks none (`movedSince` skips it, and a wire without `tables` is read as before). A `guardNotJudged` the ui adapter does not know is carried as `unstated`, and the panel says the minimum was not judged in general words. Still open, served unmarked: `compare`, `findInView`, `session.selectedRows()`, the sheet's block cache and `httpSheetData` (each over today's rows); a plain `rows` table (no source, so no version) rebuilt with other rows and the log replayed over it, served unmarked as on main; and a growing log replayed over different data that still grows, which the version alone cannot tell from growth, so it is read at the stamped extent. What a consumer changes: code that read `selectedRowCount` as a number behind the head must already handle `null` (the type allowed it), and code that ran an analysis because it read `ready: true` over a refused count now sees `ready: false`; read `time.notJudged` and `guardNotJudged` to say why; a reader of `overview.tables` may now meet `unread: true`. The `viz.whats_here` description changes one sentence, so the tool-menu digest is re-pinned again in the same four files.

- The library has one content name that holds against intent. `vizfootprint/def` now carries three doors to it, `contentName(kind, value)`, `contentNameOfText(kind, text)` and `contentNameOfBytes(kind, bytes)`, with `contentNameFold(kind)` and `canonicalText(value)` (and the types `ContentKind` and `ContentNameFold`), from a new leaf folder, `src/name`, that imports nothing from the rest of the library, no Node builtin and no platform crypto. A name is `<prefix>-sha256:<64 lowercase hex>`: the SHA-256, computed synchronously in plain TypeScript, of `vizfootprint:<kind>`, one zero byte, then the content. The caller says which door: `contentName` always names a value by its canonical text (a string value is quoted, so `'5'` and `5` have two names, and bytes are refused with a sentence naming `contentNameOfBytes`); `contentNameOfText` names a text that is itself the content, as UTF-8; `contentNameOfBytes` names the bytes of a `Uint8Array` as they are, from any realm (a `vm` context, another frame) and a Node `Buffer` included, while any other view or raw buffer is refused with the way to wrap it in one, and a `Uint8Array` whose bytes are gone (its buffer detached, or a resizable buffer shrunk past it) is refused rather than named as empty; a text and the bytes of its UTF-8 have one name. The six kinds are `answer` (prefix `a`), `revision` (`r`), `data`, `resource`, `row` and `inline`; one content named as two kinds gives two names, and a kind outside the list is refused with a sentence. The fold gives the name the whole content would, for any chunking, and refuses input after its name. Measured beside the 32-bit check on the same input (`npm run bench:name`), the name costs about the same on a kilobyte (a few microseconds either way), is faster on bytes from a hundred kilobytes up (about 2.5 to 3 times), and on text is faster at a hundred kilobytes and about the same at ten megabytes, where runs go both ways. The canonical text is RFC 8785 for JSON data, plus one written rule beyond it (a key holding `undefined` dropped, a hole or `undefined` in an array as `null`, `toJSON` honoured once, `NaN` and `Infinity` as bare tokens); a bigint, a symbol, a function, a cycle, an object that is not plain, nesting past 10,000 levels and a text past 67,108,864 characters are refused with a sentence naming the path (an array too long is refused before any of it is read), and a getter, proxy or `toJSON` that throws is refused with a sentence that names the path and quotes the message, never a raw error. `src/name/README.md` lists exactly which different values share a text, and each place where the text differs from the old check's. Nothing that exists changes: no caller uses the new name yet, and no stored or served byte moves. The callers (the answer name, the definition revision, the http, resource and inline versions, a growing row's digest) move to it one by one in the next pull requests of 4.0.0, and the 32-bit check is then deleted. A strong name proves content only to a reader who computes it again from the content it holds, and it does not say who made something: a record rewritten whole, names included, needs a key to be caught.
- Performance: a selection that travels relations asks the source's engine once, not once per relation, and a replay asks once per distinct question. A travel's fold (`session.ts` · `foldTravel`) now makes one ask that projects every near column of the source table's relations and splits it into one fold per column, so each column's values and the count still come from one scan cut at one extent; the live dispatch shares it. If the engine refuses that joint ask (a near column is not there yet, such as a formula that lands later), each near column is asked on its own, so every relation answers exactly as it does alone: the one with the absent column is refused in the engine's words naming it, and the others travel. Within one replay, a fold is reused for a later landing with the same table, physical table and columns at the cursor, clause, extent and data versions (`travelFoldKey.ts`), kept only for that pass. In one run of the new `bench/replay` (`npm run bench:replay`) on one machine, memory engine, 30,000 rows, 5 relations: a replay of 1,000 different selections was about 5 times faster than on main, and a live recording of them about 5 times faster; a replay of 1,000 picks among 100 categories was about 30 times faster, because each category is folded once; a table with one relation gains nothing live (`bench/via` unchanged). Not fixed: a replay still scans the source once per distinct selection, so it grows with distinct selections × rows, and stays well above 3.1.0's, which asked nothing per selection.

- Breaking: the name a delta gives the answer it was made from is now the library's one content name, so a chosen label can no longer make it match another answer. `since.madeFrom` on every delta of `viz.whats_here` (every port) is `a-sha256:` and 64 lowercase hex, the SHA-256 of `vizfootprint:answer`, one zero byte and the answer's canonical text (`contentName('answer', …)` over the answer without its delivery keys), where it was `a-<length>-<8 hex>`, a 32-bit FNV-1a check that ten characters chosen in one bookmark label could match in under 100 ms. What changes for a consumer: (1) a stored or in-flight delta from a 3.x port, whose `madeFrom` has the old form, is refused by `applySurfaceDelta` (from `vizfootprint/agent`, both forms) and never compared, with this sentence first: "The reply is a delta whose `since.madeFrom`, \"a-48-ababcc1e\", is an answer name made by an earlier version of this library (3.x), which this version never compares with an answer, so it cannot tell which answer the reply was made from." The form without options adds "Nothing was applied. Ask again with no arguments and keep that whole answer."; the budgeted form adds its own way to ask the port again. A whole answer carries no name, so the whole answer any port serves is still admitted. A string that is neither form is refused as before, and the sentence now spells the form as `a-sha256:` and 64 lowercase hex. (2) A name is longer: a delta reply grows by 57 to 58 bytes (measured: 1,870 to 1,928 bytes on a budget fixture's delta, 1,989 to 2,046 on the nine-view one; the name is 73 characters, where it was 15 or 16 on those replies). A whole answer is byte for byte the same. (3) An answer a port serves in process is now the JSON value the wire carries, on every port: the ordinary and read-grant ports handed back the object the session built, while they named the JSON they kept (the byte-budget port already served JSON). Without this, a correct delta over a held answer that holds a non-finite number was refused as "another name", because the new name tells `NaN` and ±`Infinity` from `null` where the old one did not. What changes for an in-process caller of `viz.whats_here` (over the wire nothing changes, byte for byte): a non-finite number reads `null`, as the wire always carried it (an open filter bound such as `range: [60, Infinity]`, a `NaN` bound, a point selected at `NaN`, in `filters` and `activeSelections`); `-0` reads `0`; nothing is frozen (before, `links`, `sources`, `keys`, `relations`, `journal`, `fdr.ledger` and each entry of `encodings`, about 110 objects on the test dashboard, were frozen); and no part is shared, within one answer (`encodings` and `effectiveEncodings` held the same objects) or across reads (`links`, `keys`, `relations`, `engines` and `parts` were the same objects on every read), so a caller's edit reaches no other answer. A `Date`, a hole, an `undefined` value or a class instance never reached an answer: the act door refuses them. The cost is one `JSON.parse` of the whole answer per read on those two ports (and, on a read-grant port's reply to `of`, one `JSON.stringify` it did not make before): measured 0.09 to 0.16 ms at 48,771 bytes and 0.32 to 0.52 ms at 193,358 bytes, inside the spread of a whole read at that size (2.1 to 3.7 ms over three rounds, before and after alike). A held answer that holds a value that is not plain data (a function, a `Map`, a class instance, a cycle), which only a caller that builds or edits one can hold, is refused by the door in its "This door stopped on an error" sentence, which now names that cause, where 3.x named it as `"[function f]"` or `{}`. (4) A name of this form is printed whole in the door's "its content gives another name" sentence, not cut at 60 characters like other untrusted text. What a strong name does not promise: a name proves content only to a reader who computes it again, and the door does so for the answer it holds while it takes `since.madeFrom` on the port's word. And it does not say who made an answer: that would take a key (a MAC or a signature).
- Breaking: a dashboard's revision is now the library's one content name, so a chosen title or label can no longer give another definition the same revision. `dashboard.revision`, `session.revision`, `basis.revision` on every answer of `viz.whats_here`, and `dashboardRevision` in every checkpoint, path-origin pointer and reader key are `r-sha256:` and 64 lowercase hex, the SHA-256 of `vizfootprint:revision`, one zero byte and the definition's canonical text, where they were `r-<8 hex>`, a 32-bit FNV-1a check over `stableJson` that ten characters chosen in a title or in an inline row's label could match. The canonical text is the content name's rule with one reading of its own for a definition, in one place (`src/name/canonical.ts`, rule 8): an analysis function is written as its name, `[function "<name>"]`, and its body is never read, so a changed body under one name keeps the revision (the stated limit, as before); an inline `Uint8Array` (a Node `Buffer` included) is written as its bytes in hex. What changes for a consumer: (1) A checkpoint whose `dashboardRevision` 3.x wrote is refused before anything is compared, by `restoreOrderedHistory`, `reopenColumnHistory` and `openDashboardJoin` (reopen-source and reopen-successor, before the host's store is read), each throwing its usual `Error` with this sentence: "This checkpoint names its dashboard by the revision \"r-71db458e\", which an earlier version of this library (3.x) wrote. This version never compares such a revision with a dashboard's, so it cannot tell whether the checkpoint was taken on this dashboard, and nothing was restored. Restore it with 3.x, or start a new history with the door you opened this one with (`openOrderedHistory`, `openColumnHistory`, or `openDashboardJoin` in mode 'create-source'). The commits in the checkpoint's `log` are still read: `session.replay` replays them into a fresh session." A path-origin pointer whose `dashboardRevision` 3.x wrote, beside a checkpoint of this version, is refused by `restoreOrderedHistory` with: "The path-origin pointer names its dashboard by the revision \"r-71db458e\", which an earlier version of this library (3.x) wrote. This version never compares such a revision with the checkpoint's, so nothing was restored. Store the pointer again whenever you store a checkpoint this version took, from that history: its `lineage` and its `session.revision`." (2) A held answer or a delta reply whose `basis.revision` 3.x wrote is refused by `applySurfaceDelta` (both forms) and never compared, with this sentence first: "The answer you hold names its definition by the revision \"r-71db458e\", which an earlier version of this library (3.x) wrote. This version never compares such a revision with a revision, so it cannot tell whether the reply and the answer you hold come from one definition." (or "The reply names…" when the reply carries it). The form without options adds "Nothing was applied. Ask again with no arguments and keep that whole answer."; the budgeted form adds "Nothing was applied: ask the port that made the reply again with no arguments and, when that reply is complete, keep the `answer` this door hands back for it." A whole answer is still admitted over a 3.x held answer. A revision of this form is printed whole in the door's mismatch sentences, not cut at 60 characters. (3) A log is still read: a `CommitRecord[]` carries no revision, so the `log` of a 3.x checkpoint replays through `session.replay` into a fresh session byte for byte as before, and nothing in a replay compares a revision. (4) A definition with no canonical text is refused at build as one `DashboardDefError` problem naming the path, by `buildDashboard` and by `buildDashboardAsync` before any source is opened, where 3.x built it: a `Map`, a `Set` or a class instance (3.x read each as its own keys, so a `Map` was `{}`), a bigint or a cycle (3.x let a raw `TypeError` or a stack overflow out), bytes that are not a `Uint8Array` (another typed array, a `DataView`, an `ArrayBuffer`), a function whose `name` is not a string, and inline content whose text would pass 67,108,864 characters (about 32 MiB of inline bytes), with the advice to read it from a source. The def is now named and then frozen in one synchronous step before anything is opened, where 3.x froze it at the end of a successful build: the revision names exactly the def the dashboard holds, so an edit to the def while `buildDashboardAsync` waits on a source is refused (a `TypeError` in the editing code). A def refused for its revision is refused before the freeze, so the sentence's advice can be followed on the same object; a def refused after it (a source that cannot be read, an inline resource whose `at` does not match its format, which now says to pass a corrected definition as a new object, or the sync builder's "build it with buildDashboardAsync") stays frozen. A value the walk accepts whose freeze throws (a proxy whose `preventExtensions` trap throws) is refused as one `DashboardDefError` naming the path, never a raw error. Naming the revision costs one canonical walk and one SHA-256 per build: measured 135 ms against 105 ms in 3.x for a def holding 100,000 inline rows (a 6.1 MB text), 31 ms of it the hash. (5) Which definitions share a revision moved: `NaN`, `Infinity`, `-Infinity` and `null` in an inline row are four revisions (3.x: one); a hole in an array is `null` (3.x wrote nothing there); the same bytes as a `Uint8Array` and as a `Buffer` are one revision (3.x: two); an anonymous function and a function named "anonymous" are two (3.x: one); `-0` and `0`, a `Date` and its ISO string, and an invalid `Date` and `null` are still one each. (6) A revision is longer: every place that writes one grows by 63 bytes (73 characters, where it was 10). Measured: a whole `viz.whats_here` answer on the test dashboard 49,055 to 49,118 bytes; a delta reply 1,928 to 1,991 on a budget fixture and 2,046 to 2,109 on the nine-view one; a held position 11,260 to 11,323. The agent README's worked `since` example names a new answer, since its basis now carries the new revision. (7) A selection-history grant (`vizAsTools(session, { selectionHistory })`) now admits a policy `revision` of up to 128 characters, where it admitted 64, so a host that passes or stored `session.revision` as its policy revision keeps working at 73 characters; one character more than 128 is refused as before, `history-not-authorized`. Nothing stored changes. What a strong name does not promise: a revision proves a definition only to a reader who computes it again from that definition, and a door that compares two revisions takes each on the word of whoever wrote it. And it does not say who made a definition: that would take a key (a MAC or a signature).
- Dashboards use the memory engine when DuckDB-WASM cannot start. The engine info shows the engine serving each table, and one build note names the affected tables and the startup error.

## 3.2.0 — 2026-12-03

- `viz.whats_here` (and `session.overview()`) now says which charts a selection's links reach. Each `activeSelections` row gains `reaches`, a list with one entry per chart an edge sends the selection to, in the order the definition lists the views (the views `encodings` lists, in its order, then any view only `actors` names, in its key order; each view, then its layers): `{ view, response, how, held?, label? }`, where `response` is `filter`, `highlight`, `navigate` or `mirror`, `how` is `direct`, `travelled` (across a declared relation) or `narrowed` (that chart's table cannot judge it), and `label` is the chart's declared label. A `clearedSelections` row lists the charts an edge still holds after the clear (`held: 'leave'` or `'excludeAll'`) and gains `released`: the views that a link in force at the cursor connects to the cleared selection and that, under that link's `onClear: 'showAll'` (the default), show all their rows again. It is read at the cursor, not remembered from the clear, so a link edited after the clear changes it. Sent by the link; whether a chart draws it is not recorded. One hop: with links A→B and B→C, a selection on A reaches B only. The answer is derived at the cursor on every read, by the same function that decides which clauses reach a chart (`clausesReaching`), and nothing is added to a commit: the log's bytes and every exported log are unchanged, and a seek, an undo or a link edit moves the answer. A log exported, imported and sought to a position gives the same answer there (the entry below fixes the one case that differed). An empty list is left out, so an overview in which no link reaches another chart is byte-identical; on a dashboard whose links reach charts (the default `crossfilter` rule links every chart to every other), every selection row is longer, by about 55 to 90 bytes per chart reached, depending on the length of the chart's id and label (measured in the pull request: one selection on a dashboard of eight charts with six-letter ids and no labels gains 383 bytes). `narrowedFor` and `travelled` are unchanged. The `viz.whats_here` tool description says what the keys mean, so the tool-menu digest changed. `viz.selection_changes` reads committed selections and carries no `reaches`. A new export names the entry type: `ReachedView` (`vizfootprint/session`, `vizfootprint/agent`).

- A phrase can carry a claim, and every read says whether the record holds it. A ref of a prose record (`ProseRef`, from `vizfootprint/prose`) that cites a commit may carry `claim: { measure: 'rows', value, table? }`: the number its words state about that commit, counted as the rows selected there with every filter then in force, of the named table or of the dashboard's only table. This is the whole-dashboard count (`selectedRows`): a filter on a column the table lacks is dropped, as on the screen. A filter that reaches the table by travelling a declared relation is applied by a chart on that table and not by this count, so while any filter in force at the cited commit travels to the table (its table is joined to this one by a relation, and this table lacks a column it names; asked of tables, so also for a table no chart shows), no number is served: the check is `not-checked` with `relation-filter`. A claim is made about a commit, never about a bookmark: a bookmark is a name that can move (minted again under the same id after a replay, restored under another, pointing elsewhere in another session), so the door refuses a claim on a bookmark ref and its sentence names the commit the bookmark marks, to cite instead; a stored claim on a bookmark ref is served `not-checked` with `claim-not-read`. The claim is stored in the `describe` commit beside the ref. When a record carries at least one claim, every read serves `check` on each of its refs (`ProseStatus.refs[i].check`, a new optional field; the served ref type is `ServedRef`): `holds` or `differs` with `recorded`, the count read at that position, and `at`, the commit; `cites` for a ref with no claim whose target is held; `not-held`; `off-branch`; or `not-checked` with a `reason` (`limit`, `data-replaced`, `version-unknown`, `computed`, `unreadable`, `claim-not-read`, `table-missing`, `relation-filter`). The check is derived at every read and never stored. A read reads counts at the cited positions without moving the cursor or landing a commit, applies there the clauses that table can judge by the same rule as the live count, judges at most 16 claims (the rest are served `not-checked` with `reason: 'limit'`), and caches counts by measure, table, commit, extent and the table's data version. Replacing a source changes the count read at an old commit, so a claim there is `not-checked` with `data-replaced`, never `holds` or `differs`. A bookmark ref with no claim, beside a claimed one, is `cites` at the commit the bookmark marks when held and `not-held` when not.
- What changes for a writer: before this release, a ref's `claim` was stored as given and never read. Now a value under `claim` that is not a claim is refused when it is written, and a log that already holds such a value still replays, with that ref's check `not-checked` and `reason: 'claim-not-read'`: a stored claim is judged with the door's whole rule (`storedClaimReadable`: the span, a commit as the one target, the shape and the digit rule), so a stored "8 dresses" claiming 3 is not read either (a table the dashboard does not hold is `table-missing`). The prose door refuses, each in its own sentence: a claim that is not a record; a claim on a bookmark (naming the commit it marks when the store holds it); a claim on a saved selection; an unknown `measure`; a `value` that is not a whole number from 0 to 2^53 − 1; a `table` that is not a name or that the dashboard does not hold, and no `table` on a dashboard with more than one; and a span whose digits disagree with the value. The digit rule: any Unicode decimal digit counts (Arabic-Indic, Persian and full-width digits too), read by its value; six separators, and only these, join two runs of digits, each only before a run of exactly three digits — comma (U+002C), space (U+0020), no-break space (U+00A0), thin space (U+2009), narrow no-break space (U+202F, `Intl.NumberFormat('fr-FR')`) and Arabic thousands separator (U+066C, `ar-EG`), exported as `GROUPING_SEPARATORS` — so `1,204` and `1 204` are 1204, `8 9` is 8 and 9, and `1.204` is 1 and 204; when the span holds digits, one number must equal the value; a span with no digit is accepted. The one shape rule both the door and the reader ask is exported as `claimFaults` (and `isProseClaim`). The build door and `lintProse()` judge a claim in the def's prose against the declared tables.
- A record with no claim, and every reply about it, keeps its bytes (pinned against 3.1.0 by `src/session/claims/noClaim.bytes.test.ts`, whose fixture's hash is pinned too). The `viz.dispatch` tool description and its `record` schema text now say how to write a claim and read its check; the number of tools is unchanged, and the pinned digest of the tool menu changed only because that text changed. See `src/prose/README.md` ("Claims") and `src/session/claims/README.md` (including what is not checked).

- Fixed: a selection that travels a declared relation now reaches the same charts, with the same rows, in the live session and in a replay of its exported log, at every commit, with three exceptions: one window after the rows re-land (below); a selection on a formula column, after a refresh and a redefinition of that formula, where the live session and a replay still differ even after an engine-side read; and a path started at a past commit, whose head reads every row live and only its stamped rows in a replay (as on 3.1.0). Before, the session kept, for each selection, the charts its clause had travelled to as they stood when it landed, and did not work them out again when a later `link` or `analyze` commit changed the links or the columns; a replayed log worked them out from the links and columns of the commit it was first read at. So one log could show two answers. With a scatter over `sales`, a chart over `regions` and the relation `sales.k → regions.k`: brush the scatter, then link it to the `regions` chart; live, that chart kept 3 rows and the selection was reported `narrowed`, and after export, import and a seek to the same commit it kept 2 rows and was reported `travelled`. The same fault showed in other cases: a second link to another chart over `regions` left that chart `narrowed` live while the first one was `travelled`; after a formula landed the brushed column on `regions`, the live chart kept the travelled set where the replay judged the column itself; a walk followed by a link to the nodes was `narrowed` live; and a seek after an import to an earlier commit showed the travel as worked out at the commit where the imported session first asked the engine for that selection (the last commit, for a selection still live there), or none until the next engine-side read. Now the travel at a commit is derived from the record up to that commit (the selection, the links and the columns there) and from the rows; the only thing kept is what the source's engine said about the clause's rows, asked when the selection lands and, for every selection in the log, when a replay lands it. On a source declared `arrival: 'growing'`, a selection carried across a relation is folded, at each position, over the rows that position names: its commit's extent (`CommitRecord.extents`, how many rows had arrived when that commit landed), or every landed row at the head. Before, a selection made from an earlier commit was read over the rows that earlier commit named: brush, two rows arrive, brush again, seek back to the first brush and brush there, and the related chart kept 2 rows live and 4 after a replay; it keeps 4 in both now. A row that arrives after a selection landed travels for it from the first position whose extent holds it (after the next engine-side read at that position, as on 3.1.0), and an earlier position never gains it. A commit of an older log, stamped with no extent, reads every landed row, as on 3.1.0. The window: after a refresh re-lands the rows (rows arriving on a `growing` source included), a selection is folded over the new rows by the next engine-side read (`overview()`, `viewQuery`, a selection) made while the cursor stands where that selection is live (or remembered by a `leave` edge). Until then a synchronous read there (`clausesFor`, `why`) serves the set folded over the old rows, also after a read at the tip, for a selection that is live only behind it; a replay of the log folds every selection over the rows it is replayed onto, so the two can differ there. On a `growing` source such a read serves the answer at the nearest earlier position the fold counted, its values and its row count together. What a user sees now: the `travelled` answer in both, 2 rows in the example. A stored log over tables that do not grow replays as on 3.1.0 at the commit the replay ends on (the log's last record; 289 of 289 generated sessions with a relation gave the same bytes there); at an earlier commit, a seek now shows the answer that commit implies. The cost: a selection on a table that a relation touches asks the source's engine once for each near column of every relation of that table, whether or not a link carries the selection at that moment (before, only where one did), and a replay asks again for each such selection in the log, in one pass over it, so replaying a long log on a table with a relation is slower than on 3.1.0, which asked nothing there; a table no relation touches asks nothing. On a `growing` source a replay folds each selection only over the rows of the positions where it is in force, as the walk did, so over a large growing table a replay costs about what the walk's own folds cost; what each answer keeps is its values (each with the position of the first row that holds it), plus one count per position where the clause is in force, never a row. Reads work the travel out once per position and reuse it, so an `overview()` with many travelling selections costs about the same as before; with no relation it is unchanged, and every reply and log of a session on a dashboard with no relation is byte-identical to 3.1.0 (a comparison run over 300 generated sessions). See "A clause travels a relation" in `src/session/README.md`.

## 3.1.0 — 2026-12-03

- On a port opened with `pathEventPaging: true`, `viz.whats_here` is no longer refused because of the number of path events. Before, a cut held at most 1,024 events: from the 1,025th on, `viz.whats_here {}` and `viz.whats_here { of: ['paths'] }` answered `{ ok: false, reason: 'OVERVIEW_REPLY_UNAVAILABLE' }` for the rest of the session, with no cut to page from, and an agent could bring that about alone by calling `viz.paths` `rename` 1,024 times after the first commit. Now a cut covers every event the journal held at the moment the cut was taken, `pathEventsPage.eventsTotal` is that count, and every event is read by following `viz.paths { action: 'events', after, max }` from `pathEventsPage.after` until `next` is null and then appending the inline `paths.events`. The served reply has the same shape as before. What a port holds stays bounded whatever the number of events: its 4 newest cuts and the 1,024 newest continuations of each cut. A held cut does not keep a journal alive once the session has replaced it, so a replaced journal of any size can be freed. A reader that follows each page's `next` straight away never meets a dropped one, and the page just served can be asked for again. Whether the overview is served is decided with `pathEventsPage` at its widest (152 bytes), so it no longer depends on the count at a tight budget either; a served reply is the same bytes, except in the band the entry on the parts a served reply carries (below) names. The cost: a budget less than 64 bytes above the smallest one that served on 3.0.0 (at 0 path events; 30 at 1 to 9 events, 2 fewer for each further digit of the count) is now refused where it was served. A continuation that was dropped is refused with `PATH_EVENTS_UNAVAILABLE` and a `detail` that says to open a new cut with `viz.whats_here { of: ['paths'] }`. See `src/agent/pathEventPaging/README.md`.

- A refusal on three routes may now carry `detail`, one or more plain sentences that say the cause and what the caller can do: `viz.whats_here` on a port with `overviewMaxBytes`, the same tool on a port with `pathEventPaging`, and `viz.paths { action: 'events' }` on that port (also `viz.paths` with no plain `action` value there). Before, each answered every refusal with a bare `{ ok: false, reason }`, so a misspelt part, an argument the tool does not take and a budget the host set too low looked the same. The `reason` codes are unchanged, and no option changed. A caller that holds no grant still gets the bare `{ ok: false, reason }`, the same bytes whatever arguments it sent (on `viz.paths`, and on `viz.whats_here` with `of` naming `acts` on a port opened with `acts`, a host call context that is not a call identity is still refused before the grant is read, with `PAYLOAD_INVALID`, a `detail` and a gap row, as on 3.0.0): these routes now ask the host's `readPosition` callback before they judge the arguments, so the callback is also asked on a call whose arguments are malformed. On the two overview routes `detail` is left out when the refusal with it would not fit `overviewMaxBytes`. Also on those two routes, `since` is now admitted only up to 38 UTF-16 code units, the length of every position a port issues (`basis.readPosition`), because a reply repeats it and a longer one names no answer the port holds: a longer `since` is refused with a `detail` that says so, where on 3.0.0 it was admitted up to `overviewMaxBytes` code units and served when the reply fit (with `since.reason: 'not-held'`), else refused. Send no `since` instead, or a position the port issued (a port with `pathEventPaging` issues none). Two refusals of a caller whose grant stands are still bare: `since` naming a position the port holds, sent without `of`, when the difference is not served; and, on a port with `pathEventPaging`, a well-formed request that needs path events (no `of`, or `of` naming `paths`) under a grant without `pathEvents`, a grant that still reads the other parts, so a malformed call under it is told its cause. A caller that compares a whole refusal with `{ ok: false, reason }` should compare `reason` instead. See "A refusal says why" in `src/agent/overviewBudget/README.md`.

- On a port opened with `pathEventPaging: true`, which parts a served `viz.whats_here` reply carries, and its `omitted` list with each reason, no longer depend on the number of path events. Before, they were chosen with `pathEventsPage` as it was, which grows a byte for each digit of `eventsTotal` and of `tailFrom`: at a budget where a part just fit, the part was carried at a small count and listed in `omitted` as `over-budget` at a larger one, for the rest of the session, even when it was the only part asked for with `of` (on the test dashboard, `{ of: ['paths'] }` at 1,773 bytes carried `paths` at 1 to 9 events and left it out from 10 events on). Now the one plan that decides whether the reply is served, made with `pathEventsPage` at its widest (152 bytes), also chooses its parts, and the reply then states its own `pathEventsPage`, whose `eventsTotal`, `tailFrom` and `after` are the true numbers of the moment. Reply shapes, `reason` codes, refusal sentences and options are unchanged, and, at every count of up to 16 digits (10^16 path events or more is no exact count, and no session reaches it), this change neither serves a request that was refused before it nor refuses one that was served. The cost: a served reply differs from before only when its budget lies less than 30 bytes (at 1 to 9 path events; 64 at 0, 2 fewer for each further digit of the count) above a budget at which the parts carried before changed, and there it leaves out a part carried before and may carry another part in its place. Because the plan keeps the room for the widest reference free, a reply can list a part as `over-budget` while some of its budget stays unused: the part would have fit by less than the difference between the widest reference and the true one (64 bytes at 0 path events, 30 at 1 to 9, 2 fewer for each further digit); at 0 events, `{ of: ['paths'] }` lists `paths` as `over-budget` for every budget from 1,739 to 1,802 bytes, though the reply that carries it is 1,739 bytes. See `src/agent/pathEventPaging/README.md`.

- On a port opened with `overviewMaxBytes`, a request that sends `since` is never refused where the same request without it is served, and when it is not answered with a delta it carries the same parts and the same `omitted` list as that request. Before, when `since` named a position the port holds and the delta from it did not fit the budget (or would not rebuild the answer exactly, as when a part is gone), the reply was a bare `{ ok: false, reason: 'OVERVIEW_REPLY_UNAVAILABLE' }`, while the same call without `since` got a partial answer; and a reply to `since` that was not a delta (a position the port does not hold, a call with `of`, also on a port with `pathEventPaging`) was packed with `since` in it, so it could carry a part fewer than the same call without `since`, or be refused where that call was served. Now every reply to a call with `since` that is not a delta carries the parts the same call without `since` carries, and the same `omitted` list with the same reasons: the whole answer when that call gets it, else the same partial one. When that reply still fits with `since` added, it repeats `since` and says on it why it is not a delta: `served` is `"full"` or `"partial"`, and `reason` is `"not-held"`, `"subset-requested"` or the new value `"delta-not-served"` (the port holds the position; `detail` says whether the delta did not fit or would not rebuild the answer). When there is no room for `since` beside those parts, the reply is the reply of the call without `since` and carries no `since` at all. So what a caller sees: a reply to `since` that is not a delta either says why on `since` or, when there is no room to say it, carries no `since`; and a call with `since` is refused only when the same call without it is refused too, with the same sentence (the first of the two refusals the entry above calls still bare is gone). Two limits. (a) On a port with `pathEventPaging` a reply that repeats `since` may hold a few fewer path events inline in `paths.events` (a review measured up to 3 fewer, in 24 of 569 replies); the rest are read in pages from `pathEventsPage.after`, so every event is still read by paging. (b) A `since` longer than a position (38 UTF-16 code units) is refused in its own sentence, as before this change (the entry above). A delta that fits is served as before, byte for byte, and so is every reply to a call without `since` and every reply to `since` that fit with the same parts before. The `viz.whats_here` tool description's sentence on `since` now says this (only that description text changed; there is no output schema), so the menu digest changed. See "A held position gets the same parts" in `src/agent/overviewBudget/README.md`.

- `applySurfaceDelta(held, reply, { budgetedOverview: true })` now says the cause of each refusal in its own sentence, with advice that leads somewhere when followed. Before, every refusal was "The held overview does not match this reply. Request a fresh unrestricted overview.", also for a partial reply (the held answer was fine) and for every reply of a port with `pathEventPaging` or of a budgeted port whose whole answer is larger than its budget, where following the advice gave the same refusal again. The sentences now say, each for its own cause: the reply is not an answer; the reply comes from a paging port, whose every reply is partial, so read each as it is and page its path events; the reply is partial, which parts it leaves out and why, that the held answer is still good, and when a port serves a whole answer or a delta; the reply carries no `overviewCoverage` (hand it to the form without options); a field of the reply is not as a port serves it; the held value is not a complete answer to lay a delta over; and, keeping the old opening "The held overview does not match this reply", a delta made by another session, at another revision of the same session (the sentence names which of the two differs), from another position or from another content, with advice that works for that cause. What the door accepts and refuses did not change, except that it takes a complete reply whose `since.reason` is `"delta-not-served"` as it takes a `"not-held"` one. A caller that compares `detail` with the old sentence should read `ok` instead. See "The door says why" in `src/agent/overviewBudget/README.md`.

## 3.0.0 — 2026-12-03

- Breaking: a delta reply of `viz.whats_here` now names the answer it was made from, and `applySurfaceDelta` (from `vizfootprint/agent`, both forms) rebuilds only from that answer. Every delta, from every port, carries one new field: `since` is `{ requested, served: 'delta', madeFrom }`, where `madeFrom` is a name such as `a-11344-1aa47054`. A whole answer gains no field and is byte-identical. Why: without a read grant a position (`asOf`) names the cursor, and a bookmark or a gap row moves the answer and leaves the cursor in place, so two different answers can carry one position. A reader could hold the other one (through two ports of one session, through one port put back on a commit it had forgotten, or from two dashboards of one definition), and the door answered `ok: true` with a stale part. Now the door names the held answer from its content and compares. What is refused that was accepted: a delta laid over a held answer of the same position and other content, in a sentence that prints both the position and the name; a delta that carries no `since.madeFrom`, or one that is not a name, whatever is held (a delta kept from 2.x, or one built by hand); and, in the budgeted form (`{ budgetedOverview: true }`), a held complete answer with a part taken out or changed by hand, in that form's one sentence. What is still accepted: every delta applied to the answer it was asked from, first the served one and then each rebuilt one, on every kind of port; and, between ports with no read grant, a held answer of equal content from another port or another dashboard, because equal content has one name (a port with a read grant issues its own positions, so there the position check refuses an answer read through another port). What to do instead: apply a delta to the answer whose position you sent as `since`; after a refusal, ask the port that made the reply again with no arguments and keep that whole answer. The name is the length of the content's stable text and a 32-bit FNV-1a hash of it. It catches a held answer that is the wrong one by mistake, and it does not stop intent. It is a 32-bit check, not a cryptographic hash: two different answers of one length share a name by chance about once in 4.3 billion pairs, and on purpose whenever someone who writes one free text the answer carries (a bookmark label, a note, a path name) and knows the rest of both answers chooses that text to; a caller who builds a held answer by hand can do the same. Content is the whole answer without `since`, `omitted`, `overviewCoverage` and `basis.readPosition`; key order does not matter. A port names its base once for each delta it serves (a budgeted port twice) and never for a whole answer; the door names the held answer once, after every other check passed (`src/agent/README.md`, "What the door admits").

- Breaking: `applySurfaceDelta(held, reply)` (the form without options, from `vizfootprint/agent`) now refuses what it cannot check, where it used to answer `ok: true`. Before, it laid any reply over any held value, so a delta applied to the wrong answer gave the new `basis` on top of old parts. Now it rebuilds an answer only from a reply and a held answer that it can check against each other. Refused, each in its own sentence: a reply whose `ok` is not `true` (a refusal, or the acts page, which carries no `ok`); a delta whose `since.requested` is not the held answer's own position (`basis.readPosition` on a port opened with `readPosition`, `basis.asOf` otherwise) or whose session or definition revision differs; a reply that leaves out parts it was not asked for (a reply to `of` that names fewer than all parts, with or without `since`); a held value that is a refusal, a partial answer or an unapplied delta; a held answer whose `basis` names no position, or that lacks a part the reply calls unchanged; a reply whose `omitted`, `since.requested` or `basis` is not what the door reads; and a reply or held answer that carries `overviewCoverage`. A reply that is not a delta and omits nothing becomes the answer and the held value is no longer read, so a part that only the held value had is not kept. A held part that a delta neither carries nor lists as unchanged is dropped, because it is not in the answer any more. What to do instead: keep the whole answer you read, ask `since` with that answer's own position and no `of`, and apply the reply to that same answer; to read only some parts, ask with `of` and without `since` and read them off the reply; after a refusal that says so, ask again with no arguments and keep that whole answer. A `complete` or `delta` reply of a port opened with `overviewMaxBytes` goes through `applySurfaceDelta(held, reply, { budgetedOverview: true })`, which accepts and refuses exactly what it did before, and the sentence names that form. A reply with any other `overviewCoverage` is a partial reply: it is read as it is, neither form makes a whole answer from it, and the sentence says only that. The form without options never throws: it reads `ok`, `overviewCoverage`, `since`, `omitted` and `basis` once, off own data properties, runs no getter on them, and refuses a getter there or a read that throws in a sentence. The name check of the entry above then reads every part of the held answer, and the answer is built from the two values as they were handed in, so hand it plain data such as parsed JSON. A sentence names at most five parts and prints at most the first 60 characters of any name, reason, position, session or revision, each as a JSON string with every other control, format or line-separator character escaped as well; the sentence for a narrowed list entry that neither side carries is bounded the same way. Two answers that carry one position are told apart by the entry above, within the limit it states.

- Breaking: an agent tool takes only the arguments its menu entry lists. `vizAsTools(session).call(name, args)` now refuses a call that carries any other argument, and so does `mcpServer(session)`, which calls it. The answer is `{ ok: false, reason: 'PAYLOAD_INVALID', detail }`. The detail names up to five of the unlisted arguments, counts the rest and says which names the tool takes. A refused call changes nothing and files no gap row. Before, an unlisted argument was ignored, and `viz.fork` and `viz.bookmark` obeyed a `verb` sent among their arguments: `viz.bookmark { verb: 'select', viewId, field, value, label }` landed a selection. Both tools now hand `dispatch` their own verb and their listed arguments only. The arguments must be one plain object. `null`, an array, a string, a number, a class instance and an object with a getter under one of its names are refused in words; before, most of these were served as a call with no arguments, and a getter that threw made `call` reject. What a caller does instead: send only the names `tools()` lists for that tool on that port, as plain JSON data; give the host's execution identity as the third argument of `call`, never among the tool's arguments, as in `port.call('viz.dispatch', { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' }, { toolCallId: 'call-1', runId: 'run-1', correlationId: 'turn-1' })` (`toolCallId` and `runId` sit at the top of that object and it has no `agentCall` field; `runId` and `correlationId` are optional; a third argument with no `toolCallId` is refused as before: with a gap row, except on the budgeted `viz.whats_here` and on `viz.selection_changes`, which refuse in their own words and file none); and call `viz.dispatch` for any act that is not the tool's own. The names are read from the schema the port serves, so `after` and `max` are arguments of `viz.paths` only on a port with `pathEventPaging`. A route that already refused extra arguments keeps its own words (the budgeted `viz.whats_here`, an acts page, a path-event page, `viz.selection_changes`, the browser tools, the walk selection reader, recent acts and point approval). Not changed: an argument `viz.dispatch` lists and the chosen verb does not read is still ignored. See `src/agent/toolArguments/README.md`.

- Breaking: no format, schema, key or code name of ordered history, of the recent-acts and selection-changes replies, or of the Vega-Lite bridge ends in a version any more. A name is a plain name, and where a version is needed it is a number in a field of its own beside the name. No earlier name is kept as an alias. `FIELD_NAMESPACE_PREFIX` of `vizfootprint/data` is unchanged: a host stores it in its database, and it is a change of its own.

  | Where | Before | Now |
  |---|---|---|
  | `format` of a receiver passed to `openHistoryReader` | `'native-match-v1'` | `format: 'native-match', version: 1` |
  | the same | `'native-undo-v1'` | `format: 'native-undo', version: 1` |
  | the same | `'native-link-v1'` | `format: 'native-link', version: 1` |
  | `format` of a receiver passed to `openValueOmissionReader` or to a dashboard join | `'value-omission-v1'` | `format: 'value-omission', version: 1` |
  | `schema` of a recent-acts reply | `"viz.recent-acts/v1"` | `"schema":"viz.recent-acts","version":1` |
  | `schema` of a selection-changes reply | `"viz.selection-changes/v1"` | `"schema": "viz.selection-changes", "version": 1` |
  | `code` of a Vega-Lite bridge refusal | `'unsupported-in-bridge-v1'` | `'unsupported-in-bridge'` |
  | the start of every reader key | five spellings | the table "Stored reader keys" below |

  **Receivers.** A receiver states its format and the version of it that the receiving consumer decodes. Each door refuses at open, in words, a receiver it does not serve. For a format the door does not write, and an earlier name is one, the sentence lists the formats and versions that door writes: `native-match`, `native-undo` and `native-link` at `openHistoryReader`, `value-omission` at `openValueOmissionReader` and at a dashboard join. For a format the door writes, opened with no `version` or with another version, the sentence names that one format and the version to open it with.

  **Replies.** The 8,192-byte limit of each reply is unchanged, so a recent-acts reply has 9 bytes less room for acts and a selection-changes reply has 12 bytes less room for entries.

  **Stored reader keys.** A host stores reader keys. A key is the `key` its `ReaderStore` files a reader's position and receipts under, and a column-history host installs it beside its checkpoint pointer. A receiver's host is also handed two keys in `openPartition(legacyKey, key, store)`: the ordinary reader's key, which stays retired while the receiver serves, and the receiver's own key. A host that keeps either one, for example as a fence that refuses the retired key, respells it by the same table, because this release hands over both in the new spelling. Only the start of a key changed. Everything after the start is unchanged, and so is the record stored under the key.

  | Reader | An earlier key starts | The same key now starts |
  |---|---|---|
  | ordinary reader, column history | `["viz.acts/1",` | `["viz.acts",null,` |
  | `native-match` receiver | `["viz.acts/native-match-v1",` | `["viz.acts",{"format":"native-match","version":1},` |
  | `native-undo` receiver | `["viz.acts/native-undo-v1",` | `["viz.acts",{"format":"native-undo","version":1},` |
  | `native-link` receiver | `["viz.acts/native-link-v1",` | `["viz.acts",{"format":"native-link","version":1},` |
  | `value-omission` receiver | `["viz.acts/value-omission-v1",` | `["viz.acts",{"format":"value-omission","version":1},` |

  To respell a key, replace the earlier start with the new start and keep the rest.

  A reader finds its record only under its exact key, so after the upgrade a store that still has the earlier keys looks empty to the reader, and a reader that finds nothing starts from the first act. The checkpoint is what tells the two cases apart. A checkpoint body now names the reader records stored for its history, as `"readerRecords":{"name":"viz.acts","version":1}`, which makes a plain body 48 bytes longer and a column-history capsule 56 bytes longer. A body without the field was written by an earlier release, under the earlier keys. This release restores it, and then refuses every door that takes that history and a reader store in words and before the store is read (`openHistoryReader`, `openValueOmissionReader`, and `reopenColumnHistory`, which restores and opens its reader in one call), until the host says once what became of the stored reader records. The wait is kept with the `session` and the `lineage` that a door reads from the history, so a copy, a proxy or a host's own view of the history waits as the history does. A checkpoint taken while the history waits is still an earlier one. The host says it where it restores, in the options of `restoreOrderedHistory` or as the last argument of `reopenColumnHistory`:

  - `earlierReaderRecords: 'moved'`: the host respelled every stored reader key as the table says, or its store keeps one record per connection and ignores the key. Each reader continues with exactly the acts it is owed, and an acceptance stored before the upgrade is still recognised.
  - `earlierReaderRecords: 'dropped'`: the host deleted the stored reader records and emptied every receiver. Each reader starts from the first act.

  The library cannot check either statement, because it finds a record only by its key. A host that says `'moved'` and did not respell its keys has made a false statement: its readers find nothing and deliver every act again from the first one, to receivers that already hold them. After the statement, the next checkpoint names its reader records, and the host restores that one with no statement. The statement is refused in words on a new history, on a checkpoint that already names its reader records, and with any other value, so it cannot stay in a host's code. A bare value in place of the options object, or of the last argument of `reopenColumnHistory`, is refused in words and never read as no statement, and so is a statement put among the reader options of column history. A checkpoint that names reader records this release does not read is refused in words that say which it reads. A typed host is asked for nothing new: `ReaderStore` is the one `transaction` method it was in 2.19, and the option is optional.

  A 2.19 process must not restore a checkpoint written by this release. A rollback does that, and so does a fleet in which both releases run. That release does not know the field, restores the checkpoint, looks under the earlier keys and delivers every act again.

  **Dashboard join.** `openDashboardJoin` is new in this release, so no release wrote a custody record or a join checkpoint with an earlier reader key. Only a build made from unreleased source did. Such a host has one way forward: this door takes `'moved'` and no statement that the records were dropped. It respells every reader key it wrote: the keys of the reader store, `key` inside each stored acceptance and each stored delivery, `readerKey` in the custody record, and the two reader keys in the `transition` of a successor. Then it opens the join with `earlierReaderRecords: 'moved'`, each time it opens with that checkpoint, until its custody record holds a checkpoint taken after the statement, which names its reader records. Without the statement the join is refused in words before the store or the custody record is read, and `'dropped'` is refused in words as well. So is a custody record that still names an earlier reader key, and so is `accept` of a delivery whose stored acceptance still names one inside. The door cannot check the statement. A source's position is only in the reader store, so `'moved'` said while the store still has its earlier keys opens a source whose reader finds no position and delivers every act again from the first one, and the host applies each a second time unless its inbox refuses it. A successor in that state is `unavailable`.

  **No store.** A reader door or `openDashboardJoin` that is given no reader store, or one without a `transaction` method, is refused at open in words that say what a store is. `openDashboardJoin` rejects with each sentence named in this entry. Every other refusal of that door is still `unavailable`.

- Breaking: a reader door (`openHistoryReader`, `openValueOmissionReader`) refuses, in words and before the store is read, anything given as its history whose `session` and `lineage` are not those of one history that `openOrderedHistory` or `restoreOrderedHistory` made. A copy, a proxy or a host's own view of a history opens where it opened before when it forwards `session` and `lineage` unchanged, and a view that forwards the fields a reader reads already does. A wrapper that also wraps or copies the `session` itself, as a deep reactive proxy does, is refused now at the doors where it opened before: pass the history, or a view that hands back the same `session`. An object built by hand in place of a history is refused.

- Newly enrolled Viz dashboards can opt into `openDashboardJoin` from `vizfootprint/session`. A trusted host with one exclusive writer can continue an already-drained reader across a supported additive join that adds a table with explicit columns, a relation, a grouped analysis, and a view. The successor reopens at the same witnessed position. The host owns the durable checkpoint, exclusive inbox reservation, exact page application and acknowledgement recovery. A pending page must drain under its original owner before cutover. This route is for sequential hosts with prospective enrollment.

- Breaking: a layered chart that previously drew after silently dropping a bound shared axis's settings now refuses to draw when that axis has no folded domain. Give the named channel values the shared axis can place so the host can fold its shared domain. Plain views and fully folded stacks retain their behavior.

- Documentation only: the root README now opens with the idea as one loop, says which parts of it work today and which do not, and gives one example per capability. The examples are one script; `readme.test.mjs` runs it, checks every `// →` line and checks seven lines of the "Not yet" list against the code. The earlier sections are kept lower in the file. Five of their sentences are corrected. One promised the package would always be `private`. Two said that every interaction lands a commit. One counted four workspaces where there are three beside the root package. One called path bookkeeping auditable; a switch, a rename and a new path are journaled without the name of who made them.

- A bar chart and a histogram now show the highlighted part of each mark, by one rule, one wording and one look (`ui/src/charts/share/README.md`). A chart is live when at least one of its marks carries a highlighted count. On a live chart every mark whose total is above zero is drawn muted in its own colour, with a thin edge in that colour where the mark is at least 3px wide and tall (a thinner mark has no edge: the edge would be the whole mark at full strength, and a count of 0 would look like all of it). The fill says the highlighted part; the mark's outline keeps saying the reader's own selection, exclusion or brush, and neither hides the other. A count from 0 to the total is known: the mark's name and tooltip say `3 of 9 highlighted` (a histogram bin: `3 of 9 rows highlighted`), and a count above 0 is drawn as a solid part over the muted total, on the same scale, ending at a thin line in the theme's ink. A count of 0 is the muted total alone. A count that is missing on that mark, not a number, negative or over the total is never clamped and never read as zero: the mark is the muted total under a hatch of thin diagonal lines in the theme's ink, with no solid part (every hatch of a chart lies on one lattice of lines at 60°, so two such marks of one chart weigh the same wherever the chart stands on the page and at a scale near 1: measured in Chromium, whose GPU raster drew a line at 45° faint on a chart half a pixel down. Chromium's software raster draws any 1px line lighter at device scale 1 on a chart drawn at its own size or under it, so there two charts either side of their own size are 5 to 7 of 255 apart), its name says `9, highlighted part not known`, and the chart's accessible name ends with one sentence that counts such marks (`highlighted part not known for 2 of 9 bars`). That sentence is not drawn in the picture. The label on a mark reads `3 of 9` or `? of 9` when every such label fits its mark; otherwise every mark keeps the label it has without a highlight. A mark whose total is 0 is drawn and named as it is without a highlight. A total is written as the chart writes it without a highlight; a part is written to 12 significant digits, and a part that prints equal to its total is known and full (`0.1 + 0.2` of `0.3`). Where the total is 2px or taller, a part above zero is at least 1px tall and a part short of its total leaves at least 1px of the total above it. A mark whose own total is `NaN` or infinite is not known, on `<VizBar>`, on `<VizHistogram>` and through a renderer. A total that is not of the number type (a string, `null`, absent) is not known on `<VizBar>` and `<VizHistogram>`; a renderer reads it as 0, as before. Before this change the bar chart drew the part behind its own opaque bar, where it could not be seen, clamped a count over the total to the total, and read a missing count as zero.

- `histogramRenderer` and a histogram layer of `layeredRenderer` now read `highlightCountField`, and declare `canHighlight: true` when it names a field. A histogram layer that already carried the option was accepted and drew nothing; it now draws the highlighted part. `<VizHistogram>` takes the count as `highlightCount` on each bin. A host sends the field only while a highlight is live and leaves it off every row on clear. With no highlighted count on any mark, both charts draw what they draw without the option; the hidden rectangles `<VizBar highlight={[]}>` used to emit are gone.

- Breaking: `highlightCountField: ''` no longer names a field. `barRenderer` and a bar layer of `layeredRenderer` declared `canHighlight: true` for it and read the row key `''`; they now declare `false` and read nothing. The CSS class `.vzf-barhl` is removed together with the hidden rectangle it styled. The highlighted part's elements are `.vzf-share-context`, `.vzf-share-part` and `.vzf-share-level`, and they carry their paint on the element.

## 2.19.0 — 2026-12-01

Trusted in-process hosts can use `openValueOmissionReader` from `vizfootprint/session` to read complete native ordered history from the beginning in a separate inbox partition. An authorized act can carry `valueOmitted: true` when its value is withheld, too large, or unsupported and the marker is separately permitted. The reason and exact byte count each require permission. Pages retain the limits of 20 acts and 8,192 UTF-8 bytes.

The sequential reference tests recovered the original delivery and acknowledgment after restart without applying the page twice. The host must order grant and recipient changes with delivery and prove that the exact delivery ID and bytes were applied durably before acknowledging. Dashboard join and checkpoint cutover use internal interfaces. Concurrent writers and network delivery require separate qualification.

- An opt-in ordered-history receiver can acknowledge an authorized act with a value-omitted marker and continue to later acts. The host separately authorizes the marker, reason and exact byte count.

## 2.18.0 — 2026-12-01

A trusted in-process host can enroll an exact walk-selection reader. It can grant access to the count and up to three sample IDs for the active native walk independently of access to the full committed selection. The reader returns the original IDs in order across bounded pages. An older selection stays readable only while the host authorizes that exact commit.

The qualification reconstructed 10,000 original IDs across 40 pages. Each page fits within 8,192 UTF-8 bytes. The reader checks the current grant and issued handle at direct return or at delivery to its private in-process inbox.

- Add a separately enrolled local walk-selection reader for trusted Viz hosts. Hosts can authorize the current walk count and sample independently from bounded pages of the exact native commit. A prepared page must still belong to its issued handle when delivered.

## 2.17.0 — 2026-12-01

A trusted in-process host can opt into `pathEventPaging` with a budgeted overview and a grant for the whole raw cut. `viz.whats_here` returns a standalone partial that can carry a recent inline tail and a reference for older rows. Use `viz.paths` with `action: 'events'` to retrieve those rows in order. New cuts are unavailable during native moves. Held cuts remain readable under their current grant, and ordered delivery retains its position.

A cut covers up to 1,024 native events. Each page returns up to 20 complete rows within 8,192 UTF-8 bytes. A host that forwards the reply rechecks the current grant and recipient immediately before enqueue.

- A trusted in-process Viz host can opt into bounded pages of exact native path events. A fixed authorized cut can be reconstructed without advancing ordered delivery.

## 2.16.0 — 2026-12-01

Hosts that opt into `pathEventOrigins` when recording and serving a session can show who performed an explicit seek or named path switch. In a `viz.whats_here` reply, an eligible event carries `origin: { actId, by }` when the current reader may see both fields for that occurrence. An event without a verified association keeps its ordinary shape.

After restoring a trusted checkpoint on a matching dashboard, the host can serve verified associations under a fresh reader grant. Older checkpoints leave earlier switches unattributed. Viz checks the reader and grant before returning the in-page reply. A host that forwards it must recheck the recipient and current grant immediately before sending.

- An enrolled host can disclose the recorded actor and act ID of an explicit seek or named path switch in an exact-position overview. Each occurrence requires permission for both fields. The host can recover verified associations from a trusted checkpoint.

## 2.15.0 — 2026-12-01

A trusted host can set `overviewMaxBytes` to cap the complete `viz.whats_here` reply in compact UTF-8 JSON after authorization. Partial replies identify omitted authorized parts and carry no complete read position. The default overview, tool menu and ordered-acts route keep their existing behavior.

Use `applySurfaceDelta(previous, reply, { budgetedOverview: true })` to adopt a complete reply or apply a delta to the same reader’s exact complete baseline. A complete replacement discards fields absent from the new reply. Partial replies cannot advance a baseline. Retire the old grant and clear its baseline when access changes.

- A trusted Viz host can opt into a UTF-8 budget for the complete overview reply. Budgeted partial replies name oversized authorized parts, and strict delta reconstruction requires the exact held position.

## 2.14.0 — 2026-12-01

An MCP host can opt into a draft-07 output schema for `viz.compare`. With that option, a checked structured result accompanies the existing JSON text. The default tool menu and text replies keep their existing bytes.

`checkVizResult` from `vizfootprint/agent` validates and detaches the compare result and identifies runtime text with RFC 6901 pointers. The pointer list is limited to 1,024 entries and 65,536 UTF-8 bytes as compact JSON. Invalid or over-limit results are refused.

- Export a result type, schema and bounded text-pointer checker for `compare`. MCP hosts can opt in to checked structured results alongside the existing JSON text.

## 2.13.0 — 2026-12-01

A trusted Viz host can opt in to ordered history for live native point/highlight links with `openHistoryReader` and a `native-link-v1` consumer. An authorized page can show the recorded agent link followed by a later human brush, each with its own act ID and actor. A visible highlight requires separate evidence from the destination view.

The host uses a separate store partition and checks the current grant, recipient, and exact pending ID and bytes immediately before sending. Pending retries recover the same page. Acknowledgement requires the exact durable inbox application. After acceptance, a retry can recover the receipt while the current grant and live journal proof still hold. Cold restore retains recorded link data without the live proof required for protected delivery or acceptance recovery. A new native append can establish its own proof.

- A trusted live Viz host can opt into serving recorded native point/highlight links in ordered history. The host must recheck the current grant and exact delivery or inbox application. The first format serves only links with proof from a live native append.

## 2.12.0 — 2026-12-01

`registerVizFrontendTools` from `vizfootprint/browser` registers two read-only tools on an existing Viz port. `whats_here` returns the active scalar point selections and their current offer stamp. `paths` returns live path names.

The helper returns results to the invoking page callback. It limits the complete reply to 8,192 UTF-8 bytes and withholds a pending result after disposal or grant replacement. The host authorizes the full projection and checks the actual recipient at send.

- Browser hosts can register read-only point selections and path names on an existing Viz port. The registration withholds pending results after disposal or grant replacement. Hosts authorize the full projection and the actual recipient at send.

## 2.11.0 — 2026-12-01

A trusted local host can opt in to `viz.recent_acts` through `openRecentActs` from `vizfootprint/agent`. The preview shows recorded acts newest first within a host-authorized history cut. It considers at most 256 indexed positions and returns up to 20 acts within an 8,192-byte UTF-8 response. Value omission and an exact remaining count require their own permissions.

The host binds the preview to its receiving port and the current cut when sending. Previewing leaves the forward reader's position, pending delivery and acknowledgement unchanged.

- Add an opt-in newest-first preview for a trusted local host to show acts within a bounded, authorized cut. The preview leaves the existing ordered delivery and acknowledgement contract intact.

## 2.10.0 — 2026-12-01

A trusted Viz host can opt into `nativeUndo` for ordered-history checkpoints and enroll a `native-undo-v1` reader. An eligible interval undo on its original attached branch still appears as a `filter`. Its `undoOf` field names the exact edit it undoes when the preceding interval, the edit, the intervening point and the undo all fit on one authorized unfiltered page. The reader needs a separate current `discloseNativeUndo` grant.

The host verifies the v3 checkpoint against its trusted pointer and fences older writers before publishing it. It binds the current compatible receiver to its reader and separate durable inbox, checks the exact delivery ID and bytes at enqueue, and verifies inbox application before accepting or recovering the receipt. Existing ordinary readers and v2 restore keep their behavior. Promoting a v2 checkpoint supplies no undo witnesses for earlier acts.

- A trusted Viz host can opt into reporting the exact edit restored by a native interval undo when the supporting acts fit in one authorized ordered page.

## 2.9.0 — 2026-12-01

Import the frozen `ORDERED_ACT_KINDS` list and its `OrderedActKind` TypeScript union from `vizfootprint/session`. The 20 names describe projected ordered-history rows, including selections, filters, clears, branch moves, bookmarks, and refusals. Each reader still applies its current grant and delivery format’s value rules.

- Hosts can import `ORDERED_ACT_KINDS` and its `OrderedActKind` type from `vizfootprint/session`. The list describes projected ordered-history names. Each reader still applies its own grant and value rules.

## 2.8.0 — 2026-12-01

A trusted same-process host can opt into human approval for one non-null scalar point selection at the current attached tip of a fixed-inline dashboard with `openPointApproval` from `vizfootprint/agent`. While the enrollment and audit grant remain current, the host can recover the in-memory receipt for the exact native append and spent decision after a later step fails.

The host authenticates the human, routes grant replacement and revocation synchronously through the live owner, and checks the receiving connection’s current authority at the actual send. The receipt proves the append and spend. Ref updates, fold settlement, chart rendering and recipient delivery each require separate evidence.

- A trusted same-process Viz host can opt into human approval for one point selection at an attached current tip. The live receipt binds the spent decision to the exact native commit.

## 2.7.0 — 2026-12-01

Browser hosts can opt in to `readPosition` on a reader’s live port. Pass `basis.readPosition` as `since` to reconstruct the overview after a bookmark. If the position is unavailable, an unrestricted read returns the complete authorized overview and a new position. A read with `of` returns only the requested parts, marks the fallback `partial`, and issues no position. Keep the last complete overview until an unrestricted read replaces it.

Positions are scoped to the reader and its current grant and expire on reload. Selection offers still use the cursor’s `asOf` stamp. Saving a bookmark leaves the cursor in place, so a selection can still use the earlier offer. Once that selection moves the cursor, an immediate retry with the earlier stamp returns `stale-offer`.

- Browser hosts can enable `readPosition` on an individual agent port to reconstruct its complete overview after a bookmark. The position belongs to the live reader and its current grant. A bookmark can change the overview while its selection offer stays valid.

## 2.6.0 — 2026-12-01

Viz 2.6.0 adds an opt-in way to carry accepted ordered history across one compatible, unused column. The migration supports one exclusive dashboard and session, a fixed keyed inline table, and a drained ordinary ordered-history reader. The existing definition and row values stay intact. The reopened reader retains its accepted position and witness, and the next commit ID follows the source allocator even when a prior reservation is absent from the journal.

The host owns the durable cutover. It verifies the current authority, source checkpoint pointer and reader state, reconciles pending delivery and inbox work, and installs the successor checkpoint and reader position in one transaction. If the acknowledgement is lost, the source stays fenced while the host reads back the durable result. Ordinary v2 restore still requires the same definition.

- Hosts can opt into carrying a drained ordinary ordered-history reader across one compatible, unused column on an exclusive fixed-inline dashboard. The successor preserves the accepted prefix and continues the source commit allocator. The host owns durable cutover and recovery.

## 2.5.0 — 2026-12-01

Ordered-history readers can opt into `native-match-v1` to receive native include and exclude selections and the actions that follow them. Each page keeps the existing 8,192-byte UTF-8 limit. The default reader still serves scalars and flat scalar arrays. If the next act it must deliver is an include or exclude match selection, it returns `unsupported-value` and leaves that act unread.

The host must admit a compatible receiver, bind each send to its current endpoint, and record durable application of the exact delivery before acknowledging it. Its store must order receiver replacement with the acceptance commit. On upgrade, the host atomically transfers the reader position, outstanding delivery, receipts and associated inbox/outbox state while permanently retiring the old scalar key.

- Hosts can opt match-capable ordered-history readers into typed include and exclude selections. The host transfers the existing reader position and outstanding delivery to a separate store partition and fences legacy workers. The admitted receiving connection must still be current at handoff and must durably apply the exact page before acknowledgement. The prior delivery keeps its original boundary. The legacy partition stays retired.

## 2.4.0 — 2026-12-01

Hosts that authorize `discloseSamePageReversal` can receive `nettedOut: true` on an interval brush when its exact ordinary clear immediately follows it on the same native path and in the same delivered, unfiltered page. The reply still holds up to 20 acts and 8,192 UTF-8 bytes. If adding the flag would exceed that byte limit, Viz serves the original ordinary page. An absent flag makes no claim.

Recovery and acknowledgement of an annotated delivery require a current equivalent grant for the acts and the reversal relationship. Authorized redelivery preserves the original ID and bytes. Before opting in, hosts must keep older reader versions away from the protected delivery store. To roll back, retire protected deliveries and resume from the reconciled accepted position under a new policy revision.

- An unfiltered ordered-history reader can opt in to marking a brush when its exact same-path clear appears on the same delivered page. The host grants this relationship separately from access to each act.

## 2.3.0 — 2026-12-01

The `selectionActors` option is available through `session.overview` and `vizAsTools`. When the source commit is unavailable, its actor fields are omitted.

- Hosts can opt in to recorded selection actors with `selectionActors`. Active selections can name the requester and computer from the landing commit. Cleared selections keep the clearing commit ID and can name its requester.

## 2.2.0 — 2026-12-01

Hosts can discover dashboard tools before opening a session and opt into reversible names for provider calls. Scalar explanations now check direct reads against the recorded value before citing a writer.

- Hosts can discover the Viz tool menu without opening a dashboard and opt into reversible provider-safe names for discovery and calls.

- Scalar explanations cite state only when the analysis binds its output to a key in the same run. Custom analysis authors can use `readRecordedScalar` for direct state reads. Other scalar results remain available and report missing kernel evidence.

## 2.1.0 — 2026-12-01

This GitHub release adds two opt-in reads for dashboard actions and extends the evidence reported by kernel explanations.

- Hosts can now serve ordered dashboard actions through the optional `acts` part of `viz.whats_here`. The reader reports selections, interval brushes, clears and axis changes with their recorded actors. It also records cursor and path changes, bookmarks and refusals. Pages hold up to 20 actions and 8,192 UTF-8 bytes. After reload, a host can recover an unacknowledged page by restoring a trusted checkpoint, reopening the reader with a current grant for that session, and retaining the reader’s durable delivery state and outstanding delivery ID.

- Hosts can opt into a bounded committed-selection history tool on the agent and MCP entries. It preserves scalar values and recorded actors, and its markers belong to one live registration.

- Kernel explanations preserve reported outside inputs, started calls (including calls with no named targets), and outside-input evidence gaps from supporting readers. The tool description explains these limitations and keeps the warning that a false limit flag does not establish completeness.

## 2.0.0 — 2026-11-27

A major, because a definition that built on 1.0.0 can now be refused: a
logarithm, bounds or `zero` declared on an axis that cannot honour them, and
count bounds or a count off its axis, are refused at the definition door with
a sentence that says what to do instead. Hosts that called `ticksThatFit` or
`<Axis>` directly also have a changed contract (see their entries). Renderer
protocol is 1.12. All four workspaces stay private; nothing is published to
npm in this release.

- Date-order notes name layer-read occurrences, distinguish the fact from a selectable date interval, and use compact words before refusing a small chart. Full words remain accessible; line brush renders reuse the same assessment. The date-order reading type is exported by the UI package.

### Added: date-text ordering warning

- Folded temporal domains report a positive inspected-string ordering witness.
  The built-in frame and line show the same scoped warning visibly and in the
  accessible name, in a separate annotation band. Original strings, intervals,
  SQL, brushing and replay are unchanged; an absent witness promises no safety.
  This amends the unreleased renderer protocol 1.12.

### Internal: temporal domain ownership

- Move the existing temporal fold and instant reader into their own module,
  with the domain type in a shared owner. Domain values, parsing, tie handling
  and the public frame exports are unchanged. No date-order warning is added.

### Correction: a date axis is folded by instant, not by text

- The fold made a date span by comparing the cells as text. That is
  chronological order only while every cell is spelled the same way. A
  column that mixes spellings is not in text order: `2026-04-01T23:00-05:00`
  sorts before `2026-04-02T01:00Z` and is three hours after it. A chart
  places a date as an instant, so the span could leave a row the chart
  draws outside its own axis, and the chart then said so about data that
  was only spelled differently.
- The fold now compares what `Date.parse` makes of each cell, the same
  reading the charts place it by. The answer is still the earliest and the
  latest cell as written, so a column folds to the pair it always did
  wherever text order was already chronological. It was not at a few edges
  even in one spelling (a day that does not exist, such as `2026-02-30`; a
  month 13; a clock time in a daylight-saving gap; a year before zero);
  there the fold now agrees with the chart.
- The reading is `Date.parse`'s: a date-time with no zone is read in the
  zone of the process that folds, and text that is not ISO-8601 is read as
  a date wherever the JavaScript engine reads it.
- A string no date can be read from is now an absence, as an invalid `Date`
  already was. It used to be compared as text and could become an end of
  the axis that no chart could read.

### Correction: a chart says "declared bounds" only where bounds were declared

- A chart that draws a mark outside the span of its axis says so in words.
  Two sentences exist: one for DECLARED bounds, which says either the
  bounds are wrong or the data is, and one for a span the chart was merely
  given, which blames nobody.
- A chart could not tell which kind of pair it held. The scatter and the
  line's value axis always said "declared bounds", also for a span a frame
  had folded from the rows, where nothing was declared.
- The chart is now told: `ChartDomain.declared` (`{ x?: boolean, y?:
  boolean }`), set by the stack door and the plain-view door for the axis
  whose pair was read off `bounds`. The scatter and the line choose their
  sentence by it, on both axes (`declaredOn`). The line's x axis, which
  never said "declared", now does where its bounds are declared.
- **A change for a host that hands a chart a `domain` itself:** with no
  `declared` the scatter and the line's value axis now say "outside the
  span this axis was given […]" where they said "outside its declared
  bounds […] — bounds say what the quantity CAN be…". Pass `declared: { y:
  true }` for a pair that is a declaration.
- Unchanged: a count axis (bar, histogram) and a mark with width (a
  histogram's bins, a heat map's columns, a box) say the neutral sentence
  either way. A count names both the pair it was given and the pair it
  drew. A bin's or a column's edges are the binning's choice, and a box
  reaches past the span when only an outlier does, so the sentence about
  wrong data would not be true of them.

### Correction: a logarithm, bounds or `zero` on an axis that is not a number axis is refused

- All three are statements about numbers. On a category or a date they
  were read as nothing: the axis was drawn as if the setting had not been
  declared, with no word.
- The definition door already refused `transform: 'log'` and `bounds` on a
  column declared as a date or a string. It now refuses `zero` there too
  (`frame.x.zero needs a number — view "net" binds x to "group", a
  string`). **A break:** a definition that declared `zero` on such a column
  built before.
- The door judges the column a mark binds at the start, where its type is
  declared. A column whose type is not declared, and a column a view is
  bound to later, are judged by the renderer. A view drawn alone, and a
  layer of a stack, now refuse any of the three on a channel the fold made
  a band of categories or a run of dates (`… on an axis the frame folded as
  a category. Drop it, or bind x to a number.`). On an axis the mark makes
  a band, a bar's category or a box plot's x, a logarithm or bounds are
  refused whatever the column, and `zero` where the fold made the column a
  category or a date (`… and a bar's category is a band. Drop it.`). **A break:** that chart drew before, with the
  setting ignored.
- So that the renderer can see `zero`, the fold echoes a declared `zero`
  on a channel it folded as a category or a date, where it could not apply
  it (`ResolvedChannel.zero`; recorded under protocol 1.12). On a number
  axis the fold applies it and the answer is unchanged.
- Not caught, two cases. `zero` on a bar's category or a box plot's x
  bound to a number column of undeclared type: the fold applies it to a
  span the band never reads, and does not echo it. And a logarithm on an
  independent channel over columns that are not numbers, in a stack: the
  fold gives an independent channel no scale kind.
- New export from `vizfootprint/def`: `needsANumberRefusal`, the one owner
  of the sentence.

### Correction: a declared axis with no span to fold reaches the picture of a view drawn alone

- The fold answered nothing for a channel with no readable cell (the read
  was refused, every cell was a silence, `basis: 'rows'` read no rows, a
  logarithm could place none). A curve, a zero line or bounds declared on
  that channel then reached no picture, with no word: a view that declared
  a logarithmic axis over values a logarithm cannot place drew a linear
  one.
- The fold now answers an entry for such a channel where one of the three
  was declared: the declaration, `unfolded: true`, `scaleKind` (what the
  column would have folded as), and no span. No span is invented. Where the
  column's type is unknown too, declared bounds or a declared logarithm say
  it is a number.
- A view drawn alone draws it: a logarithmic axis with the count of values
  it could not place; declared bounds as the axis over no rows; a declared
  zero line on the chart's own extent.
- **A stack does not, and is drawn exactly as before.** With no span each
  layer stands on its own extent, and one axis or one zero line over them
  would be untrue, so `layeredRenderer` reads the frame without such
  entries. That a stack drops such a declaration with no word is older than
  this change and is a task of its own.
- Still dropped, for a view too: `zero: true` on a channel with no span (it
  asks a span to reach zero, and there is none), and a zero line alone on a
  column whose type is unknown.
- **Protocol 1.12, for a reader of `RenderState.frame`:** a shared channel
  may now be this entry. It has no `scale` and no `domain`. Code that reads
  `domain` only after matching `scale` to a kind is unaffected. Code that
  treats "not quantitative and not categorical" as a date axis and then
  reads `domain` must add a check. New exports from `vizfootprint/def`:
  the type `UnfoldedDomain` and `scaleKindOf(channel)`, which answers what
  a shared channel's column is whether or not a span was folded.
- A channel that declared none of the three still gets no entry.

### Correction: the definition door refuses what the renderer refuses about a count

- The renderer refuses three declarations about a bar or a histogram,
  because each would draw something untrue. The definition door accepted
  all three, so a definition it passed could be refused when drawn. The
  door now refuses them too, in the renderer's own sentences:
  - bounds on the `y` a bar or a histogram binds that do not start at zero,
    or end below one (a count is drawn from zero whatever is declared);
  - `transform: 'log'` on the `y` a histogram binds (its `y` is its count;
    its bin axis, `x`, may still be logarithmic);
  - a bar or histogram layer that binds no `y` beside a layer that binds
    one (the count would be read against an axis that is not its own).
- A layer is judged by what its `initial` binds (a layer cannot be
  re-encoded). A plain view is judged by its `channels`, because one
  `reencode` would bind them: a plain bar that declares `y` with bounds
  [2, 20] is refused although it binds no `y` yet.
- **A break:** a definition that declared one of these built before and is
  now refused by `validateDashboardDef` and `buildDashboard`, with the way
  out in the sentence.
- In the renderer, bounds with a bound that is not a finite number (only a
  frame folded by hand can hold one) are refused under a count.
  `[Infinity, 0]` was refused before; `[0, Infinity]` was drawn exactly as
  if no bounds had been declared, and is now refused too.
- Each law has one predicate and one sentence, exported from
  `vizfootprint/def`: `COUNT_MARKS`, `boundsFitACount`, `countBoundsRefusal`,
  `histogramCountLogRefusal`, `countOffAxisRefusal`. The renderer asks the
  same ones.
- Not a door matter: a shared `y` whose rows reach below zero under a bar
  and a line depends on the data, and is refused when drawn.

### Correction: a count that binds no y is refused beside a layer with a y axis

- In a stack, a bar or a histogram that binds no `y` is scaled by its own
  ceiling and draws no axis. A layer beside it that binds `y` has one
  drawn. So the plot held one `y` axis that the count was not on, and every
  bar was read against numbers that were not its own, with no word.
- **That stack drew before and is now refused in words.** The sentence
  names the way out: bind the count's `y` to its count field, or give the
  count a frame of its own. With its `y` bound the layers share one scale
  or take two that the frame says in words, or the stack is told its next
  step in words (a bar on a scale of its own must be declared first; a
  shared `y` below zero, or with bounds a count cannot stand on, has its
  own sentence).
- Judged only where a `y` axis is drawn. A stack in which no layer binds
  `y`, or whose merged guide was folded with no `y`, draws none and is
  drawn as before.

### Added: a test that walks every axis key a plain view may declare

- `AXIS_KEYS` is exported from `vizfootprint/def`: the keys a definition may
  declare on the axis of a view with no layers (`transform`, `domain`,
  `basis`, `guide`, `zero`, `zeroGuide`, `bounds`).
- A new test takes that list and, for each key, builds a real definition,
  reads the view from the store, folds it through `viewFrameFor` and draws
  it with the scatter renderer. A key added to the definition fails the
  test until it has a case. For `transform`, `zero`, `zeroGuide`, `bounds`
  and `basis` the case fails if the key is lost at the session, the store,
  or the fold; for `domain` and `guide`, which have nothing to change on a
  view with no layers, it proves only that the entry survives. No
  behaviour changes.

### Added: `viewFrameFor`, the frame door for a view with no layers

- A definition may declare axis settings on a plain view (a logarithmic
  curve, a zero line, bounds, reaching zero, which rows), and since the
  change below the single-mark renderers honour what `RenderState.frame`
  holds. But the adapter's `frameFor` folds layers and answers `{}` for a
  view with none, so those declarations never reached the renderer.
- `viewFrameFor(session, { viewId, table, chartKind, encodings, columns,
  frame })` folds the channels the definition named and the view binds, and
  nothing else. An axis the definition said nothing about gets no entry, so
  it is still drawn on the chart's own extent with its own margin.
- Rows are read as for a layer: `basis: 'rows'` at the view's own address,
  `'table'` with nobody's clause. Silences are dropped by the same code.
- `chartKind` is required, in the definition's word: the mark decides the
  zero default, so a bar's and a box plot's magnitude axis folds to reach
  zero.
- A host that draws plain views calls it and pushes the answer when it is
  not empty. Nothing calls it for the host: a host that does not call it
  draws as before.

### Correction: a view drawn alone honours what its frame holds for its axes

- The five single-mark renderers (scatter, line, bar, histogram, box plot)
  handed their chart an empty domain whatever `RenderState.frame` held. A
  logarithmic position axis, a zero line, declared bounds and a span folded
  to reach zero were all dropped for a view with no layers, in silence. A
  stack of layers honoured them.
- A view drawn alone is now treated as a stack of one: for each channel it
  binds to x or y that has an entry on the frame, the same function that
  builds a layer's scales builds its own, and the same list of refusals
  judges it, naming the view.
- **Visible changes** for a view whose frame holds an entry for its axis:
  - the axis is drawn on the span the fold gives it, with no empty margin
    at its ends, as a layer's is. An axis with no entry keeps its own
    extent and its margin;
  - a category list is the fold's: slots in the fold's order, and an empty
    slot for a category with no row. Before, a plain bar or line ordered
    its slots by its rows whatever the frame listed.
- **Refused in words now, alone and in a stack**, where the picture was
  drawn wrong or a declaration was dropped:
  - a logarithmic `y` under a bar or a box plot, in the definition door's
    own sentence, and under a histogram, in the renderer's own (each was
    drawn linear, in silence);
  - bounds on a bar's or histogram's `y` that do not start at zero or end
    below one (the count was drawn from zero, in silence);
  - for a view alone: a scatter whose x was folded as categories (every
    point was drawn at one x), a zero line its mark does not draw, and a
    histogram whose x was folded as categories.
- In a stack that was already refused, the sentence shown first can now be
  a per-layer one (a zero line, a drag) where it was a cross-layer one (two
  bands, a box plot on a shared band, a line split into series). Both are
  true; the second follows once the first is fixed.
- A view with no entry for either axis is drawn exactly as before.
- Reached today by a host that folds a frame by hand; the adapter does not
  yet fold one for a view with no layers.
- New export from `vizfootprint/def`: `logOnExtentRefusal` (the one owner
  of the sentence for a logarithm on a magnitude).

### Correction: every chart says what stands outside the span its axis was given

- A chart handed a span draws on it, and a mark past the span is drawn at
  its true place, which is past the plot's edge. The scatter and the line's
  value axis counted those marks and said so, in the picture and in the
  accessible name. The bar, the histogram, the box plot, the heat map and
  the line's x axis drew them in silence. They now say it too.
- The new sentence blames nobody: `x has 2 bins that reach outside the span
  this axis was given [25, 75]`. A chart is not told whether its span is
  declared bounds or one a frame folded, so it does not say "declared".
- It quotes the pair as it was given, and the pair as drawn where they
  differ: a count axis (bar, histogram) is read from zero, `given [3, 5],
  drawn as [0, 5] because a count is read from zero`; a flat or logarithmic
  pair is opened.
- A date axis writes a day, or the whole instant where a bound is not the
  start of a day.
- Nothing is moved, hidden or refused; a chart with nothing outside, or
  with no span given, is drawn as before. The scatter's and the line's value
  axis sentences are unchanged.
- New helper `dateOfEpoch`; `OutsideAsk` gains `undeclared`, `count`,
  `noun`, `format`, and takes a mark's two ends as a pair.

### Correction: a refused stack is told a way out that draws, with three layers too

- A bar and a line on one shared `y` that cannot stand on one span are
  refused in words (the change below). Where three or more layers bind
  `y` the sentence said to resolve `y` as `independent`, which is refused
  in turn: a frame has two sides and no third. There the sentence now says
  to draw the count on a frame of its own, and it names every count that
  binds the `y` (two bars and a line: both bars). Where two layers bind
  `y` the sentence is unchanged.

### Correction: a bar and a line on one shared y are drawn on one span

- In a stack, a bar or a histogram is read from zero and scales by zero up to
  the ceiling. A line handed the same shared `y` scaled by the folded pair.
  On a `y` folded as 40…100 the bar stood on 0…100 and the line on 40…100,
  under one axis that read 0…100, so the line was mislabelled.
- Where a count binds the shared `y`, every layer that binds it now takes
  the count's span (zero up to the ceiling, never a ceiling below one), which
  is the span the merged guide already ticked.
- **Two stacks that drew before are now refused in words**, each a count
  and a line that bind one shared `y`: one whose `y` declares `bounds` that
  are not a count's span (they do not start at zero, or end below one), and
  one whose folded `y` reaches below zero. In both the two layers stood on
  different spans. The sentence names the way out: a bar declared first with
  `y` resolved as `independent`; a histogram on a frame of its own.
- Unchanged: a bar that binds no `y` beside a line on the shared `y`.

### Correction: a filter's bound keeps the row it was taken from, on the SQL engine too

- The SQL engine (DuckDB) was handed a filter's numbers as plain decimal
  text. DuckDB reads such text as a fixed-point DECIMAL, and its conversion
  to the DOUBLE a column holds is not exact, so a filter whose bound is a
  value in the data could leave that row out. Measured on 5,000 doubles,
  `"v" BETWEEN v AND v` found its own row for 4,860. The memory engine
  compares doubles exactly, so the two engines disagreed (a reviewer saw 21
  of 400 intervals one row short on DuckDB).
- The statement the SQL engine runs now writes a number with a fraction in
  exponent form, which DuckDB reads as a DOUBLE: 5,000 of 5,000, for
  `BETWEEN`, `>=`, `<=`, `IN` and `=`. Whole numbers are written as before.
- **What a result reports and what the log records are unchanged.**
  `evaluate().sql` and `CommitRecord.predicateSQL` keep the plain decimal
  text, byte for byte. Only the statement handed to the engine differs, and
  only where a bound has a fraction.
- Every statement of a call runs the exact text: the window, its separate
  count, and both statements of a find.
- Two limits. A number with a fraction compared with an integer column makes
  DuckDB cast the column to DOUBLE for that comparison, so on a host's own
  BIGINT table two neighbouring values past 2^53 compare equal. And the
  Mosaic adapter still hands a host's coordinator the plain decimal text.
- New exports from `vizfootprint/data`: `executablePredicateSQL` and
  `exactLiteralSQL`.

### Correction: a tap at the edge of a histogram picks the bucket that stands there

- A tap beside a histogram's plot is held at the plot's edge. At the right
  edge the value worked back from that pixel could fall past the last
  bucket's end in its last digit, so the tap cleared the selection where it
  should have picked the last bucket (94 of 200 logarithmic and 13 of 200
  linear generated histograms). The tap now reads the value through
  `pointerValue`, as the scatter's and the line's drags do.
- `pointerValue` answers the scale's own inverse for a domain with no
  length (one value): such a scale reports the same number for both ends,
  which is not what stands at the far end of its range.

### Correction: a line's drag across the whole plot holds its two end points

- A line over numbers records the value under the pointer unrounded, and
  always did. At an edge of its plot the edge pixel's value could differ from
  the axis's own end in its last digit, so a drag across the whole plot left
  an end point out: usually the highest (a reviewer measured 12 of 150 linear
  and 66 of 150 logarithmic drags), and on a logarithmic axis sometimes the
  lowest. A pointer held at an edge of the plot is now the axis's own end,
  exactly: the rule the scatter took in the change below.
- New export `pointerValue(scale, px)`, the one owner of that rule; the
  scatter and the line both call it.

### Correction: a drag on a scatter records the value under the pointer

- A scatter rounded the two ends of a dragged range so they read cleanly. A
  rounded end has moved: a drag that reached the edge of the plot, where the
  smallest or the largest value can stand, left that value outside its own
  range about half the time on a logarithmic axis. The scatter now records
  the value under each end of the drag as it is, never rounded, which is the
  rule the line chart already kept. A pointer held at an edge of the plot is
  recorded as the axis's own end, exactly.
- **Behaviour change:** a range recorded by a drag on a scatter carries all
  its digits (107.33333333333333 where it was 107.33). Round it where it is
  shown; `roundToAxis` is for that and is unchanged.

### Correction: one value on a logarithmic axis is drawn inside the plot

- A chart with a single distinct value on a logarithmic axis widened that
  value by plus and minus one before the logarithmic clamp, so a value below
  about 0.11 was drawn far outside the plot with nothing said (a line or a
  scatter with x = 0.001 put its point at −848 px). It now gets a decade
  either side and stands in the middle, on the scatter's two axes, the line's
  two axes, the histogram, the heat map and a frame's guide.
- `domainOr` takes an optional third argument, the axis's kind, and
  `extentFor` no longer widens one distinct value on a logarithmic kind. A
  chart of your own on a logarithmic channel should pass the kind.
- A drag across a scatter's logarithmic x is rounded to significant digits:
  as many as it takes to tell one pixel from the next at that value, and
  never fewer than four (`roundToAxis` takes the axis's kind and what a pixel
  is worth). It was rounded to decimals chosen from a linear span, so a drag
  around 0.001 recorded [0, 0]. This changes what a drag on ANY logarithmic
  scatter records, not only one with a single value.
- A value outside a declared pair on a logarithmic axis is counted against
  the axis as it is drawn (`outsideNotes` takes the axis's kind). Where that
  differs from the declared pair (a flat pair, or a low bound at or below
  zero) the sentence names both: "outside its declared bounds [0.05, 0.05],
  drawn as [0.005, 0.5] on a logarithmic axis".
- `logDomain` keeps its decade inside what a number can hold, and `logTicks`
  answers nothing for a span with no finite end. A value near the smallest
  number threw, and one near the largest could loop without end.
- A declared flat pair at or below zero on a logarithmic axis now gets the
  placeholder decade 1 … 10, as an undeclared one always did.
- A linear axis is unchanged.

### Correction: a line over numbers follows a logarithmic x

- A line chart whose x is a run of numbers ignored `domain.transform.x`:
  under a logarithmic x it placed its points linearly, while a frame's guide
  and a point layer on the same frame placed them logarithmically. One value
  stood on two different pixels. The line now takes the declared curve.
- A point whose x a logarithm cannot place (zero or below) is not drawn and is
  counted in the chart's accessible name and in the picture, with the means a
  logarithmic y cannot place. A drag reads back the logarithmic span.
- A line over dates or a band is unchanged: a date has no logarithm and a
  band has no scale, so the key is ignored there.

### Charts: a frame's guide is ticked the way a chart's own axis is

- **Behaviour change.** The one axis a frame draws for a stack of layers was
  ticked at three even cuts of its span, rounded to a tenth: 0 … 20 read
  "0 6.7 13.3 20", and a signed span did not label zero. It now follows the
  rules of the charts' own axes: round values inside the span, written to the
  step's precision or against one unit, as many as have room. It asks for
  four steps, as the line chart does (the scatter asks for five).
- The guide is ticked over the span the layers draw on. A constant column
  (a flat span) used to put its tick at the plot's edge while the mark stood
  in the middle, and a span given backwards was mirrored against the marks.
  A stack that holds bars or a histogram is read from zero, as those marks
  are drawn. New export: `countSpan`, the one rule the bar, the histogram
  and the guide share for a count's span.
- A y label wider than the margin is squeezed into it, and an x label near
  the edge is moved inside the drawing. Both used to be cut off.
- A logarithmic axis shows the decades that have room. A date axis keeps its
  three even steps, each read back as its day, and drops days that would
  touch.
- The guide is drawn by `<Axis>`; its elements are inside
  `<g class="vzf-axis-part" data-axis-orient="…">`.

### Charts: the bar chart's count axis is ticked at round values

- **Behaviour change.** The count axis a bar draws as the first scale of a
  two-scale frame was ticked at three even cuts of its ceiling, rounded to one
  decimal: a tallest bar of 130 read "0 43.3 86.7 130". It is now ticked at
  round values from zero ("0 50 100"), as many as a line of text allows, and
  large counts are written against one unit ("0.5M"). The ceiling itself is
  labelled only when it is a round value.
- The ticks are still placed by the bars' own scale, and zero is always one
  of them. A ceiling that is not a number draws no label, where it wrote "NaN".
- The axis is drawn by `<Axis>`; a label wider than the margin is squeezed
  into it.

### Charts: the box plot's value axis is ticked at round values

- **Behaviour change.** A box plot's value axis was ticked at five even cuts
  of the data's extent, rounded to two decimals: values 2 … 99 read
  "2 26.25 50.5 74.75 99", and values 0.001 … 0.004 read "0" five times. It
  now follows the scatter's and the line's rules: round values inside the span
  the axis drew, written to the step's precision, as many as have room.
- A label wider than the margin is squeezed into it. It used to be cut off by
  the edge of the drawing.
- A date axis keeps its four even steps, each read back as its day. Days that
  would touch are now thinned, and a day wider than the margin is squeezed
  into it (it used to start outside the drawing and read "6-04-01"). A span
  shorter than a day still reads as one day several times.
- The ticks are worked out only when the chart draws its axis.
- The axis is drawn by `<Axis>`.

### Charts: the axis part takes placed ticks, and draws the line chart's x axis

- **Breaking for a host that used `<Axis>` from the change below** (the
  packages are unpublished): a tick is now `{ position, label }`, already
  placed in pixels, where it was a value plus a `scale` prop. `placeTicks`
  does that step for value ticks. `edges` and `labelRoom` are one option,
  `labelBounds`, the drawing's left and right edges.
- A tick can name its `textAnchor`, be `slanted`, and carry a `title` (the whole
  text of a shortened label). With these the line chart's x axis (dates,
  numbers or bands, level or slanted) is drawn by the same part. What the
  chart draws is unchanged.
- New exports: `placeTicks`, `AxisTick`, and the slant's two numbers,
  `TICK_SLANT_DEG` (read by the axis part and the label-fitting rule) and
  `TICK_SLANT_DROP` (read by the axis part and the line chart's room for
  slanted labels).

### Charts: one axis part

- New primitive `<Axis>` (`orient`, `scale`, `ticks`, `at`, `range`, `edges`,
  `labelRoom`, `hue`): the line a scale stands on, its tick marks and their
  labels. The scatter's two axes and the line's value axis are drawn by it.
  What they draw is unchanged; each axis's elements are now inside one
  `<g class="vzf-axis-part" data-axis-orient="…">`, so their order in the
  markup changed. Select an axis by `[data-axis-orient]`, not by position.
- New exports: `Axis`, `AxisProps`, `AxisOrient`. The prop names may change
  while the other charts move to the part.
- Not in this change: the bar, histogram, box plot and heat map, the line's
  x axis and the frame still draw their own axes.
- README correction: it still said the last label of a horizontal axis could
  run past the right edge. That was fixed in the change below.

### Charts: axis labels are fitted the way the known chart libraries fit them

- **Behaviour change.** When the labels of a linear axis would run together, a
  scatter and a line now take a coarser round step (0 500 1000). They used to
  keep every k-th label with the first and the last forced, which on that axis
  left 0 and 1000 only. The tick count follows the room and the scale picks the
  step (Observable Plot's `tickSpacing`; the usual D3 `ticks(count)` call).
  When no round step leaves two labels that fit, every second (third, …) tick
  is kept, counted from zero; failing that, zero and one end; last, the first
  and the last round tick. An axis shows at least two labels. Zero keeps its
  label for as long as a second label fits beside it.
- A logarithmic axis keeps every label that has room, each measured by its own
  width (Vega's `labelOverlap: 'greedy'`). It used to drop every second label
  along the whole axis when only one end was crowded. The last tick can now be
  dropped; an axis left with two labels shows its first and its last.
- The label of an x tick near the edge of a scatter is moved in so that all of
  it is drawn (Highcharts' `overflow: 'justify'`). It used to run past the
  right edge and lose a character.
- **Breaking for a host that calls it directly:** `ticksThatFit` now walks the
  ticks and keeps what fits; it no longer keeps every k-th tick. For a linear
  axis use the new `roundTicksThatFit`.
- New exports: `roundTicksThatFit`, `labelsFit`, `labelCentre`.
- Not in this change: a margin a host can declare and one that grows with its
  labels; a line's x axis, the frame's shared axes, the box plot and the bar
  chart.

### Charts: a value label is shown whole, and two tick labels do not touch

- A value label wider than a scatter's or a line's margin was cut off at the
  edge of the drawing: "12345.0010" was drawn as "345.0010". It is now squeezed
  into the margin (`textLength`), every character kept.
- Tick labels that would run together are thinned to every second (third, …)
  tick, first and last always kept, on a scatter's two axes and a line's value
  axis, logarithmic axes included. A dropped tick is not drawn at all.
- New exports: `ticksThatFit`, `squeezedLength`, `TICK_CHAR_PX`,
  `TICK_LINE_PX`, `TICK_GAP_PX`.
- Not in this change: the last label of a horizontal axis can still run past
  the right edge and lose its last characters; and a margin that grows with
  its labels.

### Correction: `VizTheme` alone is enough for charts to draw

- A chart inside `<VizTheme>` with no `.vzf` element above it had no layout
  and was drawn unstyled (no axis lines, the browser's default ticks and
  labels): the wrapper declared the tokens and matched none of the
  component rules, which are all written under `.vzf`. The wrapper now carries
  `vzf` beside `vzf-theme`.
- What `<VizTheme>` wraps now inherits the theme's ink colour and type, as
  under any `.vzf`, and the theme's type scale reaches that text. Host content
  placed inside it takes them too. The wrapper still takes no box and paints
  no background, so a dark theme on a light page needs a surface that paints
  the theme's paper.

### UI: the time-travel rail is one keyboard stop

- Every bar on the rail was a tab stop. The rail is now one: Tab lands on the
  cursor's bar, Left/Right/Home/End move along the bars without travelling,
  and Enter or Space goes to the bar. Present mode's bookmark rail does the
  same.
- A bar's spoken name says where it stands: `step 3 of 40: #c2 select c2`,
  with `bookmarked` and `now` when they apply (it was `#c2 select c2`). The
  cursor's bar carries `aria-current="step"`. Code that finds a bar by its
  exact `aria-label` must change; `data-commit` is unchanged.
- While the keyboard is inside the rail the tab stop is the focused bar, so
  Tab leaves the rail in one press; outside it the stop is the cursor's again.
  Arrow keys with Alt, Ctrl or Meta are left to the browser.
- Present mode: when the cursor stands on no bookmark and has none behind it,
  no bookmark is marked as the current step (the first one was).
- `timeTravelModel`: `explore.stop`, `RailBar.position` and `.of`,
  `PresentStop.position` and `.of`. New exports: `railKeyTarget`, `railTabStop`.

### Security: the web source stops reading at its size limit

- `httpSource` read a whole body into memory and compared its size with
  `maxBytes` afterwards, for a table and for a resource read without a progress
  observer. A server that declared no length (or a false one, under a fetch
  that does not hold a body to its declared length) could fill the host's
  memory before the read was refused. The body is now read through its
  stream and cut off, with the transfer aborted, at the chunk that crosses the
  cap. What can be held is the cap plus one chunk.
- The `too-large` sentence for such a read now says "arrived and the read was
  stopped there", and the count is what had arrived, not the body's full size.
- A caller's abort signal is honoured between chunks on every read.
- A body chunk that is a raw buffer or another byte view is read as the bytes
  it is; a chunk that is not bytes is refused `malformed`. After a refusal the
  stream itself is cancelled.
- Not covered: a host `fetch` whose response has no WHATWG stream (`body` is
  `null`, or a stream of another kind) is still read whole, and the cap is
  checked afterwards.

### Charts: an axis a chart sizes itself follows the data (changes how charts look)

- A scatter padded its own x axis by 5 data units and its y by 0.5, and a line
  its value axis by 0.5. Data near zero was drawn as a thin blob in the middle
  of the plot. The room is now 5% of the data's span at each end.
- Ticks on those axes stand at round values (multiples of 1, 2 or 5 times a
  power of ten) instead of even cuts of the span, and each label is written
  to the step's precision. A −0.5…0.5 axis reads −0.4, −0.2, 0, 0.2, 0.4; it
  read "0 0 0 0 1" on x and "0 0 0 0 0" on y. Large values are written against one unit:
  −3.710M … −3.704M.
- Every scatter and line with no declared `domain` changes: data in the
  hundreds gets slightly more room than before, tick positions and their
  number change, and a line's labels are no longer rounded to one decimal.
  A declared `domain` keeps its span and is ticked by the new rule.
- A drag across a scatter records its two ends rounded to what the axis can
  show: a hundredth for an axis of ten or more (as before, except a value
  exactly on a half, which now rounds by its true value), finer for a smaller
  one. A drag across an axis from 0 to 0.001 would have recorded [0, 0].
- A zero guide that cannot be drawn names its axis to four significant digits.
  It rounded to a hundredth, which wrote an axis from 0.001 to 0.002 as
  "[0, 0]".
- New exports: `roomyExtent`, `roundTicks`, `roundStep`, `stepDecimals`,
  `roundToAxis`,
  `EXTENT_ROOM`, type `RoundTick`.
- Not in this change: a left margin that grows with the longest label, and
  thinning ticks whose labels would touch (see the entry above).

### Security: a selection value is never written into the recorded SQL unquoted (behaviour change)

- A point select accepted any value. An array was written into the commit's
  `predicateSQL` as its elements joined by commas with no quoting, so
  `value: ["1) OR (1=1"]` recorded `("category" IN (1) OR (1=1))`; through the
  Mosaic adapter the same text reached the clause the engine filters with. The
  same held for a RegExp, a function and an object with its own `toString`,
  and for those values inside a match list, a cell side, a range bound or a
  walked id list.
- `mosaicDescriptorSQL` now refuses every such value (`TypeError`; a selection
  port answers `unsupported-shape`). A plain record is still rendered as the
  constant `[object Object]`, as the system's own commits always were.
- `session.dispatch` refuses a select or filter whose value is not one plain
  value (string, number, boolean, `null`, a real date) with `guard-failed`, and
  says what to send instead. That covers every form: a point, a list of
  values, a cell, a range, and a walk (the node it starts from, the node a
  path runs to, and every id it reaches).
- A date is rendered only when it is a real `Date` with nothing of its own on
  it, read through the language's own methods. An object placed over
  `Date.prototype` could answer for a date's parts with text of its own, and
  that text reached SQL a database ran.
- A point select with an array value used to land. It is refused: send several
  values as `values`, and a range with the `filter` verb.
- New in `vizfootprint/data`: `isPlainValue`, `isPlainDate`, `notOnePlainValue`.

### Security: the DuckDB worker address is written into its script as data

- The browser arm started DuckDB's worker from a one-line script with the
  worker address pasted between quote marks. An address holding a quote mark
  ended the string, and the rest ran as script in the worker. The address is
  now parsed as an absolute URL and written as one string literal.
- A `bundles.*.mainWorker` that is not an absolute URL is refused with a
  sentence. A relative one never worked: the worker starts from a `blob:` URL,
  which is no base.

### A test records the row it got, and a replay checks it

- A test's commit now carries `ledgerRow` beside its p-value: the position,
  threshold, verdict and budget it got in the error budget where it was made.
  The stored value of every new test commit is larger by that row; logs written
  before this still replay.
- `ReplayResult.tests` gains `rejudged` and `unchecked`. `rejudged` lists each
  test whose row, computed by the replaying session, is not the row the test
  recorded, with both rows and what differs. `unchecked` lists the readable
  tests that carry no readable row. A log replayed into a dashboard with
  another procedure or other settings used to be judged again with nothing to
  show for it; it is still judged by the replaying dashboard, and now says so
  test by test.
- A carried row is named by its recorded row, so a replay no longer needs the
  analysis declared to give the row its original name.
- New types on `vizfootprint/session`: `ReplayedTests`, `RejudgedTest`,
  `LedgerRowDifference`.
- `compare()` and the fold's diff read a test by its act and p-value. The
  ledger row beside it is not state: the same test with the same result on two
  paths is not a change.
- The check compares rows. It is not a signature: a log whose p-value and row
  were both rewritten consistently passes it.

### Correction: a replayed session carries its error budget (behaviour change)

- `session.replay(log)` used to start the replayed session with the full error
  budget although the log held tests. The next test was then judged as the
  first, at the loosest threshold: saving and replaying handed out a fresh
  budget. The recorded p-values are now fed through the budget in arrival
  order, every branch counted, without running any test again.
- Replayed into the dashboard that made the log, the session stands where the
  original stood. The rows are computed by the replaying session: the log does
  not record the procedure, its settings or the original verdicts, so a
  dashboard configured differently gives its own verdicts for the same p-values.
- `ReplayResult` gains `tests: { carried, unreadable }`. A test whose record
  cannot be read is entered at p = 1 and listed in `unreadable` with a reason.
  That is the cautious side under LORD++ and is not guaranteed to be under
  alpha-investing.
- `why({ kind: 'hypothesis' }).fdr` is now present on a replayed session for a
  test the replay re-performs (one that also wrote a column or a table).
- An analysis that is not declared as a test can no longer report a test
  result: `analyze` rejects. It used to spend a budget step with no test commit
  behind it, which no replay could account for.
- A consumer that relied on a replayed session having an empty ledger
  (`overview().fdr.tests === 0`) must stop: that was the fault.

### Correction: error budget is spent only for a test that lands

- An analysis module written by hand (not built by `defineAnalysis`) could
  report a p-value such as `NaN`. The session spent error budget on it and
  landed a test commit no reader can read. The session now refuses it, as
  `defineAnalysis` always has for its own modules. One rule, `isPValue`, is
  asked at every door.
- The budget used to be spent the moment a module reported its result, while
  the module was still running. A module that reported and then failed had
  spent a step with no commit behind it, and one that reported twice had spent
  two steps for one commit. The budget is now spent once, after the run has
  returned a result. A second reported result is refused.
- In each refused case `analyze` rejects, no budget is spent and nothing lands.

### Correction: a `why` answer carries what the record could not establish

- `why()`'s kernel tier gains `kernel.limits` (`KernelSliceLimits`): whether a
  budget cut the slice, how reads were known and counted, which commits took
  untracked input, which read a value from before the run, how many edges are
  not certain, and the record reader's own notes. The answer used to keep the
  commit ids and drop all of it, so a cut or partly-blind chain looked complete.
- `flags.kernelLimitsReported` is `true` when the reader reported any of those,
  including a run where no reads were recorded. `false` means none was
  reported; it is not a claim that the chain is complete.
- Reading an answer is unaffected. Code that BUILDS a `CrossTierSlice` or a
  `WhyFlags` by hand must add the two fields.
- The `viz.why` tool's description tells the agent to report a chain with
  limits as partial.

### Migration: the time-travel bar renders a model (breaking, `vizfootprint-ui`)

- `<TimeTravelBar>` takes one `model` prop in place of `commits`, `cursor`,
  `head`, `bookmarks`, `branches` and `pathName`. It derives nothing from the log.
- New: `timeTravelModel(input)` (data logic, no React), `useTimeTravel(view)`
  (a model and the view's five time actions, ready to spread onto the bar),
  `timeTravelOf(state)` and the types `TimeTravel`, `TimeTravelInput`,
  `TimeTravelModel`, `ExploreModel`, `PresentModel`, `PresentStop`, `RailBar`,
  `RailCoverage`. Each action of the door hands back what the session said
  (`DescribeOutcome`), so a custom bar can tell a reader a seek was refused.
- The demo-agent app now names the path beside the rail, as the gallery and
  the studio desk already did: the door always passes it.
- Correction: a cursor naming a commit that is not in the log used to draw an
  empty rail under "no commits yet". The rail now draws the head's lineage and
  its sentence says the cursor is not among the recorded steps. `RailScope`
  gains `cursorMissing`.
- Correction: "no commits yet" is said only of an empty log.

Migration:
1. With a session view: `const time = useTimeTravel(view)` then
   `<TimeTravelBar {...time} />`; drop the six removed props and the five
   action props you wired by hand.
2. With your own store: `model={timeTravelModel({ commits, cursor, head,
   bookmarks, pathCount: branches.length, pathName })}`.

### Migration: the UI theme is a typed token set (breaking, `vizfootprint-ui`)

- `vizfootprint-ui` has a theme layer: `ThemeTokens` names every design token,
  `slateLight` and `slateDark` are complete shipped themes, and `<VizTheme>`
  replaces the theme as a whole or overrides part of it for a subtree.
- **Removed, with no alias:** `resolveTheme`, `themeStyle`, `themeAttr`,
  `applyTheme`, `ThemeConfig` and `ColorInput`. They reached 27 of the 76
  `--vzf-*` properties the stylesheet names.
- `<VizCockpit theme>` now takes `ThemeTokens`; light or dark is the separate
  `mode` prop.
- Correction: design tokens are declared on the outermost `.vzf` / `.vzf-theme`
  element only. A nested component used to re-declare the defaults on itself,
  so a themed cockpit did not theme a sheet, note or editor placed inside it.
  A nested `data-theme` re-declares only the tokens that differ between light
  and dark.
- The theme rules have zero specificity, so a host rule naming `.vzf` now wins
  whatever the load order and whichever mode is in force.
- `--vzf-zero` and `--vzf-map-empty` have no default declaration. They are read
  with a fallback to `--vzf-ink-faint` and `--vzf-surface-2`. A host that read
  either property itself must add the same fallback; `EMPTY_FILL` is exported
  for the second.
- A theme that names an unknown token, or gives one a value that is not a single
  CSS value, is refused with a `TypeError` naming the token. An empty font
  string used to be skipped and is now refused.
- Behaviour that no longer happens by itself: a single `colors.brand` used to
  derive its deep shade, tint and ink, and `mode: 'dark'` used to mix tints
  toward the dark ground. `<VizCockpit theme={{ colors: { brand } }}>` still
  compiles and now changes the base only. Use `accentColors`.
- `accentColors` picks the ink by contrast. The old rule chose white over many
  mid-tone fills where the dark ink was far more readable. It accepts `#rgb`
  and `#rrggbb` only (4- and 8-digit hex is refused) and returns lower-case
  six-digit hex.

Migration:
1. `themeStyle({ colors: { brand: '#36f' } })` becomes
   `tokensToCSSVars({ colors: accentColors('brand', '#3366ff') })`, or wrap the
   subtree in `<VizTheme tokens={…}>`. With a dark ground pass `'dark'` as the
   third argument. The `{ base, deep, tint }` form becomes the four fields
   written out: `{ brand, brandDeep, brandTint, onBrand }`.
2. `mode: 'dark'` inside the config becomes `mode="dark"` on `<VizTheme>` or
   `<VizCockpit>`; `mode: 'auto'` is the absence of the prop.
3. `fonts` is `fontFamily`; `textScale: 1.2` is `typography: { scale: '1.2' }`.
4. `applyTheme(el, config)` becomes setting each entry of
   `tokensToCSSVars(tokens)` with `el.style.setProperty`, and setting the
   element's `data-theme` attribute yourself when you force a mode.

### Correction: an export refuses a row count it cannot trust

- A data door's `count` that is not a whole, non-negative number of rows refuses
  the export with `reason: 'count'`. It used to be read as 0, so the receipt
  said the view was empty and the file complete while the door had delivered
  rows. A fractional count used to be rounded down, dropping rows silently.
- A count smaller than the rows the door itself answered is refused the same way.
- A count that changes between pages refuses the export with `reason: 'moved'`,
  like a changed version or cursor.
- A page holding more rows than were asked for refuses the export with
  `reason: 'misaligned'`. It used to be cut to fit.
- `ExportWalkRefusal` gains `'count'`. A door that answers the window it was
  asked for, with a count that covers it, is unaffected.

### Correction: an export refuses a row option that is not a number

- `exportWindows` and `exportFromSession` refuse the whole export with
  `reason: 'option'` when `pageRows` or `rowCeiling` is given and is not a
  finite number. `rowCeiling: NaN` used to export an empty body under a receipt
  saying `truncated: false`, and an infinite ceiling was written to the receipt
  as `null`. Finite values are clamped exactly as before; an omitted option
  (`undefined` or `null`) is still the default. A value that coerced to a number
  before — a numeric string, a boxed number — is refused too. `ExportWalkRefusal` gains `'option'`.

### Migration: required routing port (major)

- Routing now requires a consumer-owned scorer, declared policy and decision;
  remove the optional AgentFootprint peer and every runtime import from it.
  The host remains development-only for integration tests and the example app.
- Capture node/policy/scorer facts before callbacks and validate/project foreign
  scores and verdict evidence. Unknown, omitted or duplicate IDs and non-number
  scores produce the existing empty unmatched fallback. Non-number refusal is
  an intentional correction: the previous validator admitted those values.
  Preserve raw NaN/infinity numeric evidence for the supplied decision rule.
- Capture synchronous decisions immediately and asynchronous decisions at their
  first delivery; contain rejecting callbacks without an unhandled rejection.
- Capture asynchronous scores at actual observer delivery too, including Promise
  subtypes that retain and change their payload after the observer returns.
  Native resolution before observer delivery is not a snapshot guarantee.
- The actual packed files now enforce the host-free source/build boundary, and
  a chart-only consumer installs/bundles without that host. Existing route and
  real mock-Agent attribution tests remain; the host-backed tests live outside
  library source and keep their own no-emit type check.

Migration:
1. Create a port with your scorer, complete policy and decision function.
2. Pass it as `routeIntent(phrase, nodes, port, options)`; move old options fourth.
3. Keep any host adapter in application/test code, or remove that package for charts only.

- The preceding compatibility patch accepted AgentFootprint 16 alongside 15;
  the routing-port major above replaces that optional peer with consumer input.
- Correct spacing in the migration documentation and restore literal punctuation
  in the package description.

## 1.0.0 — 2026-11-19

### Migration: next major — stable engine 14 and Foottrace 2.1

This is a breaking host/dependency contract. Viz moves from 0.1.0 to its next major,
1.0.0; all four workspace privacy flags stay unchanged.

- Require the host's `footprintjs ^14.0.0` as a peer and use engine 14.0.0 in development.
  `AnalysisDef.build()` returns the host's chart and Viz executes it, so both must
  resolve one engine. Older engines and the RC-only range are no longer accepted.
  Keep runtime `foottrace ^2.1.0` and the existing one-physical-reader checks.
  The genuine hosted lock selects published Foottrace 2.2.0 within that range.
- Develop and test against published AgentFootprint 15 and the compatible published
  Storydeck 0.14.1 Studio alias. Regenerate the real lock with npm; do not relabel old
  lock entries or substitute source-candidate archives. Preserve main's locked
  development toolchain while updating these packages and their required inputs.
- Replace the stored ContextFootprint 0.1.0 development archive with published 0.1.1.
  Its assertion/comparison API matches the existing tests. The packed comparison
  example copies the actual locked install offline; every comparison, attribution,
  bundle-boundary and cleanup assertion remains in force.
- Required CI checks the commit's locked source graph and keeps all original build,
  type, browser/profile and both four-column 100% coverage gates. It no longer fetches
  sibling producer runs. External compatibility observations cannot block a merge.
  The RC-only per-command byte/compiler snapshots retire; normal lock integrity,
  physical identity, actual compiler tests and source-to-packed-manifest equality
  remain. This is not a claim that normal checks reproduce the retired snapshots.
- Keep only the normal installed-identity import closure and its behavior tests.
  The candidate-only RC route and its fault fixtures never existed on main;
  preserve their unchanged source on `archive/rc-native-input` at
  `75d7e9828b156a6aab4aa2e0e3fec5c607526ba8` rather than adding inactive code.
- Pin the Node 22/24 source and real-browser jobs to supported Ubuntu 24.04.
  The moving `ubuntu-latest` alias selected Ubuntu 26.04, where the locked browser
  install's requested apt fonts were unavailable. The browser tests, 20-minute
  job limits and existing coverage thresholds remain unchanged.
- Retain the actual reviewed-head Viz pack, SHA256 and source/run provenance from
  hosted CI for app snapshot consumption. A successful package build does not prove
  an app uses it.
- Keep main's development tools: Playwright 1.61.1 and Vitest/coverage 4.1.10,
  together with their locked inputs. A whole-lock refresh is a separate tool
  upgrade, not part of this migration. The capped-Sheet test uses the platform's
  one CSS-pixel bottom check and directly asserts that the last row is rendered
  inside the viewport; its canvas, last-row identity and other assertions remain.

### Corrections to the previous migration notes

- The RC notes omitted the host-chart engine ownership contract, assumed source
  producer availability could gate required CI, and retained a sibling comparator
  archive. Those were defects in the notes; the peer and normal-install rules above
  now state the intended boundaries. Historical native fixtures/proofs are retained.
- The earlier notes offered no durable hosted packed snapshot and no changelog.
  The reviewed-head artifact and this migration record supply those missing pieces.
