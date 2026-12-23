// ── authored-constant descriptions (never interpolate runtime data — Q8) ───────

export const WHATS_HERE_DESCRIPTION =
  'Describe the current analytical position: the declared views and their current channel->field visual ' +
  'encodings (a view\'s `chartKind`: the kind the definition declares, absent when it declares none; its `window`: the range of x / y the view was asked to show (a chart that cannot draw it says so on screen), absent when it shows the whole range, filtering nothing; its `windowNote`: why a recorded window is not applied; its `sort`: the order the view was asked to show its rows in, first key first, absent when the rows are in the table\'s own order; its `sortNote`: why a recorded sort is not applied; its `rowCount`: rows this chart keeps under the filters that reach it; absent when no filter ' +
  'reaches it or it could not be read; at a past position where a table a count reads — its own, or one a filter ' +
  'travelled a relation from — was replaced since, or is one the record names no version for, that count is not judged: its ' +
  '`rowCount` is absent (over the default table `analyses[].selectedRows` is absent too and `selectedRowCount` is null), and ' +
  '`time.notJudged` lists each such table and why), ' +
  'the columns you may name (`columns`, keyed by table — a plain view reads ' +
  '`columns[defaultTable]`, so that is the list a select, a filter or a rebind must come from; ' +
  'a LAYER reads its own table, `views[].layers[].table`, and its `accepts` names the columns that fit ITS channels), ' +
  'the active selections in DATA space (each says `keeps`: the rows it keeps on its own, of its table\'s rows — absent with `keepsNotJudged` saying why when that count could not be read; each lists `reaches`: the charts its links reach and the response each is sent — ' +
  'sent by the link; whether a chart draws it is not recorded; one hop: a chart never passes a response on; a cleared ' +
  'selection lists `released`: the charts a link in force now connects to it whose `onClear: showAll` shows all their rows again), the ' +
  'declared analyses with their readiness, the online-FDR ledger, the count of unmet requests ' +
  '(gaps), the encoding plane (per view, `accepts`: the column names that FIT each channel right now — an empty list on a ' +
  'channel the view FOLLOWS through an encoding edge (see `effective.followed`: change the edge, not the channel); ' +
  '`rules`: the house laws as sentences; `encodingPolicy`: whether a misfit is refused or coerced), ' +
  'and the NAMED PATHS of the history (which path you are on, every path with its tip, and ' +
  'how many paths are ARCHIVED — hidden from the list but never erased; the paths tool lists them). ' +
  'Call this first, then act with dispatch. ' +
  'You may ask for LESS: `of` serves only the parts you name, `since` (an `asOf` you already hold) serves only ' +
  'the parts that moved since then. Nothing is ever dropped silently — every part left out is listed on ' +
  '`omitted` with its reason, and asking again without them gets it back. `basis` always rides (the position, ' +
  'the definition\'s revision, each source\'s data version, the session) and `parts` says which parts you may ' +
  'keep and for how long. With no arguments the answer is the whole thing, exactly as before.';

