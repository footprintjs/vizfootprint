import { DISPATCH_VERBS } from '../../def/index.js';
import { OPTIONAL_INTENT } from './schemas.js';

const WALK_KINDS =
  '"ego" (the seed and everything within hops of it), "path" (a shortest path from the seed to `to`, IN ORDER) or "component" (everything joined to the seed, however far)';
const WALK_ENDS =
  'hops: 1 or 2, "ego" only; every other walk ANSWERS its own distance. to: the node a "path" runs to, required there, refused elsewhere; the seed ' +
  'itself is the trivial path, and where nothing joins the two the commit records hops: null and just those two nodes (the honest "no path"). ' +
  'A walk that finds more nodes than a commit records is refused with the count and a remedy.';

/** Which way each of the two directed walks goes, what they need, and that one step needs no walk. */
const DIRECTED_WALKS =
  'Two walks follow the edges from source to target: "upstream" (everything that leads to the seed, however far) and "downstream" ' +
  '(everything the seed leads to, however far); they run only on edges whose two entries in whats_here.relations carry end: "source" and ' +
  'end: "target", which also say which column is which. For ONE step along the edges use no walk: a point select of the node on the ' +
  'target column keeps the edges that lead straight to it, and on the source column the edges that leave it. ';

const walkDescription = (directedWalks: boolean): string =>
  `NEIGHBOURHOOD select only: WHICH walk, { derivation, hops?, to? }; without it, one hop of "ego". derivation: ${WALK_KINDS}, all UNDIRECTED ` +
  `(either end joins). ${directedWalks ? DIRECTED_WALKS : ''}${WALK_ENDS}`;

/**
 * The input schema of `dispatch`. `directedWalks` moves the words of `walk` and nothing else. The rule of a parameter is said here and
 * nowhere else; `DISPATCH_DESCRIPTION` says which verb reads which parameter, and an assistant reads both together.
 */
