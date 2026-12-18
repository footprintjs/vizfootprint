import type { ChartAggregate } from 'vizfootprint/data';
import { CompensatedSum } from 'vizfootprint/data';
import { lineXMissing, lineSections } from '../positions/line.js';
import { epochOf, bandOrder, placeable, type ScaleKind } from '../../primitives/scales.js';
import type { SlotRow } from '../../primitives/slotValues.js';
import type { BandLinePoint, NumericLinePoint, LinePoint } from '../VizLine.js';

/** A band point carries a category, a dated one a date — the discriminant is what the point was given, never a prop. */
function isBandPoint(p: LinePoint): p is BandLinePoint {
  return 'category' in p;
}

/** …and a point on a run of NUMBERS carries the number it sits at — the third arm of the same discriminant. */
function isNumericPoint(p: LinePoint): p is NumericLinePoint {
  return 'at' in p;
}

/** The x KEY a point is bucketed under: its category on a band, its number's own text on a numeric run, its ISO date on a run of dates. */
function keyOf(p: LinePoint): string {
  if (isBandPoint(p)) return p.category;
  return isNumericPoint(p) ? String(p.at) : p.date;
}

/**
 * ONE POINT AS THE SLOT OWNER READS IT — its key (the slot it is drawn under)
 * and the CELL its column holds there, handed to `slotValues`/`slotPress`
 * (`../../primitives/slotValues.ts`, the one owner of what a slot's name stands
 * for). A dated point offers no cell because its ISO string IS its value; a
 * NUMERIC point handed to a band offers `at` — which is the whole first-party
 * shape of this defect, since `xKindOf` lets a band win over the points' own
 * quantity and `keyOf` then names that slot `String(p.at)`.
 */
export function slotRowOf(p: LinePoint): SlotRow {
  if (isBandPoint(p)) return { name: p.category, cell: p.cell };
  return isNumericPoint(p) ? { name: String(p.at), cell: p.at } : { name: p.date };
}

/**
 * WHERE A POINT SITS ON A RUN, or null when this axis cannot place it: the
 * EPOCH of its date, or the number itself. One owner, asked by the navigate
 * window and by the run's geometry alike, so the two can never disagree about
 * which points exist — and the reason the two runs are ONE arm with two
 * readers rather than two geometries.
 */
export function runPositionOf(p: LinePoint): number | null {
  if (!isNumericPoint(p)) return epochOf(keyOf(p));
  return Number.isFinite(p.at) ? p.at : null;
}

/** WHICH X THIS CHART IS ON — three answers, one owner. */
export type XKind = 'band' | 'numbers' | 'dates';

/**
 * THE ONE OWNER OF "WHAT KIND IS THIS AXIS" for this chart's own positioning,
 * and it reads only what the chart was HANDED — the band order a frame merged
 * (or a point carrying a category, through {@link bandOf}) and then the points
 * themselves. Never a prop: the x column's type is a fact the definition and
 * the fold already carry (`frameScaleOf`, `src/encoding/frame.ts`), and a prop
 * would be a second owner that could disagree with them (`ui/src/contract/README.md`
 * records that refusal by name).
 *
 * A BAND WINS, because a band is an order a frame declared and the points'
 * own quantity cannot outvote it — a number handed to a band becomes a slot
 * named by its number, exactly as a date does. Otherwise ONE numeric point
 * makes the axis numbers, which is `bandOf`'s own `some` discipline: a mixed
 * bag has to land on one axis, and the run that can place a number is the
 * only one that can place it honestly.
 */
export function xKindOf(band: readonly string[] | undefined, data: readonly LinePoint[]): XKind {
  if (band !== undefined) return 'band';
  return data.some(isNumericPoint) ? 'numbers' : 'dates';
}

/**
 * One position along x: its key, and `at` — the EPOCH of a date (placed through
 * the linear scale) or the SLOT INDEX of a category (placed at `bandCentre`).
 * One number in both arms so that ordering, adjacency and placement read it the
 * same way and never ask which kind of x they are on.
 */
export interface XPosition {
  readonly key: string;
  readonly at: number;
}

export interface SeriesPoint extends XPosition {
  readonly section: number;
  readonly mean: number;
  readonly n: number;
  /** The rows this mean is taken over, one entry per row that listed its id (`../hover`); `n` counts them all. */
  readonly ids: readonly (string | undefined)[];
  /** A single input can represent many rows. Count alone cannot prove complete coverage. */
  readonly allContributorsNamed: boolean;
}

interface SeriesGeom {
  readonly name: string | undefined;
  /** Mean value per position this series has a bucket for, in position order. */
  readonly points: readonly SeriesPoint[];
}

/**
 * The band this chart stands on, or `undefined` for a run of dates: the frame's
 * order first, then every key the points carry that it does not name
 * (`bandOrder` — nothing is dropped, a dated point handed to a band becomes a
 * slot named by its date). A band exists when the frame handed one OR any
 * point carries a category; with neither, x is the run it always was.
 */
export function bandOf(given: readonly string[] | undefined, data: readonly LinePoint[]): readonly string[] | undefined {
  if (given === undefined && !data.some(isBandPoint)) return undefined;
  return bandOrder(given, [...new Set(data.filter((p) => !lineXMissing(p)).map(keyOf))]);
}