/** What `dispatch` does. `directedWalks` names the two walks that follow the edges, for a dashboard that declares their direction. */
export const dispatchDescription = (directedWalks: boolean): string =>
  'Perform ONE semantic interaction. verb is one of: select (a point value on a field, or value: null to ' +
  'clear that view\'s selection — OR MANY values: pass ' +
  'field + values (an array) to keep exactly those, add exclude: true to keep everything BUT them; ' +
  'values: null clears — OR a CELL: ' +
  'pass fields + values instead of field/value to select on TWO fields with one gesture, e.g. a ' +
  'heatmap cell "price 100-150 AND category Formal"; the two constraints land as ONE commit whose ' +
  'predicate is the AND of both sides, and values: null clears the cell — OR a NEIGHBOURHOOD: pass ' +
  'field + seed to walk out from a node, e.g. field "source" and seed "Salmonellosis" on the edges ' +
  'view keeps every edge BETWEEN that disease and its neighbours (the ties inside the walked set; a ' +
  'neighbour\'s tie to a node outside it is one hop further out); the ' +
  'walk runs once, over the rows as they are now, and the commit records the ids it found; ' +
  `add walk to say WHICH walk — two hops, a path to another node, a whole component${directedWalks ? ', everything upstream or everything downstream' : ''}; ` +
  'seed: null clears), filter (an ' +
  'interval [lo, hi] on a field, or null to clear — see the range parameter for the full shape, ' +
  'including open-ended, left-out ("more than 150") and date ranges), annotate (an inert note), navigate (move view state — a ' +
  'declared viewId focuses/pans it, field and value are ignored; with window {x?, y?: [lo, hi] or null} it sets the range ' +
  'the view is asked to show — a view that cannot draw a channel\'s range says so — and filters nothing; with sort [{field, dir, absent?}] it sets ' +
  'the order the view is asked to show its rows in (first key first; [] for the table\'s own order), filtering nothing; OR the "layout:<scope>" identity, ' +
  'e.g. "layout:dashboard", rearranges the cockpit — field names the arrangement prop (preset|order|' +
  'focus) and value is its new plain-string value, and this lands a real commit), ' +
  'analyze (run a declared analysis over the current selection), fork (travel the cursor back to a ' +
  'prior commit so your NEXT act branches off it — a sibling, no history rewritten), bookmark (give the ' +
  'current position a name to come back to — kept beside the log: no commit, no branch, no state saved), reencode (rebind a view\'s visual channel, e.g. x, to a ' +
  'different data field — must be a channel valid for that view and a column that FITS it: read ' +
  'whats_here.views[].accepts first; a misfit is refused with the sentence that says why; pass ' +
  '`bindings` to rebind several channels in ONE act — a swap of the axes is one commit, never two), describe (the prose plane: ' +
  'set one of a view\'s words — title, caption, altShort, altLong, howToRead — as a record with you as author and a basis, or ' +
  'PROPOSE it with proposal: true for a person to accept; read views[].prose for every slot and its staleness (in a record whose refs carry ' +
  'a claim, every ref carries check: holds or differs as read from the record at the cited position, cites, not-held, off-branch, ' +
  'or not-checked with its reason), views[].proposals ' +
  'for what is on the table — and dashboard.prose / dashboard.proposals for the cockpit\'s own words, set with viewId "dashboard"). This is ' +
  'link (layer 4: edit ONE edge of the link graph — what target does with source\'s kind emission: response ' +
  'filter | highlight | navigate | mirror | none, or null to fall back to the def\'s rule; with kind "encoding" the target ' +
  'FOLLOWS the source\'s channel bindings (response follow | none) — read views[].effective to see what a view shows and which edge it follows; read the graph in ' +
  'whats_here.links first). This is the ONLY way to change state — there is no raw-event path. ' +
  'A refusal for a view or a column that does not exist lists the closest real names on `gap.nearest` (at most 5, closest first).';

/** Appended to `dispatch` where a table declares `levels`: how to open a box, and how to go up. */
export const DISPATCH_LEVELS_SENTENCE =
  ' A table that lists `levels` in whats_here.tables holds boxes inside boxes, outermost column first: to open a box, select its ' +
  'value on its level column in the view or layer that reads the table; to go up, select the value of the box around it on the ' +
  'column before, or value: null to come out of the outermost box.';

export const DECLARE_ANALYSIS_DESCRIPTION =
  'Run a DECLARED analysis by id over the current selection (a columns analysis runs over the full ' +
  'table so its output can materialize). A kind:test analysis lands one row in the online-FDR ledger; ' +
  'a degenerate fit returns an honest flag and spends no wealth. Call whats_here for analysis ids and ' +
  'their readiness. Pass def to declare the analysis as data first (a builtin record): it lands with your call identity ' +
  'like any other act, and a keyedColumn answers how your values met the rows (analysis.result.output.join). Your def takes only names ' +
  'nobody else holds or reads like: an id, a column or a table that an analysis declared by the dashboard, the host or a person ' +
  'holds or will write is refused (gap guard-failed) — choose a new name; a name an agent\'s analysis holds you may take. Names are 1–128 characters ' +
  'that a reader can see, with single spaces only between words; a def carries no id but its analysisId, and is at most ' +
  '65,536 bytes as JSON. An analysis no agent declared runs as declared, or not at all: name no table, the default table ' +
  'or the table its record fixes; any other table, or rows you hand it, is refused.';

