import type { ResolvedDomain } from '../domains.js';
import { readEnd } from '../../data/rangeEnd.js';

// ── a band is a range too (law 13) ───────────────────────────────────────────

/**
 * THE MARKS THAT DRAW A HORIZONTAL INTERVAL BRUSH — one drag, one `interval`
 * emission over the x channel. A SCATTER (a point, under both its names), a
 * LINE and a HISTOGRAM: the three that hand `useHorizontalBrush` a `snap`
 * (`ui/src/primitives/brush.tsx`).
 *
 * Nobody else, and each for its own reason. A BAR's x is a band by
 * construction — one slot per category — so its drag is a run of slots and
 * lands a MATCH (`VizBar` · `endRun`), never an interval. A BOX PLOT's is the
 * same band with no drag at all; a HEATMAP's gesture is the compound cell; a
 * MAP has regions, a TABLE rows, a NETWORK a walk.
 *
 * A Map rather than a record, so a `chartKind` of `"__proto__"` off a hand-
 * written def answers no instead of reaching Object.prototype — the
 * {@link ZERO_GUIDE_CHANNELS} precedent.
 */
const INTERVAL_BRUSH_KINDS: ReadonlySet<string> = new Set(['scatter', 'point', 'line', 'histogram']);

/**
 * DOES THIS MARK DRAW AN INTERVAL BRUSH ON AN X OF THIS SCALE KIND? The
 * predicate both twins of law 13 ask — the def door
 * (`../../def/layers.ts` · `validateDeclaredGestures`) and the frame that has to
 * draw it (`ui/src/contract/renderers.tsx` · `intervalBrushRefusal`)
 * — so a def this door accepts is never a gesture the renderer refuses (the
 * law 9 and 12 arrangement).
 *
 * TWO WAYS TO ANSWER NO, and the answer is per PAIR because of the second.
 * A mark that draws no brush at all ({@link INTERVAL_BRUSH_KINDS}) never draws
 * one. And a CATEGORICAL x is a band: a band has no BETWEEN for an interval to
 * name — the string interval predicate compares lexicographically and not in
 * slot order — so a drag across its slots is a RUN of them, which is the match
 * language every band already speaks (`matchEmission`). That is why a LINE, a
 * mark whose x may be either, brushes an interval on a run of dates and a
 * MATCH over a band of categories.
 *
 * The scale kind is the FOLD's answer ({@link frameScaleOf} is its one owner),
 * which is why it is a parameter and never re-derived here.
 */
export function drawsIntervalBrush(chartKind: string, scale: ResolvedDomain['scale']): boolean {
  return INTERVAL_BRUSH_KINDS.has(chartKind) && scale !== 'categorical';
}

/**
 * THE WORDS FOR A DECLARED `interval` A MARK WILL NOT DRAW — one owner, said
 * by the def door with its address in front of it and by the frame exactly as
 * it stands ({@link zeroGuideKindRefusal}'s arrangement).
 *
 * TWO ARMS IN ONE FUNCTION, chosen by the evidence, because the two mistakes
 * have two different repairs (`../../def/layers.ts` · `refuseOwnScale` is the
 * precedent): a mark whose x is a BAND does have a drag gesture and it lands a
 * `match`, so the repair is to declare THAT; a mark that draws no brush at all
 * has no drag to declare, so the repair is to drop the key. Naming the COLUMN
 * matters on the first arm — a field is a band because of its DATA, and the
 * author has to be able to see which column made it one.
 */
export function intervalGestureRefusal(subject: string, chartKind: string, scale: ResolvedDomain['scale'], column: string): string {
  return scale === 'categorical'
    ? `${subject} declares it emits an interval, but its x is the category column "${column}" — a band has no between for an interval, so a drag across a ${chartKind}'s slots is a RUN of them; declare encodings: ["match"], or bind x to a date or a number`
    : `${subject} declares it emits an interval, but a ${chartKind} draws no interval brush at all — declare the kinds its own gestures emit, or drop "interval"`;
}

/**
 * WHAT KIND OF BOUND ADDRESSES AN AXIS OF EACH SCALE KIND — the rule and the
 * words in ONE table, so the judgement ({@link intervalAddresses}) and the
 * sentence ({@link unaddressableIntervalRefusal}) can never drift apart.
 *
 * It is not a taste: it is the interval evaluator's own no-cross-type-coercion
 * law read backwards (`../../data/predicate.ts` · `resolveIntervalSQL`'s memory
 * twin, which `ui/src/contract/selection.ts` compiles too,
 * which returns FALSE for every row whose value is not the same kind as the
 * bounds). A QUANTITATIVE axis holds numbers, so only numeric bounds can ever
 * keep a row; a CATEGORICAL axis holds strings; a TEMPORAL one is addressed by
 * either spelling of a date the library carries — the ISO string a fold emits
 * (`frameDomains`) or an epoch — so it accepts both and refuses nothing it
 * might have been able to answer.
 */
