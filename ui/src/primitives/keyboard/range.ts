import {
  type LandedEnd,
  type KeptEnds,
  BIG_STEP,
  NEAR,
  type Span,
  type End,
  type Ends,
  type Line,
  clampTo,
  onPlot,
  lowest,
  highest,
  stepped,
} from './axis.js';

/** Mutable preview belongs to the caller. This translation accepts only keys and numeric geometry. */
export function keyboardRange(
  lines: readonly Line[],
  draft: readonly Ends[] | null,
  setDraft: (ends: readonly Ends[] | null) => void,
  land: (spans: readonly Span[], kept: KeptEnds) => boolean,
  clear?: () => void,
) {
  const inForce = lines.every((line) => line.held !== null);
  // where each end stands: a moved end at its position, a kept end on the record's bound (±Infinity past the plot)
  const where = (at: number, ends: Ends): Span => ends.map((end, k) => (end === 'kept' ? lines[at]!.held![k]! : end)) as unknown as Span;
  const shown: readonly Ends[] | null = draft ?? (inForce ? lines.map((): Ends => ['kept', 'kept']) : null);
  // where the start button's preview begins: an axis that holds a range from it, one that holds none at its ends
  const started = (): readonly Ends[] => lines.map((line): Ends => (line.held !== null ? ['kept', 'kept'] : [lowest(line), highest(line)]));
  const sameEnd = (a: End, b: End): boolean => (a === 'kept' || b === 'kept' ? a === b : Math.abs(a - b) < NEAR);

  const move = (at: number, k: 0 | 1, to: (t: number) => number): void => {
    const line = lines[at]!;
    const ends = shown![at]!;
    const [t0, t1] = where(at, ends);
    const from = k === 0 ? t0 : t1;
    let next = to(from);
    // an end on the plot stays on it, as a drag does; an end past it moves in data units and is never cut to it
    if (Number.isFinite(next) && onPlot(line, from)) next = clampTo(line, next);
    // an end never passes the other (its limits follow the other thumb): it stops at the other on the plot, and
    // where the other lies past the plot it stays where it is, since a value past the axis is no place to stop at
    const other = k === 0 ? t1 : t0;
    if (k === 0 ? next > other : next < other) next = onPlot(line, other) ? other : from;
    // an end that stays past the plot (only a kept one can), or comes back onto its own bound, is the record's bound again
    const back = line.held !== null && Math.abs(next - line.held[k]!) < NEAR;
    const end: End = !Number.isFinite(next) || back ? 'kept' : next;
    const all = shown!.map((e, i): Ends => (i !== at ? e : k === 0 ? [end, e[1]] : [e[0], end]));
    // a preview that is the range in force again is no preview
    setDraft(inForce && all.every((e) => e[0] === 'kept' && e[1] === 'kept') ? null : all);
  };
  const towards = (line: Line, up: 1 | -1, count: number) => (t: number): number =>
    t === -Infinity ? (up > 0 ? lowest(line) : t) : t === Infinity ? (up < 0 ? highest(line) : t) : stepped(line, t, up, count);

  const keyAt = (at: number, k: 0 | 1, key: string, shiftKey: boolean): boolean => {
    const line = lines[at]!;
    const big = shiftKey ? BIG_STEP : 1;
    switch (key) {
      case 'ArrowRight': case 'ArrowUp': move(at, k, towards(line, 1, big)); break;
      case 'ArrowLeft': case 'ArrowDown': move(at, k, towards(line, -1, big)); break;
      case 'PageUp': move(at, k, towards(line, 1, BIG_STEP)); break;
      case 'PageDown': move(at, k, towards(line, -1, BIG_STEP)); break;
      case 'Home': move(at, k, () => lowest(line)); break;
      case 'End': move(at, k, () => highest(line)); break;
      case 'Escape':
        if (draft === null) return false; // nothing previewed: the key is the host's
        setDraft(null);
        break;
      case 'Delete': case 'Backspace':
        // the range in force is cleared by the chart's own clear, the act a tap lands; a preview of nothing in force has nothing to clear
        if (clear === undefined || !inForce) return false;
        setDraft(null);
        clear();
        break;
      case 'Enter': {
        if (draft === null) return false;
        // a preview where no end has moved from where the start button put it is no range the person shaped: nothing lands, the preview stays
        if (!inForce && started().every((ends, i) => sameEnd(ends[0], draft[i]![0]) && sameEnd(ends[1], draft[i]![1]))) break;
        const spans = draft.map((ends, i) => where(i, ends));
        // a range of no width selects nothing a drag could make: nothing is landed, and the preview stays to be widened
        if (spans.some(([t0, t1]) => Number.isFinite(t0) && Number.isFinite(t1) && t1 - t0 < NEAR)) break;
        // the chart's completion decides; when it lands nothing (a range that covers no value, no bucket), it
        // says why in the live region, and the preview stays to be moved
        const landed = land(
          spans.map(([t0, t1], i): Span => {
            const line = lines[i]!;
            const [a, b] = [line.px(clampTo(line, t0)), line.px(clampTo(line, t1))];
            return [Math.min(a, b), Math.max(a, b)];
          }),
          draft.map((ends, i) => ends.map((end): LandedEnd => {
            if (end === 'kept') return true;
            const line = lines[i]!;
            // an end moved but still past the plot lands the bound its thumb says, in the record's own type (the
            // data's key at a stop, never a number read back from a pixel): the completion reads only the plot
            if (onPlot(line, end)) return false;
            const said = line.axis.valueAt(line.px(end));
            return { value: 'bound' in said ? said.bound : said.now };
          }) as unknown as readonly [LandedEnd, LandedEnd]),
        );
        if (landed) setDraft(null);
        break;
      }
      default: return false;
    }
    return true;
  };

  return { inForce, where, shown, started, keyAt };
}
