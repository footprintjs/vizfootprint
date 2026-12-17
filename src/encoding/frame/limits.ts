// ── a setting that needs a number: said once, by the definition door and the renderer ──

/**
 * THE WORDS FOR A NUMBER SETTING ON A COLUMN THAT IS NOT A NUMBER. A
 * logarithm, bounds and "reach zero" are statements about numbers. On a
 * category or a date they are read as nothing at all, and a declared setting
 * that reaches no picture is refused, not dropped.
 *
 * `setting` is the key as its author wrote it (`transform "log"`, `bounds`,
 * `zero`), and `columnIs` says what the column is, in the words of whoever
 * knows it: the definition door reads a declared type (`a string`), the
 * renderer reads what the fold made of the cells (`a category`).
 */
export function needsANumberRefusal(setting: string, subject: string, channel: string, field: string, columnIs: string): string {
  return `${setting} needs a number — ${subject} binds ${channel} to "${field}", ${columnIs}`;
}

// ── a count: what the definition door and the renderer both refuse, said once ──

/**
 * THE MARKS WHOSE y IS A COUNT, drawn as a length from zero: a bar, and a
 * histogram's bin. One owner for the three laws below, which the definition
 * door and the renderer both ask, so a definition the door passes is not one
 * the renderer refuses.
 */
export const COUNT_MARKS: readonly string[] = Object.freeze(['bar', 'histogram']);

/**
 * Can a count be drawn on these bounds as declared? Only from zero, to one or
 * more: the span a count is always drawn on. A bound that is not a finite
 * number is no bound a chart can draw on, so it never fits (the definition
 * door refuses such a pair by shape; a frame folded by hand can still hold one).
 */
export function boundsFitACount(bounds: readonly [number, number]): boolean {
  return bounds.every((bound) => Number.isFinite(bound)) && Math.min(...bounds) === 0 && Math.max(...bounds) >= 1;
}

/**
 * THE WORDS FOR BOUNDS A COUNT CANNOT STAND ON. A chart draws a count from
 * zero whatever it is handed, so a declared low end that is not zero (or a
 * ceiling below one) would be dropped with no word. Declared, it is drawn as
 * declared or refused.
 *
 * `sharedWith` names a line or a point that binds the same y: the sentence
 * then says whose y it is. (The renderer adds, after it, the way out it alone
 * can judge: two scales, where the frame has room for them.)
 */
export function countBoundsRefusal(subject: string, chartKind: string, bounds: readonly [number, number], sharedWith?: string): string {
  const whose = sharedWith === undefined ? 'its y' : `the y it shares with ${sharedWith}`;
  return `${subject} is a ${chartKind}, read from zero, and ${whose} declares bounds [${String(bounds[0])}, ${String(bounds[1])}]: a length from zero cannot be drawn on them as declared. Declare bounds that start at zero and reach one or more, or declare none.`;
}

/**
 * THE WORDS FOR A LOGARITHM ON A HISTOGRAM'S COUNT. A histogram's bin axis
 * (x) is a position and may be logarithmic; its y is its count, which every
 * chart here draws as a length on a linear axis. (A bar and a box are law
 * 11c's, {@link logOnExtentRefusal}.)
 *
 * NOT YET ONE READING: {@link zeroAnchorsChannel} still treats every channel a
 * histogram binds as its bin axis, a position. That is right for x and not
 * for y, so a histogram's `zero: false` on y is still accepted and has
 * nothing to change. Settling it there is a task of its own.
 */
export function histogramCountLogRefusal(subject: string): string {
  return `${subject} is a histogram, and its y is its count: this version draws a histogram's count as a length on a linear axis only. Its bin axis, x, may be logarithmic; drop "transform" on y.`;
}

/**
 * THE WORDS FOR A COUNT THAT BINDS NO y BESIDE A LAYER THAT DOES. The count is
 * scaled by its own ceiling and draws no axis; the other layer has a y axis
 * drawn; so the count's lengths would be read against an axis that is not
 * theirs.
 */
