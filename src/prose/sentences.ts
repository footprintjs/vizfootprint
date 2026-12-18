/** The chart text layer's refusal sentences — templates beside the rules, the same words at every door. */
export const PROSE_SENTENCES = Object.freeze({
  slot: '"{slot}" is not a prose slot — the slots are {slots}',
  record: 'prose for "{view}".{slot} must be a record { text, author, levels?, basis?, role? }, never a bare string',
  text: '"{view}".{slot} needs text — only a derived slot leaves the words to the library',
  textType: '"{view}".{slot}.text must be a string',
  derivedText: '"{view}".{slot} is derived — the library writes the construction line; leave text out',
  derivedSurface: '"{view}".{slot} is derived, but "{view}" declares no encoding surface — there is nothing to derive from',
  dashboardDerived: 'the dashboard\'s {slot} cannot be derived — the dashboard binds nothing; write the words',
  dashboardEncodings: 'the dashboard\'s {slot} states encodings in its basis, but the dashboard binds nothing — state filters, columns or an analysis instead',
  noteDerived: 'a note\'s {slot} cannot be derived — a note binds nothing; write the words',
  noteEncodings: 'a note\'s {slot} states encodings in its basis, but a note binds nothing — state filters, columns or an analysis instead',
  levels: '"{view}".{slot}.levels must be a list of {levels}',
  author: '"{view}".{slot}.author must be a record whose kind is one of {kinds}',
  authorField: '"{view}".{slot}.author.{field} must be a string',
  agentBasis: '"{view}".{slot} was written by an agent and states no basis — without one, a model\'s words are indistinguishable from stated fact',
  agentCausal: '"{view}".{slot} claims a cause, which the data cannot carry — an agent may state construction, statistics, and trends, never why',
  basis: '"{view}".{slot}.basis must be a record { encodings?, filters?, columns?, analysisId?, atCommit? }',
  basisColumns: '"{view}".{slot}.basis.columns must be a list of column names',
  basisFilters: '"{view}".{slot}.basis.filters must be a record keyed by view (the live selections as a basis states them — copy whats_here.filters; {} for none), never a list',
  basisColumn: '"{view}".{slot} names a column that is not on this branch: "{column}"',
  basisAnalysis: '"{view}".{slot} quotes an analysis that is not declared: "{analysisId}"',
  role: '"{view}".{slot}.role must be informative or decorative',
  agentTrend: '"{view}".{slot} states a trend an agent perceived — a trend is proposed for a person to accept, never stated outright',
  noProposal: '"{view}".{slot} has no open proposal "{proposal}" on this path',
  declineReason: 'declining "{view}".{slot} needs a reason — a refusal without words is a silence',
  refs: '"{view}".{slot}.refs must be a list of { span: [start, end], commit? | bookmark?, label? }',
  refSpan: '"{view}".{slot}.refs[{index}] spans [{start}, {end}) but the text has {length} characters',
  refTarget: '"{view}".{slot}.refs[{index}] must name exactly one of commit, bookmark, saved',
  refCommit: '"{view}".{slot}.refs[{index}] points at a commit the log does not hold: "{commit}"',
  // the commit is REAL, and that is exactly why the refusal has to be its own sentence: "the log does not hold it" would be a lie, and the writer would go looking for a commit that is sitting right there in the rail
  refCommitOffBranch: '"{view}".{slot}.refs[{index}] cites commit "{commit}", which is on another branch — these words stand at a moment that never saw it; seek to it (or bring it over) and write them there',
  // the target slot carries BOTH what the ref shows and the id behind it (see deadRef in validate.ts): the words alone can name a record that does exist
  refBookmark: '"{view}".{slot}.refs[{index}] points at a bookmark that does not exist: {bookmark}',
  refSaved: '"{view}".{slot}.refs[{index}] points at a saved selection that does not exist: {saved}',
  // a claim on a ref (./claim.ts): each door rule in its own sentence, and none of them prints the caller's text
  claim: '"{view}".{slot}.refs[{index}].claim must be a record { measure, value, table? }',
  claimSaved: '"{view}".{slot}.refs[{index}] carries a claim but cites a saved selection, which has no position to count at — cite a commit instead',
  claimBookmarkHeld: '"{view}".{slot}.refs[{index}] carries a claim but cites a bookmark, a name that can move — a claim is made about a commit: cite the commit this bookmark marks, {commit}, in place of the bookmark',
  claimBookmark: '"{view}".{slot}.refs[{index}] carries a claim but cites a bookmark, a name that can move — a claim is made about a commit: cite the commit the bookmark marks in place of the bookmark',
  claimMeasure: '"{view}".{slot}.refs[{index}].claim.measure must be one of {measures}',
  claimValue: '"{view}".{slot}.refs[{index}].claim.value must be a whole number from 0 to 9007199254740991',
  claimDigits: '"{view}".{slot}.refs[{index}] claims {value}, but no number in its span is {value} — each run of digits is one number, and only one of six separators joins two runs, when it stands before exactly three digits: comma, space, no-break space (U+00A0), thin space (U+2009), narrow no-break space (U+202F) or Arabic thousands separator (U+066C); nothing else groups (1,204 is 1204; 1.204 is 1 and 204; 8 9 is 8 and 9): make the span hold {value}, or no digit at all',
  claimTableName: '"{view}".{slot}.refs[{index}].claim.table must be a table name',
  claimTable: '"{view}".{slot}.refs[{index}].claim.table names a table the dashboard does not hold — the tables are {tables}',
  claimTableNeeded: '"{view}".{slot}.refs[{index}] claims a count of rows but names no table, and the dashboard holds {count} tables — name one of {tables} in claim.table',
  view: 'prose[{index}].viewId "{view}" is not a declared view (or "dashboard", the cockpit itself)',
  repeat: 'prose[{index}] repeats view "{view}" — one prose entry per view',
});

export function fillProse(template: string, slots: Readonly<Record<string, string | undefined>>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => slots[key] ?? whole);
}
