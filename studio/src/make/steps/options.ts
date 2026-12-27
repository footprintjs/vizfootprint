import type { MakeChartKind } from '../types.js';
import { type EncodingRules, numberText } from 'vizfootprint/def';
import { type BuiltinAnalysisName, BUILTIN_ANALYSES } from 'vizfootprint/calculations';

/**
 * The one table's name in the definition this wizard writes.
 *
 * A wizard that asked a person to name their table would be asking a question
 * with no consequence: there is one table, every view reads it, and nothing on
 * screen ever prints the name. So it is stated here rather than collected, and
 * a host assembling its own draft may say otherwise.
 */
export const MAKE_TABLE = 'data';

/** The slot a declared analysis is registered under — the name a person will look for it by in `why`. */
export const MAKE_ANALYSIS_ID = 'the analysis';

/** The chart kinds this wizard offers, and the channels each of them binds. */
export const MAKE_CHART_KINDS: Readonly<Record<MakeChartKind, { readonly channels: readonly string[]; readonly says: string }>> = {
  bar: { channels: ['category'], says: 'one bar per value of a column, counting the rows in view' },
  line: { channels: ['x', 'y'], says: 'a measure summed along a continuous column' },
  table: { channels: [], says: 'the rows themselves, as they are' },
};

/** The kinds in the order the picker offers them. */
export const MAKE_CHART_KIND_NAMES: readonly MakeChartKind[] = ['bar', 'line', 'table'];

/**
 * WHAT THIS WIZARD'S OWN CHARTS TAKE, where that is narrower than the library's.
 *
 * The library's line takes a category on x since the def door and the frame
 * renderer agreed on the band line (`CHART_REQUIREMENTS.line.x`,
 * vizfootprint/src/encoding/requirements.ts). A MADE line does not draw one:
 * `lineData` (./cells.tsx) sums the measure per bucket into DATED points, and
 * `VizLine` skips a point whose x `Date.parse` cannot place — so a made line
 * over `region` would draw nothing, in silence. The same law that widened the
 * library's door narrows this one: a door and the chart behind it agree, and
 * the seam for a host whose chart is narrower is the def's own requirement,
 * which sits above the built-in (`encodingRules.channels`). ONE constant, read
 * by every door this wizard walks — the offer (`proposalsFor`), the picker
 * (`fitsForView`) and the made definition (`assembleDef`) — so the three
 * cannot disagree about it. The day a made line learns the band (a category
 * point beside the dated one), this entry goes and the sentence widens with it.
 */
export const MAKE_ENCODING_RULES: EncodingRules = {
  channels: {
    line: [{ channel: 'x', accepts: ['number', 'date'], notRoles: ['identifier'] }],
  },
};

/**
 * What each builtin analysis asks for, so the picker is one loop rather than one
 * branch per analysis.
 *
 * `null` means "not offered by THIS wizard", and the map is exhaustive over
 * `BuiltinAnalysisName` so a builtin added to the library has to be answered for
 * here rather than silently appearing in the picker with nothing to fill in.
 */