export function countOffAxisRefusal(subject: string, chartKind: string, other: string): string {
  return `${subject} is a ${chartKind} that binds no y, and ${other} has a y axis in the same plot: the ${chartKind}'s lengths would be read against an axis that is not theirs. Bind the ${chartKind}'s y to its count field, or give it a frame of its own.`;
}

/**
 * THE WORDS FOR A LOGARITHM ON A MAGNITUDE (law 11c): one owner, said by the
 * definition door and by the renderer's second fence, so a frame folded by
 * hand is refused in the sentence a definition would have been.
 */
export function logOnExtentRefusal(subject: string, chartKind: string, channel: string): string {
  return `${subject} is a ${chartKind} — its ${channel} extent IS the quantity, and on a logarithmic axis a bar four times as long is not four times the value; a POSITION channel of a bar, histogram or boxplot may still be logarithmic`;
}

/**
 * THE WORDS FOR A MARK ASKED FOR A ZERO GUIDE IT DOES NOT DRAW — one sentence,
 * one owner, said by the def door with its address in front of it and by the
 * frame exactly as it stands (the {@link firstScaleTakenRefusal} precedent).
 *
 * It names the CHANNEL as well as the mark, because the answer is per pair: a
 * line draws one on y and not on x, so "a line draws no zero guide" would be a
 * false sentence for half of the refusals this covers.
 *
 * `subject` arrives already named the way each twin names a binder (`layer
 * "phi-psi"`, `view "rama"`), and the refusal ends in the two ways out: declare
 * it where it is drawn, or drop the key. It is a REFUSAL and not a silent drop
 * on purpose: a picture that quietly ignores a declaration is a picture whose
 * record says something it does not show.
 */
export function zeroGuideKindRefusal(subject: string, chartKind: string, channel: string): string {
  return `${subject} is a ${chartKind}, and a ${chartKind} draws no zero guide on ${channel} — a point draws one on x and y, a line on y; declare it there, or drop "zeroGuide"`;
}

/**
 * A LOGARITHMIC AXIS HAS NO ZERO — the clause, with the key it was asked of,
 * and the ONE owner of those words. The def door says it of a declared `zero`
 * (law 11a) and of a declared `zeroGuide` (law 12), and the CHART says it of a
 * `zeroGuide` it was handed on a log axis
 * (`ui/src/primitives/zeroGuide.ts`) — three refusals, one vocabulary,
 * which is what the packet asked for: a log axis has no zero at all, so the
 * answer there is the sentence the logarithm already had and not a new one
 * about a domain.
 *
 * The key is a parameter rather than two spellings because the two keys are two
 * different asks — `zero` extends a domain to REACH zero, `zeroGuide` draws a
 * line where the axis crosses it — and a reader must be told which one to drop.
 */
export function noZeroOnALogAxis(key: string): string {
  return `a logarithmic axis has no zero — drop "${key}", or draw this channel linearly`;
}

/**
 * IS ZERO A PLACE ON THIS AXIS? The one owner of that inequality, asked by the
 * chart that has the domain it actually drew on
 * (`ui/src/primitives/zeroGuide.ts`).
 *
 * The domain is a CLOSED interval, so zero AT AN END is inside it and the guide
 * is drawn — coincident with the axis line, which is exactly where zero is. The
 * other reading would make the two zero keys contradict each other: `zero: true`
 * extends an all-positive domain to `[0, hi]` precisely so the axis reaches
 * zero, and a `zeroGuide` that then refused the end it was just given would be
 * refusing the thing the sibling key arranged.
 *
 * Order-insensitive, because a hand-folded domain may arrive either way round
 * (`domainOr` is the chart-side normaliser and it sorts, but this predicate is
 * asked of pairs from both doors).
 */
export function zeroOnAxis(lo: number, hi: number): boolean {
  return Math.min(lo, hi) <= 0 && Math.max(lo, hi) >= 0;
}