export const dispatchSchema = (directedWalks: boolean) => ({
  type: 'object',
  properties: {
    verb: { type: 'string', enum: [...DISPATCH_VERBS] },
    viewId: {
      type: 'string',
      description:
        'The view the act is about. navigate also takes "layout:<scope>". describe also takes "dashboard" (its caption sums up what the whole ' +
        'dashboard shows now) and "note:<id>" (a note on the dashboard, the Text tool: a new id of letters, digits, _ . - creates it; it has a ' +
        'title and a caption only, and the caption is its body).',
    },
    field: {
      type: 'string',
      description: 'The column. reencode: the one to show on channel. navigate on "layout:<scope>": the arrangement prop (preset | order | focus).',
    },
    value: {
      description:
        'A point: the DATA-space value to keep, or null to CLEAR that view\'s selection; never leave it out. navigate on "layout:<scope>": the new ' +
        'value of the prop, a plain string.',
    },
    seed: {
      description:
        'NEIGHBOURHOOD select only: the node to walk from (a DATA-space value), or null to clear. field must name an ENDPOINT column of the view\'s ' +
        'table: one that a declared relation points at another table\'s key; the other end is read off the relations, never guessed. Keeps every row ' +
        'whose BOTH ends are in the walked set, so not the tie of a neighbour to a node outside it. The walk runs once, over the rows as they are ' +
        'now; the commit records the question and its answer (the ids).',
    },
    walk: {
      type: 'object',
      description: walkDescription(directedWalks),
    },
    values: {
      type: ['array', 'null'],
      description:
        'With field: MANY plain values of that column (null in the list means "is empty"). With fields, a CELL: the two sides matching fields, each a ' +
        'plain value (null means "is empty") or an interval as in range, e.g. [[100, {"exclusive": 150}], "Formal"] (a heatmap bucket leaves out its ' +
        'top edge, the last one does not); ONE commit, the AND of both sides. null clears either form.',
    },
    exclude: {
      type: 'boolean',
      description: 'With field and values: true keeps everything BUT them (NOT IN). Default false.',
    },
    range: {
      type: ['array', 'null'],
      description:
        'The interval [lo, hi], or null to clear. Two numbers, or two ISO-8601 dates "YYYY-MM-DD"; the two never mix. null at ONE end leaves it ' +
        'open: [150, null] is "150 or more", [null, "2026-05-31"] is "up to that date"; never make up a limit the user did not name. An end written ' +
        '{"exclusive": v} leaves v itself out: more than 150 is [{"exclusive": 150}, null].',
    },
    window: {
      type: 'object',
      properties: { x: { type: ['array', 'null'] }, y: { type: ['array', 'null'] } },
      additionalProperties: false,
      description:
        'On a declared view: the range of x and/or y the view is ASKED to show: [lo, hi], low end first (numbers, or ISO-8601 dates on a date ' +
        'column), or null for the whole range again; a channel left out keeps its window. It filters nothing, and a view that cannot draw it says ' +
        'so. Read it back at whats_here.views[].window.',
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
        'On a declared view: the order the view is ASKED to show its rows in, first key first: field (a column of its table), dir ("asc" is lowest ' +
        'first), absent (where missing values go, default "last"). It replaces the whole order before it; [] is the table\'s own order again. It ' +
        'filters nothing, and a table shows it. Read it back at whats_here.views[].sort. Send a window and a sort as two acts.',
    },
    target: { type: 'string', description: 'annotate: what the note is on. link: the view that answers.' },
    source: { type: 'string', description: 'The view whose emission the edge carries.' },
    kind: {
      type: 'string',
      enum: ['point', 'interval', 'cell', 'match', 'encoding'],
      description:
        'What the edge carries: a kind of selection, or "encoding": the source\'s channel BINDINGS, so that the target follows a rebind (only from a ' +
        'view that declares an encoding surface: whats_here.links.views).',
    },
    channels: {
      type: 'array',
      items: { type: 'object', properties: { from: { type: 'string' }, to: { type: 'string' } }, required: ['from', 'to'] },
      description: 'kind "encoding" only: which channels follow, source to target. Without it, every channel both views share by name (written out on the edge).',
    },
    response: {
      type: ['string', 'null'],
      enum: ['filter', 'highlight', 'navigate', 'mirror', 'follow', 'none', null],
      description:
        'filter drops the other rows, highlight dims them, navigate moves the viewport, mirror outlines the value, none turns the link off; follow ' +
        'takes over the binding: for kind "encoding" only, which takes no other but none. null takes the edit back (the def\'s rule again).',
    },
    mapping: { type: 'array', description: '[{ from, to }] field renames, when the source field is not the target\'s column.' },
    asOf: {
      type: 'string',
      description:
        'whats_here.asOf, copied verbatim: the position your answer was made at (whats_here.offers lists the views and kinds it is good for). Refused ' +
        'when the position has moved since, naming the current one. A session may require it.',
    },
    onClear: {
      type: 'string',
      enum: ['leave', 'showAll', 'excludeAll'],
      description: 'What target does when source CLEARS: showAll drops the clause (default), leave keeps the last one in force, excludeAll keeps nothing.',
    },
    fold: {
      type: 'string',
      description:
        'In words, how the emission folds down to the target\'s rows. Required when the edge crosses grains (the source emits over an aggregate the ' +
        'target does not show): whats_here.links.views[].grain.',
    },
    note: { type: 'string', description: 'The inert text.' },
    analysisId: { type: 'string', description: 'The id of a declared analysis.' },
    fromCommitId: { type: 'string', description: 'The commit id to branch off.' },
    label: { type: 'string', description: 'The name of the bookmark.' },
    channel: { type: 'string', description: 'The visual channel, e.g. "x" | "y" | "color".' },
    slot: { type: 'string', enum: ['title', 'caption', 'altShort', 'altLong', 'howToRead'] },
    record: {
      type: ['object', 'null'],
      description:
        '{ text, author: { kind: "agent", model? }, basis: { encodings?, filters?, columns?, analysisId? }, levels?: ["construction" | "statistic" | "trend"], ' +
        'refs? }; null or absent goes back to the def\'s own words. An agent signs as "agent", never as a person: it MUST give a basis (what the words ' +
        'were written against) and may never claim a cause. basis.filters: whats_here.filters copied verbatim, an OBJECT keyed by view ({} when nothing is ' +
        'selected; an empty clause means no selection there). basis.encodings: whats_here.effectiveEncodings[viewId]; never for "dashboard" or a note. ' +
        'refs link words by ID, never by name: { span: [start, end] (places in text, end not included), and exactly ONE of commit (a commit id), ' +
        'bookmark (like b1: whats_here.bookmarks) or saved (a saved selection, like p1: whats_here.saved) }. A ref on a commit may carry claim: { measure: ' +
        '"rows", value, table? }, the number its words state: the rows of table (required when there is more than one) selected at that commit under every ' +
        'filter then in force, as the whole dashboard counts them; a filter on a column the table lacks is dropped. value is a whole number, and one of the ' +
        'numbers in the span, if it has any. A bookmark takes no claim: cite its commit. When any ref carries a claim, every read serves refs[].check, never ' +
        'stored: holds or differs (as read from the record at that commit), cites, not-held, off-branch, or not-checked with its reason (relation-filter: ' +
        'a filter reaches the table across a relation).',
    },
    proposal: {
      type: 'boolean',
      description:
        'true PROPOSES the record: it waits for a person to accept, and is never the live words by itself. A trend you perceive must be proposed; a ' +
        'statistic may be stated with a basis.',
    },
    bindings: {
      type: 'object',
      additionalProperties: { type: 'string' },
      description:
        'Instead of channel and field: several channels in ONE act, channel -> column (a swap is {x: <the column now on y>, y: <the column now on x>}). ' +
        'Judged as a whole, landed as one commit.',
    },
    fields: {
      type: 'array',
      description:
        'A CELL: the TWO fields, x side then y side, e.g. ["price", "category"]. Only on a view that declares the cell kind (a heatmap does; classic ' +
        'charts do not).',
    },
    ...OPTIONAL_INTENT,
  },
  required: ['verb'],
  additionalProperties: false,
} as const);