export type AnalysisOption = { readonly key: string; readonly of: 'column' | 'number' | 'text'; readonly says: string };
export const ANALYSIS_OPTIONS: Readonly<Record<BuiltinAnalysisName, readonly AnalysisOption[] | null>> = {
  groupBy: [
    { key: 'by', of: 'column', says: 'grouped by' },
    { key: 'measure', of: 'column', says: 'averaging' },
  ],
  correlation: [
    { key: 'x', of: 'column', says: 'between' },
    { key: 'y', of: 'column', says: 'and' },
  ],
  regression: [
    { key: 'x', of: 'column', says: 'x' },
    { key: 'y', of: 'column', says: 'y' },
    { key: 'minPoints', of: 'number', says: 'fitted only from at least this many rows' },
  ],
  clustering: [
    { key: 'column', of: 'column', says: 'binning' },
    { key: 'k', of: 'number', says: 'into this many bins' },
  ],
  // the one whose options are WORDS rather than a pick: an expression the
  // person writes, and the name of the column it becomes. The library reads the
  // expression and refuses a token it has no rule for, naming it and where it
  // sits; nothing here judges it.
  formula: [
    { key: 'expression', of: 'text', says: 'working out' },
    { key: 'name', of: 'text', says: 'into a column called' },
  ],
  // The three that read a SECOND table across a DECLARED RELATION. This wizard
  // brings one table — the file the person dropped — so there is no second
  // table to relate it to and no relation to grant the read. Offering them
  // would be offering an act that could only ever be refused.
  layout: null,
  bringOver: null,
  rollup: null,
  // The declared column. Its whole content is a TREE, and a tree is not
  // something a person fills into three text boxes — the door that builds one
  // is the sheet's, where the table's columns and their types are on screen
  // beside it. The wizard offers the sentence form of the same act (`formula`)
  // and leaves the tree to the desk.
  derive: null,
  // The declared TABLE — the derive act's twin, refused for the SAME reason: its
  // measures are reducer TREES, and its record also carries an op version and a
  // group list, which is not something a person fills into three text boxes.
  // Landing a second table is NOT the objection (`groupBy` above lands one too),
  // and neither is a relation: the session MINTS an aggregate's relation back to
  // its parent from the group column. The desk is where a tree gets written.
  aggregate: null,
  // A rank is a profile plan over a declared schema with an operation id and a
  // result reference (`vizfootprint` · `src/def/builtinAnalyses.ts` · `rank`) —
  // nodes the picker's column/number/text options cannot fill; not offered here.
  rank: null,
  // A keyed column's content is values a HOST computed, one per key — data a
  // program hands in, not something a person types into the wizard's boxes.
  keyedColumn: null,
};

/**
 * The analyses this wizard can honestly offer: the ones a one-table draft can
 * fill in. Exported for {@link MAKE_CHART_KIND_NAMES}' reason — a flow that can
 * only be driven by a screen is a flow nobody can test, script or drive from an
 * agent, and "which analyses may this wizard be given" is a judgement of the
 * FLOW, not of the drawing.
 */
export const MAKE_ANALYSES: readonly BuiltinAnalysisName[] = BUILTIN_ANALYSES.filter((name) => ANALYSIS_OPTIONS[name] !== null);

// ── the ceiling ─────────────────────────────────────────────────────────────

/** Rows the memory engine is MEASURED comfortable at (see the scheduler measurements). */
export const MEASURED_FINE_ROWS = 90_000;
/** Rows at which the same engine is measured past the fifty-millisecond line. */
export const MEASURED_BREAKS_ROWS = 1_000_000;

/**
 * WHAT THIS DESK CAN CARRY, said before a file is chosen rather than after one
 * is loaded.
 *
 * It is the first thing on the first step on purpose. The number is not a
 * warning invented here: it is what the engine was measured at, and a person
 * bringing a large file deserves to learn that here — where the answer is
 * "bring a smaller slice" — rather than at step three, where the answer is
 * "start again".
 */
export const MAKE_CEILING_SENTENCE =
  'Everything on the desk you are about to make is answered in this browser, by the memory engine: measured comfortable at ninety thousand rows, and past the fifty-millisecond line at a million. Bring a file under ninety thousand rows and every gesture is immediate; bring a bigger one and it will not be, which is worth knowing now rather than at step three.';

/** How a particular file sits against that ceiling. A statement, never a refusal — the person's file is the person's. */
export interface CeilingVerdict {
  readonly level: 'fine' | 'watch' | 'over';
  readonly sentence: string;
}

/** The ceiling, applied to a row count. */
export function ceilingVerdict(rows: number): CeilingVerdict {
  const n = numberText(rows);
  if (rows <= MEASURED_FINE_ROWS) return { level: 'fine', sentence: `${n} rows — inside the ninety thousand this engine is measured comfortable at.` };
  if (rows < MEASURED_BREAKS_ROWS) {
    return { level: 'watch', sentence: `${n} rows — past the ninety thousand this engine is measured comfortable at, short of the million where it breaks the fifty-millisecond line. Gestures will be slower than immediate.` };
  }
  return { level: 'over', sentence: `${n} rows — at or past the million where this engine breaks the fifty-millisecond line. This desk will be slow, and the honest answer is a smaller slice of the file.` };
}