export const WHY_DESCRIPTION =
  'Ask why something is what it is: returns the MINIMAL cross-tier dependency set (declaring commit, ' +
  'input-selection commits, kernel stages) as machine-shaped {tier,id,kind} records — never prose. ' +
  'target is a materialized column name (string) or { analysisId } for a scalar/test result; ' +
  '{ kind: "selection", viewId } asks why a view HOLDS what it holds (the commit that landed it, the ' +
  'other views\' clauses live under it, and the undo / saved-picture clear / batch siblings that put ' +
  'it there — a cleared view answers nothing-live); { kind: "chart", viewId } asks why a view SHOWS ' +
  'what it shows (the last commit that shaped it, plus every reaching clause with its response, ' +
  'binding, arrangement, link edit and the act that computed each derived column it draws — an ' +
  'untouched chart answers declared-in-def; a viewId no view answers to is a no-such-target miss whose `nearest` lists the closest real ones). Tiers that were not threaded come back as typed misses, ' +
  'never faked. When a kernel chain is returned, kernel.limits says where its proof stops (cut by a ' +
  'budget, reads not recorded, untracked input, a value from before the run, a read that found nothing, uncertain edges, ' +
  'reported outside inputs or calls, or unavailable outside-input evidence) and ' +
  'flags.kernelLimitsReported is true when any applies: report such a chain as partial, never as complete. ' +
  'A reported started call counts even with no named targets. ' +
  'false is NOT proof the chain is complete (undeclared closures, constants or outside work may leave no recorded mark), and it is ' +
  'also false when no kernel chain was returned (see misses).';

export const FORK_DESCRIPTION =
  'Travel back: move the read-only cursor to a prior commit id and rebuild the visible selection there. ' +
  'The active branch head is left intact, so the old lineage stays a live branch; your NEXT dispatch or ' +
  'declare_analysis lands as a SIBLING off the fork point (append-only — no history is rewritten, and ' +
  'alpha spent on the branch you left is never refunded). The sibling starts a NAMED path, auto-named ' +
  'from its cause — see the paths tool to list, switch, or rename.';

export const BOOKMARK_DESCRIPTION =
  'Name the current cursor position so you can come back to it: a bookmark, kept beside the log — no commit lands, no branch starts, no state is saved. ' +
  'The name is stored as inert data; never parsed.';

export const PATHS_DESCRIPTION =
  'Work with the NAMED paths (branches) of the analysis history. action=list shows every path with its ' +
  'tip commit, step count, and which one is current (pass includeArchived: true to see the hidden ones ' +
  'too, each flagged archived); switch moves to a path by name (the cursor jumps ' +
  'to its tip and your next act extends it); rename gives a path a better name; new starts a named path ' +
  'at a prior commit (auto-named from that commit when name is omitted). ' +
  'To tidy up: archive hides a dead-end path, restore un-hides it, discard drops everything after a ' +
  'commit on your own path (the abandoned part is kept as an archived path you can restore), and adopt ' +
  'replays another path\'s steps onto where you stand, one ordinary commit each. NOTHING here deletes ' +
  'anything: hidden is not erased — every step stays in the log, and the statistics remember ' +
  '(archiving or discarding never refunds alpha, never lowers the test count, and never removes a ' +
  'ledger row). Every action is journaled — branch bookkeeping is auditable, and nothing rewrites history.';

export const COMPARE_DESCRIPTION =
  'Compare two positions of the analysis history — path names or commit ids. Returns the common ' +
  'ancestor, what CHANGED between the two sides (selections, visual encodings, analyses — the last ' +
  'state per key), what exists on only one side, and per-side row counts under each side\'s ' +
  'selections. Read-only: nothing moves.';

export const PROPOSE_CHART_DESCRIPTION =
  'Propose a NEW chart at runtime as a Vega-Lite spec (a single-view mark with an encoding). Give ' +
  'an id, the spec (VL JSON), and a rationale. RULES the host enforces: (1) the spec must NOT carry ' +
  'its own data transforms — no aggregate/bin/timeUnit/calculate/window and no top-level transform: ' +
  'the HOST owns all binning and aggregation, so encode raw fields only; (2) one single-view mark — ' +
  'no facet/repeat/layer/concat; (3) every field you encode must be a real column (call whats_here ' +
  'first to see them). Your chart is a HYPOTHESIS: it is registered in the online-FDR ledger before ' +
  'it renders (it costs a little multiplicity budget and is honestly marked UNTESTED — a chart is ' +
  'never counted as a discovery on its own). If any rule fails, you get back a TYPED gap with the ' +
  'reason and NOTHING renders — read the reason, fix the spec, and propose again.';