const INTERVAL_BOUND_KINDS: ReadonlyMap<ResolvedDomain['scale'], { readonly kinds: readonly string[]; readonly words: string }> = new Map([
  ['quantitative', { kinds: ['number'], words: 'numeric' }],
  ['temporal', { kinds: ['string', 'number'], words: 'ISO-string (or epoch)' }],
  ['categorical', { kinds: ['string'], words: 'string' }],
]);

/**
 * CAN AN INTERVAL OF THESE BOUNDS ADDRESS AN AXIS OF THIS SCALE KIND? The
 * value-level twin of {@link drawsIntervalBrush}, and the layer of law 13 that
 * one could not reach: that predicate judges what a mark DECLARES against the
 * scale it stands on, and a declaration carries no values. This one judges a
 * clause a gesture actually DELIVERED — the lie a renderer can still tell
 * after the def door has passed it, which is that it drew a brush whose
 * clause names its axis in the wrong quantity.
 *
 * THE DEFECT IT WAS WRITTEN FOR, measured on a real page: a line over a
 * residue-number axis emitted `["107", "241"]` — date-shaped strings, because
 * the chart positioned every run through `Date.parse` — and the session took
 * it, matched no row with it and said nothing (162 marks before the drag and
 * 162 after). Asked here, that clause is refused BY NAME.
 *
 * REFUSED ON EVIDENCE, NEVER ON IGNORANCE (law 11b's discipline, the `unit`
 * precedent): a scale nothing could be folded from ({@link frameScaleOf}
 * answers `undefined` for `'unknown'`) is not judged, and neither is a CLEARED
 * interval (`null` — the one spelling of cleared) or an OPEN side, which names
 * no kind at all. The only answer it ever gives is "these bounds, on this
 * axis, can keep no row".
 */
export function intervalAddresses(scale: ResolvedDomain['scale'] | undefined, bounds: unknown): boolean {
  if (scale === undefined) return true;
  // a cleared interval, and any shape that is not a pair at all — another door's business, never this one's
  if (!Array.isArray(bounds)) return true;
  const kinds = INTERVAL_BOUND_KINDS.get(scale)!.kinds;
  // an end that leaves its value out is judged by the value it holds (`readEnd`, the one reader of an end)
  return (bounds as readonly unknown[]).every((side) => {
    const end = readEnd(side);
    return end === null || kinds.includes(typeof end.value);
  });
}

/**
 * THE WORDS FOR A DELIVERED INTERVAL THAT CANNOT ADDRESS ITS OWN AXIS — one
 * owner, {@link intervalGestureRefusal}'s value-level sibling, and it QUOTES
 * the bounds because the bounds are the evidence: an author who is told only
 * "wrong kind" goes looking in the definition, where nothing is wrong.
 */
export function unaddressableIntervalRefusal(subject: string, column: string, scale: ResolvedDomain['scale'], bounds: unknown): string {
  return `${subject} delivered the interval ${JSON.stringify(bounds)} on "${column}", whose scale is ${scale} — ${INTERVAL_BOUND_KINDS.get(scale)!.words} bounds address that axis, so no row can answer the clause; an interval addresses the axis it was drawn on`;
}

/**
 * THE THREE KINDS A SINGLE-COLUMN CLAUSE COMES IN, as this law judges them —
 * the point, the interval and the match. A CELL and a NEIGHBOURHOOD name two
 * columns and are judged (when they are) at their own doors; this vocabulary
 * is deliberately the one `InteractionSession`'s `doProbe` already fans out on,
 * so the door and the conformance kit ask ONE function rather than each
 * reading a match's list out of its wire body in its own words.
 */
export type AddressedClauseKind = 'point' | 'interval' | 'match';

/**
 * WHICH SCALE KINDS A VALUE-LEVEL CLAUSE IS JUDGED ON AT ALL, and the whole
 * reason `categorical` is absent — which is EVIDENCE, not timidity.
 *
 * A QUANTITATIVE or TEMPORAL fold corroborates its own declaration: it reads
 * only the cells it can read as that kind and SKIPS the rest ({@link
 * quantitative} drops a non-number, {@link temporal} drops an unreadable
 * date), so a column folded as one is a column whose cells really are of that
 * kind, and a value of another kind can keep no row. A CATEGORICAL fold is the
 * asymmetric one: it NAMES every cell it is given (`String(cell)` — see
 * {@link frameDomains}'s own note, "a number on a category channel becomes the
 * category `"7"`"), so a column declared `string` is a column the library
 * itself says may hold numbers, booleans or anything else. Judging a value
 * against THAT declaration would refuse clauses that keep rows — a band over a
 * column of numbers reported as text is exactly the shape this packet fixed on
 * the chart side, and it now lands NUMBERS honestly.
 *
 * So the same law reads differently at the two tiers: an INTERVAL over a
 * categorical axis is refused by {@link intervalAddresses} on a different
 * ground entirely (a band has no BETWEEN — law 13's `drawsIntervalBrush`),
 * while a point or a match over one is a gesture a band genuinely speaks and
 * this door has no evidence against.
 */
const VALUE_ADDRESSED_SCALES: ReadonlySet<ResolvedDomain['scale']> = new Set<ResolvedDomain['scale']>(['quantitative', 'temporal']);