/** A missing x ends one section. Equal x values share a mean only inside that section. */
export const sectionKey = (section: number, key: string): string => JSON.stringify([section, key]);
interface Bucket { key: string; sum: number | CompensatedSum; n: number; allContributorsNamed: boolean; ids: (string | undefined)[]; section: number }
function bucketise(data: readonly LinePoint[]): Map<string | undefined, Map<string, Bucket>> {
  const bySeries = new Map<string | undefined, Map<string, Bucket>>();
  const sections = lineSections();
  for (const p of data) {
    const section = sections(p);
    if (section === undefined) continue;
    let buckets = bySeries.get(p.series);
    if (!buckets) {
      buckets = new Map();
      bySeries.set(p.series, buckets);
    }
    const key = keyOf(p);
    const id = sectionKey(section, key);
    const b: Bucket = buckets.get(id) ?? { key, sum: Number.NaN, n: 0, allContributorsNamed: true, ids: [], section };
    buckets.set(id, b);
    // a value with no place (missing, or not a finite number) draws nothing and is no part of a mean (never
    // averaged in as 0 or NaN); it is counted by the chart (`valueWords`) and said in the doors' words. Its
    // position stays, with no mean where it holds no other value, so the line breaks there (d3's `line.defined`)
    if (!Number.isFinite(p.value)) continue;
    // Allocate an accumulator only for repeated positions. A lone reading
    // already is its mean, and an empty bucket stays a break in the path.
    if (b.n === 0) b.sum = p.value;
    else {
      if (typeof b.sum === 'number') {
        const first = b.sum;
        b.sum = new CompensatedSum();
        b.sum.add(first);
      }
      b.sum.add(p.value);
    }
    b.n += 1;
    if (!p.rowIds?.length) b.allContributorsNamed = false;
    // one at a time: a point can stand for more rows than one call takes arguments
    for (const id of p.rowIds ?? []) b.ids.push(id);
  }
  return bySeries;
}

/** A bucket with no finite readings is a gap, including for counts. */
function bucketValue(b: Bucket, aggregate?: ChartAggregate): number {
  if (!b.n) return NaN;
  if (aggregate === 'count') return b.n;
  if (typeof b.sum === 'number') return b.sum;
  return aggregate === 'sum' ? b.sum.total() : b.sum.mean(b.n);
}

function seriesOf(data: readonly LinePoint[], positions: readonly XPosition[], aggregate?: ChartAggregate): SeriesGeom[] {
  const byKey = new Map(positions.map(pos => [pos.key, pos]));
  return [...bucketise(data)].map(([name, buckets]) => ({
    name,
    points: [...buckets.values()].flatMap((b) => {
      const pos = byKey.get(b.key);
      return pos ? [{ ...pos, mean: bucketValue(b, aggregate), n: b.n, ids: b.ids, allContributorsNamed: b.allContributorsNamed, section: b.section }] : [];
    }).sort((a, b) => a.section - b.section || a.at - b.at),
  }));
}

/**
 * A RUN's geometry — dates or numbers, ONE arm: every distinct POSITIONABLE x
 * in the axis's own order, and the series over exactly those points. A value
 * the axis cannot place is skipped and never guessed (an unparseable date, a
 * number that is not finite) — which is the date arm's own law, now asked
 * through {@link runPositionOf} so a numeric run keeps it for free.
 */
export function runGeometry(data: readonly LinePoint[], aggregate?: ChartAggregate): { series: SeriesGeom[]; positions: XPosition[] } {
  const placed = data.filter((p) => runPositionOf(p) !== null);
  const ats = new Map<string, number>();
  for (const p of placed) ats.set(keyOf(p), runPositionOf(p)!);
  const positions = [...ats.entries()].map(([key, at]) => ({ key, at })).sort((a, b) => a.at - b.at);
  return { series: seriesOf(data, positions, aggregate), positions };
}

/** A BAND's geometry: one position per slot, in the band's order, and the series over those slots. */
export function bandGeometry(data: readonly LinePoint[], band: readonly string[], aggregate?: ChartAggregate): { series: SeriesGeom[]; positions: XPosition[] } {
  const positions = band.map((key, at) => ({ key, at }));
  return { series: seriesOf(data, positions, aggregate), positions };
}

/**
 * Split before removing unplaceable buckets. Keep the original section and
 * key for picking. Each slice, path and endpoint mask indexes exactly the
 * same flattened sequence, with no phantom points at missing positions.
 */
export function projectSeries(series: readonly SeriesGeom[], band: boolean, x: ScaleKind | undefined, y: ScaleKind | undefined) {
  let excluded = 0;
  let overflow = 0;
  let contributors = 0;
  const placed = series.map(({ name, points }) => {
    const runs: SeriesPoint[][] = [];
    let prev: SeriesPoint | undefined;
    let complete = true;
    for (const p of points) {
      if (!placeable(x, p.at) || !placeable(y, p.mean)) {
        // A sum of finite values can exceed the numeric range even on a
        // linear scale. A bucket without readings already has a missing-value note.
        if (p.n && !Number.isFinite(p.mean)) overflow++;
        else if (p.n || !placeable(x, p.at)) excluded++;
        complete = false;
        prev = undefined;
        continue;
      }
      if (prev && p.section === prev.section && (!band || p.at === prev.at + 1)) runs[runs.length - 1]!.push(p);
      else runs.push([p]);
      contributors += p.n;
      prev = p;
    }
    return { name, runs, points: complete ? points : runs.flat() };
  });
  return { placed, contributors, excluded, overflow };
}
