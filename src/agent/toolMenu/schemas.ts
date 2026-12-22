// ── static input schemas (Mode B: cannot enforce per-verb shape; fire-time validates) ──

export const OPTIONAL_INTENT = {
  intent: { type: 'string', description: 'An inert free-text note stored on the cause. Never parsed or executed.' },
} as const;

export const DECLARE_ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    analysisId: { type: 'string', description: 'A declared analysis id, or the id to declare def under.' },
    def: {
      type: 'object',
      description:
        'Optional: declare the analysis as data under analysisId, then run it — a builtin record { builtin, … } (for example ' +
        '{ builtin: "keyedColumn", name, values: [[key, value], …], receipt? } to land values you computed as a column joined on the ' +
        'table\'s declared key, { builtin: "derive", name, column, receipt? }, or { builtin: "rollup", table, from, by?, measures: [{ as, expr }] } ' +
        'to land on each row of table a count, sum … of the rows of from that a declared relation ties to it; by, the pointing column of from, when several do). Judged by the library\'s own validator; a malformed record lands nothing.',
    },
    table: { type: 'string', description: 'Optional: the table the analysis reads. Default: the session\'s default table.' },
    ...OPTIONAL_INTENT,
  },
  required: ['analysisId'],
  additionalProperties: false,
} as const;

export const WHY_SCHEMA = {
  type: 'object',
  properties: {
    target: {
      description:
        'A materialized column name (string), or { column } / { analysisId } for a scalar/test, ' +
        '{ viewId, slot } for a view\'s words, { kind: "selection", viewId } for what a view holds, ' +
        'or { kind: "chart", viewId } for what a view shows.',
    },
  },
  required: ['target'],
  additionalProperties: false,
} as const;

export const FORK_SCHEMA = {
  type: 'object',
  properties: { fromCommitId: { type: 'string', description: 'The commit id to branch off.' }, ...OPTIONAL_INTENT },
  required: ['fromCommitId'],
  additionalProperties: false,
} as const;

export const BOOKMARK_SCHEMA = {
  type: 'object',
  properties: { label: { type: 'string', description: 'The name for the bookmark.' }, ...OPTIONAL_INTENT },
  required: ['label'],
  additionalProperties: false,
} as const;

export const PATHS_SCHEMA = {
  type: 'object',
  properties: {
    action: {
      type: 'string',
      enum: ['list', 'switch', 'rename', 'new', 'archive', 'restore', 'discard', 'adopt'],
      description: 'What to do with the named paths.',
    },
    name: {
      type: 'string',
      description:
        'The path name: the switch target, the rename source, an optional custom name for new, or the ' +
        'path to archive / restore / adopt.',
    },
    newName: { type: 'string', description: 'The new name (rename only).' },
    commitId: {
      type: 'string',
      description:
        'The commit id: where a new path starts (new), or the point to keep when discarding — everything ' +
        'AFTER it on your path is hidden (discard; omit to use where the cursor is).',
    },
    includeArchived: {
      type: 'boolean',
      description: 'list only: also list the archived (hidden) paths, each flagged archived. Default false.',
    },
  },
  required: ['action'],
  additionalProperties: false,
} as const;

export const COMPARE_SCHEMA = {
  type: 'object',
  properties: {
    a: { type: 'string', description: 'One side: a path name or a commit id.' },
    b: { type: 'string', description: 'The other side: a path name or a commit id.' },
  },
  required: ['a', 'b'],
  additionalProperties: false,
} as const;

export const PROPOSE_CHART_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string', description: 'A stable id for the chart (its view lands under chart:<id>).' },
    spec: { type: 'object', description: 'The Vega-Lite spec as JSON — a single-view mark with an encoding, NO data transforms (the host owns aggregation), NO inline data (the host supplies rows).' },
    rationale: { type: 'string', description: 'The chart\'s claim, e.g. "price vs rating reveals a relationship" — inert data, ledgered with the chart.' },
  },
  required: ['id', 'spec'],
  additionalProperties: false,
} as const;

/**
 * `whats_here`'s two optional narrowings. Both are authored constants (Q8) and
 * both are LOSSLESS: what they leave out is named on `omitted`, and asking
 * again without them gets it back.
 */
export const WHATS_HERE_SCHEMA = {
  type: 'object',
  properties: {
    of: {
      type: 'array',
      items: { type: 'string' },
      description:
        'Optional: the top-level parts you want, e.g. ["views", "columns"] — read `parts` for every name. ' +
        'Everything else is left out and listed on `omitted` with reason "not-asked". A name that is not a ' +
        'part is refused in a sentence naming the ones that are. Omit for the whole answer.',
    },
    since: {
      type: 'string',
      description:
        'Optional: an `asOf` from an earlier whats_here — the answer then carries only the parts that MOVED ' +
        'since that position, and lists the rest on `omitted` with reason "unchanged-since". `views` and ' +
        'links.edges come back narrowed to the entries that changed, as { delta: "by-id", by, order, changed }: ' +
        'take what you hold, replace the entries in `changed` by their id, and emit them in `order`. If this ' +
        'port serves no delta from that position it never guesses one: `since.served` is then "full" or ' +
        '"partial", not "delta". On a port with a reply budget that reply carries the parts the same call ' +
        'without `since` gets, so it may be partial (`overviewCoverage: "partial"`, read it as it is), and when ' +
        'there is no room to repeat `since` beside them it carries no `since` at all.',
    },
  },
  additionalProperties: false,
} as const;