/**
 * CAN ONE VALUE ADDRESS A COLUMN FOLDED AS THIS SCALE KIND? {@link
 * intervalAddresses}'s sibling for the kinds that carry VALUES rather than
 * bounds — a point and each member of a match — reading the same
 * {@link INTERVAL_BOUND_KINDS} table, so "what addresses a quantitative axis"
 * is answered in ONE place for every clause shape.
 *
 * REFUSED ON EVIDENCE, NEVER ON IGNORANCE, and there are three ways to have
 * none: a scale nothing could be folded from ({@link frameScaleOf} answers
 * `undefined` for `'unknown'`), a scale this law does not judge
 * ({@link VALUE_ADDRESSED_SCALES} — the categorical fold names every cell it
 * meets), and a value that names no kind at all (`null` is a real IS NULL and
 * `undefined` CLEARS — both are the clause tier's own vocabulary, never a
 * quantity). A non-primitive is not judged either: a `Date` addresses a date
 * column (`instantOf` reads one), and nothing here can say what else an object
 * might be.
 */
export function valueAddresses(scale: ResolvedDomain['scale'] | undefined, value: unknown): boolean {
  if (scale === undefined || !VALUE_ADDRESSED_SCALES.has(scale)) return true;
  if (value === null || value === undefined) return true;
  const kind = typeof value;
  if (kind === 'object' || kind === 'function' || kind === 'symbol') return true;
  return INTERVAL_BOUND_KINDS.get(scale)!.kinds.includes(kind);
}

/**
 * WHAT A DELIVERED CLAUSE HANDED OVER THAT ITS COLUMN CANNOT ANSWER, or
 * `null` when the column can answer it — the ONE fan-out over the three
 * single-column kinds, so the session's probe door and the renderer
 * contract's `declared-delivered` step judge one thing in one way.
 *
 * It takes the WIRE value (a point's value, an interval's bounds, a match's
 * `{ values, exclude }` body) because that is what both callers hold: the door
 * is handed it by `dispatch`, and a `ChartEmission`'s `rawValue` IS it. A body
 * that is not the declared shape is not judged — reading a wire this version
 * cannot read as a refusal would refuse on ignorance, and `clauseFromWire`
 * already has the standing answer for it (cleared, which keeps every row).
 *
 * A MATCH IS JUDGED STRICTLY — every member must address the column, which is
 * {@link intervalAddresses}'s own `every` over an interval's two sides, read
 * across a list. A set that silently lost half its members is the same lie in
 * a smaller costume, and a clause has nowhere to record the loss (the library's
 * "exclude and count, never silently drop" needs somewhere to put the count,
 * and a commit has none). An EMPTY list is another door's business: keep
 * matches nothing and exclude excludes nothing, both by the match evaluator's
 * own rule, and neither is a value that failed to address anything.
 *
 * The evidence rides back rather than a bare `false` because the SENTENCE
 * quotes it ({@link unaddressableValueRefusal}): an author told only "wrong
 * kind" goes looking in the definition, where nothing is wrong.
 */
export function unaddressableClause(kind: AddressedClauseKind, value: unknown, scale: ResolvedDomain['scale'] | undefined): { readonly delivered: unknown } | null {
  if (kind === 'interval') return intervalAddresses(scale, value) ? null : { delivered: value };
  if (kind === 'point') return valueAddresses(scale, value) ? null : { delivered: value };
  // a match's list and polarity ride INSIDE the value (`MatchValueBody`); a body with no list is not a list to judge
  const values = value === null || typeof value !== 'object' ? undefined : (value as { readonly values?: unknown }).values;
  if (!Array.isArray(values) || values.length === 0) return null;
  return (values as readonly unknown[]).every((one) => valueAddresses(scale, one)) ? null : { delivered: values };
}

/**
 * THE WORDS FOR A DELIVERED CLAUSE THAT CANNOT ADDRESS ITS OWN COLUMN — one
 * owner for all three kinds, and the INTERVAL arm is
 * {@link unaddressableIntervalRefusal} verbatim rather than a second phrasing
 * of it: that sentence shipped, the renderer contract quotes it, and a law
 * that grew a tier is not a reason to re-word the tier it already had.
 *
 * The point and the match get their own closing clause — *a selection
 * addresses the column it was drawn on* — because that is the law one gesture
 * over from the interval's, and a reader told about "the axis it was drawn on"
 * for a click on a bar would go looking for an axis nobody dragged along.
 */
export function unaddressableValueRefusal(subject: string, column: string, kind: AddressedClauseKind, scale: ResolvedDomain['scale'], delivered: unknown): string {
  if (kind === 'interval') return unaddressableIntervalRefusal(subject, column, scale, delivered);
  return `${subject} delivered the ${kind} ${JSON.stringify(delivered)} on "${column}", whose scale is ${scale} — ${INTERVAL_BOUND_KINDS.get(scale)!.words} values address that column, so no row can answer the clause; a selection addresses the column it was drawn on`;
}
