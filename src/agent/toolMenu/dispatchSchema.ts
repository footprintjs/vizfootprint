import { DISPATCH_VERBS } from '../../def/index.js';
import { OPTIONAL_INTENT } from './schemas.js';

const WALK_START =
  'NEIGHBOURHOOD select only, and OPTIONAL — WHICH walk to run from the seed. Omit it for the ' +
  'default, one hop of "ego". ';
const EGO_AND_PATH =
  'derivation: "ego" (the seed and everything within hops of it), "path" (the nodes IN ORDER from the seed to to — a ' +
  'shortest path) ';
const WALK_HOPS = 'hops: 1 or 2, and only with "ego" — past two hops an ego set is most of any real graph (a policy), ';
const WALK_END =
  'to: the node a "path" runs to ' +
  '— required there, refused elsewhere; to equal to the seed is the trivial path, and a to nothing ' +
  'joins to the seed records hops: null with just those two nodes (the honest "no path"). A walk ' +
  'whose answer would hold more nodes than a commit records is refused with the count and a remedy.';

const UNDIRECTED_WALKS =
  WALK_START + 'Every walk is UNDIRECTED (either end joins). ' + EGO_AND_PATH +
  'or "component" (everything the seed can reach, however far). ' + WALK_HOPS +
  'and a path and a component ANSWER their own distance rather than being told one. ' + WALK_END;

/** The same words, and the two walks that follow the edges: which way each goes, what it needs, and that one step needs no walk. */
const WITH_DIRECTED_WALKS =
  WALK_START + '"ego", "path" and "component" are UNDIRECTED (either end joins). ' + EGO_AND_PATH +
  'or "component" (everything joined to the seed, however far, whichever way the edges point). Two walks follow the edges ' +
  'from source to target: "upstream" (everything that leads to the seed, however far) and "downstream" (everything the seed ' +
  'leads to, however far). They run only on edges whose two entries in whats_here.relations carry end: "source" and ' +
  'end: "target", which also say which column is which. For ONE step along the edges use no walk: a point select of the node on the ' +
  'target column keeps the edges that lead straight to it, and on the source column the edges that leave it. ' + WALK_HOPS +
  'and every other walk ANSWERS its own distance rather than being told one. ' + WALK_END;

const walkDescription = (directedWalks: boolean): string => (directedWalks ? WITH_DIRECTED_WALKS : UNDIRECTED_WALKS);

/** The input schema of `dispatch`. `directedWalks` moves the words of `walk` and nothing else. */
export const dispatchSchema = (directedWalks: boolean) => ({
  type: 'object',
  properties: {
    verb: { type: 'string', enum: [...DISPATCH_VERBS], description: 'The semantic verb.' },
    viewId: {
      type: 'string',
      description:
        'The view identity a select/filter/navigate/reencode targets. For navigate, also accepts the ' +
        '"layout:<scope>" identity (e.g. "layout:dashboard") to rearrange the cockpit layout. For describe, also accepts ' +
        '"dashboard" — the cockpit itself: its caption is the summary of what the whole dashboard shows now (basis: filters/columns/analysisId, never encodings) — and "note:<id>" — a note on the dashboard (the Text tool): a fresh id-shaped id (letters, digits, _ . -) creates it, it carries a title and a caption only, the caption is the body, and refs link its words by ID, never by name: a ref carries exactly one of "commit" (a commit id), "bookmark" (the id of a BOOKMARK, like b1 — whats_here.bookmarks lists the bookmarks with their ids) or "saved" (the id of a SAVED SELECTION, like p1 — whats_here.saved lists the pictures with their ids).',
    },
    field: {
      type: 'string',
      description:
        'The data-space column a select/filter acts on, the target field a reencode rebinds a channel ' +
        'to, or — for a navigate on "layout:<scope>" — the arrangement prop being set (preset|order|focus).',
    },
    value: {
      description:
        'The selected DATA-space point value (select) — or null to CLEAR that view\'s point selection, ' +
        'the same way values: null clears a match and range: null clears a filter. Never omit it on a ' +
        'select: a point either names the value it selects or says null. For a navigate on ' +
        '"layout:<scope>" it is the plain-string new value of the arrangement prop named by field.',
    },
    seed: {
      description:
        'NEIGHBOURHOOD select only: the DATA-space node value the walk starts from (e.g. a disease name), ' +
        'or null to clear it. Use with field, which must name one ENDPOINT column of the acting view\'s ' +
        'table — a column a declared relation points at another table\'s key with; the other end is read ' +
        'off the relations, never guessed. The act keeps every row whose BOTH ends are in the walked set, ' +
        'and the commit records the question (seed, derivation, hops, and to for a path) with its answer (the ids).',
    },
    walk: {
      type: 'object',
      description: walkDescription(directedWalks),
    },
    values: {
      type: ['array', 'null'],
      description:
        'Two forms, never both. (1) select WITH field: MANY data-space values on that field — a multi-select ' +
        '(strings, numbers, booleans; null in the list means "is empty"), or null to clear the match. ' +
        '(2) select WITH fields — a CELL: the two sides matching fields, each a plain value (equality; null ' +
        'means "is empty") or a [lo, hi] interval (bucket bounds; either bound may be null for ' +
        'open-ended, and a bound written {"exclusive": v} leaves v itself out, as a heatmap bucket below the last ' +
        'leaves out its top edge), e.g. [[100, {"exclusive": 150}], "Formal"]; values: null clears the cell. A cell lands ONE commit whose ' +
        'predicate is the AND of both sides.',
    },
    exclude: {
      type: 'boolean',
      description: 'For a multi-value select only: true keeps everything BUT the listed values (NOT IN). Default false.',
    },
    range: {
      type: ['array', 'null'],
      description:
        'The DATA-space interval for filter, or null to clear. [lo, hi] with both numbers (e.g. price), ' +
        'or both ISO-8601 date strings "YYYY-MM-DD" (e.g. a date column) — the two never mix. Either bound ' +
        'may be null for an OPEN-ENDED range: [150, null] means "150 or more", [null, "2026-05-31"] means ' +
        '"up to that date" — never invent a made-up ceiling/floor number when the user names only one side. ' +
        'Both bounds cannot be null (use range: null on the whole call to clear instead). A bound written ' +
        '{"exclusive": v} leaves v itself out — more than 150: [{"exclusive": 150}, null].',
    },
    window: {
      type: 'object',
      properties: { x: { type: ['array', 'null'] }, y: { type: ['array', 'null'] } },
      additionalProperties: false,
      description:
        'navigate on a declared view only: the range of x and/or y the view is ASKED to show — [lo, hi] low end first (numbers on a ' +
        'number column, ISO-8601 date strings on a date column), or null to ask for that channel\'s whole range again; a channel ' +
        'left out keeps its window. A view that cannot draw a channel\'s range says so; it filters nothing. whats_here.views[].window is the window a view was asked to show.',
    },
    sort: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          field: { type: 'string' },
          dir: { type: 'string', enum: ['asc', 'desc'] },
          absent: { type: 'string', enum: ['first', 'last'] },
        },
        required: ['field', 'dir'],
      },
      description:
        'navigate on a declared view only: the order the view is ASKED to show its rows in, first key first — each { field: a column of the ' +
        'view\'s table, dir: "asc" (lowest first) or "desc" (highest first), absent: where missing values go, "first" or "last" (default "last") }; ' +
        'the whole order replaces the one before, and [] shows the rows in the table\'s own order again. It filters nothing, and a table shows it. ' +
        'whats_here.views[].sort is the order a view was asked to show its rows in. Send a window and a sort as two acts.',
    },
    target: { type: 'string', description: 'The annotation target (annotate) — or, for link, the target view id.' },
    source: { type: 'string', description: 'link only: the source view id whose emission the edge carries.' },
    kind: {
      type: 'string',
      enum: ['point', 'interval', 'cell', 'match', 'encoding'],
      description: 'link only: what the edge carries — an emission kind (a selection), or "encoding" (the source view\'s channel BINDING, so the target follows a rebind; a view has that voice when it declares an encoding surface — see whats_here.links.views).',
    },
    channels: {
      type: 'array',
      items: { type: 'object', properties: { from: { type: 'string' }, to: { type: 'string' } }, required: ['from', 'to'] },
      description: 'link + kind "encoding" only: which channels follow, source channel → target channel. Omit for every channel both views share, by name (written out on the edge).',
    },
    response: {
      type: ['string', 'null'],
      enum: ['filter', 'highlight', 'navigate', 'mirror', 'none', null],
      description: 'link only: what the target does with it — filter drops rows, highlight dims them, navigate moves the viewport, mirror outlines the value, none turns the link off; null un-declares the edit (back to the def\'s rule).',
    },
    mapping: { type: 'array', description: 'link only, optional: [{ from, to }] field renames when the source field is not the target\'s column.' },
    asOf: { type: 'string', description: 'select/filter, optional: whats_here.asOf, copied verbatim — the position the answer you are acting on was made at (whats_here.offers lists the view + kind you may act on, and they are all good AS OF that one position). Stale (the position moved since) is refused, naming the current one; a session may require it.' },
    onClear: { type: 'string', enum: ['leave', 'showAll', 'excludeAll'], description: 'link only, optional: what the target does when the source CLEARS — showAll drops the clause (default), leave keeps the last emission in force, excludeAll keeps nothing.' },
    fold: { type: 'string', description: 'link only: how the emission folds down to the target\'s rows, in words — required when the edge crosses grains (the source emits over an aggregate the target does not show); whats_here.links.views[].grain says each view\'s.' },
    note: { type: 'string', description: 'The inert annotation text (annotate).' },
    analysisId: { type: 'string', description: 'A declared analysis id (analyze).' },
    fromCommitId: { type: 'string', description: 'The commit id to branch off (fork).' },
    label: { type: 'string', description: 'The name for the bookmark (bookmark).' },
    channel: { type: 'string', description: 'The visual channel to rebind, e.g. "x" | "y" | "color" (reencode) — must be valid for the view.' },
    slot: { type: 'string', enum: ['title', 'caption', 'altShort', 'altLong', 'howToRead'], description: 'describe only: which of the view\'s words to set.' },
    record: {
      type: 'object',
      description:
        'describe only: the words as a RECORD — { text, author: { kind: "agent", model? }, levels?: ["construction"|"statistic"|"trend"], basis?: { encodings?, filters?, columns?, analysisId? } }. ' +
        'An agent MUST state a basis (what the words were written against) and may never claim a cause. basis.filters is an OBJECT keyed by view — copy whats_here.filters verbatim ({} when nothing is selected; an empty clause for a view means no selection there; a list is refused); basis.encodings copies whats_here.effectiveEncodings[viewId] (never for "dashboard"). A ref on a commit may carry claim: { measure: "rows", value, table? } — the number its words state: the rows selected at that commit with every filter then in force, of the named table (required when there is more than one) or of the only table, as the whole dashboard counts them (a filter on a column the table lacks is dropped; while a filter reaches it across a relation, the check is not-checked with reason relation-filter); never on a bookmark (refused: cite the commit it marks, which the refusal names); value is a whole number, and when the ref\'s span holds digits one run of them must be value. Every read then serves refs[].check on that record, never stored. Omit `record` (or pass null) to go back to the def\'s own words.',
    },
    proposal: { type: 'boolean', description: 'describe only: PROPOSE the record for a person to accept instead of stating it (lands in the slot\'s proposal lane, never as the live words). A trend you perceive must be proposed; a statistic may be stated with a basis.' },
    bindings: {
      type: 'object',
      additionalProperties: { type: 'string' },
      description: 'reencode only: several channels in ONE act, channel -> column name (a swap is {x: <the field now on y>, y: <the field now on x>}). Judged as a whole, landed as one commit. Use instead of channel+field.',
    },
    fields: {
      type: 'array',
      description:
        'CELL-select only: the TWO fields selected in one gesture, x side then y side, e.g. ' +
        '["price", "category"]. Use together with values (and omit field/value/range). The view must ' +
        'declare the cell emission kind (a heatmap does; classic charts do not).',
    },
    ...OPTIONAL_INTENT,
  },
  required: ['verb'],
  additionalProperties: false,
} as const);

/** The schema over a dashboard that declares no direction. */
export const DISPATCH_SCHEMA = dispatchSchema(false);
