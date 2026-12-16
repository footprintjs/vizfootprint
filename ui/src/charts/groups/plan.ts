import type { BarDatum } from '../barProps.js';
import { completeBar, completeBin } from '../positions/aggregates.js';
import { totalText } from '../share/index.js';
import { edgeLabel, toGeoms, type BinGeom, type HistogramBinDatum } from '../histogramBins.js';
import type { ScaleKind } from '../../primitives/scales.js';
import { firstOfEach, groupOf, groupRefusal, groupWords, readGroups, repeatNote, unplacedNotes, type GroupRead } from './groups.js';

/**
 * WHAT A GROUPED CHART DRAWS, decided once and read by the chart and by its
 * adapter's words alike: the groups, the marks it draws (each naming a group,
 * one per place), what it says about the rest, and the sentence it is refused
 * in, if it is.
 */
export interface GroupPlan<T> {
  readonly read: GroupRead;
  readonly marks: readonly T[];
  /** What is not drawn, in words: rows no group stands for, marks repeating a place already drawn. */
  readonly notes: readonly string[];
  readonly refused?: string;
}

function planOf<T extends { readonly group?: unknown }>(read: GroupRead, marks: readonly T[], placeOf: (mark: T, group: string) => string, labelOf: (mark: T, group: string) => string, noun: readonly [string, string], place: string, chart: string): GroupPlan<T> {
  const named = marks.flatMap((mark) => {
    const group = groupOf(read, mark.group);
    return group === undefined ? [] : [{ mark, group }];
  });
  const { kept, repeated } = firstOfEach(named, ({ mark, group }) => placeOf(mark, group));
  const repeats = repeatNote(repeated.map(({ mark, group }) => labelOf(mark, group)), noun, place);
  const notes = [...unplacedNotes(read, noun), ...(repeats === undefined ? [] : [repeats])];
  const refused = groupRefusal(read, chart);
  return { read, marks: kept.map(({ mark }) => mark), notes, ...(refused === undefined ? {} : { refused }) };
}

/** A grouped bar chart's plan: one bar per category and group, the first row's where rows repeat one. Groups in the `given` order (`ChartDomain.groups`), else sorted. */
export function groupedBars(field: string, input: readonly BarDatum[], given: readonly string[] | undefined): GroupPlan<BarDatum> {
  const data = input.filter(completeBar);
  const read = readGroups(field, data.map((d) => d.group), given);
  return planOf(read, data, (d, group) => `${d.category}\u0000${group}`, (d, group) => `${d.category} · ${group}: ${totalText(d.count)}`, ['bar', 'bars'], 'category and group', 'bar chart');
}

/**
 * AN OVERLAID HISTOGRAM'S PLAN: one bin per group and pair of edges, the first
 * where bins repeat one — and refused when the groups' bins do not stand on ONE
 * set of edges. The chart never bins (the transform-ownership rule), so it
 * cannot re-bin a group onto the others' edges; two bins that overlap without
 * sharing both edges would draw two pressable columns over one stretch of x
 * and two steps a reader cannot compare, so the chart says which groups and
 * which edges instead (`binOverlap`). A group missing a bin the others have is
 * not an overlap: that bin is drawn missing.
 */
export function overlaidBins(field: string, input: readonly HistogramBinDatum[], given: readonly string[] | undefined, kind?: ScaleKind): { readonly plan: GroupPlan<BinGeom>; readonly excluded: number } {
  const data = input.filter(completeBin);
  const read = readGroups(field, data.map((d) => d.group), given);
  // the bins naming no group leave first, so the transform counts only the bins it could not place
  const { geoms, excluded } = toGeoms(data.filter((d) => groupOf(read, d.group) !== undefined), kind);
  return { plan: binPlan(read, geoms), excluded };
}

function binPlan(read: GroupRead, geoms: readonly BinGeom[]): GroupPlan<BinGeom> {
  const plan = planOf(read, geoms, (g, group) => `${group}\u0000${String(g.p0)}\u0000${String(g.p1)}`, (g, group) => `${group} ${edgeLabel(g.x0)}–${edgeLabel(g.x1)}: ${totalText(g.count)}`, ['bin', 'bins'], 'group and bin', 'histogram');
  const overlap = plan.refused ?? binOverlap(read, plan.marks);
  return overlap === undefined ? plan : { ...plan, refused: overlap };
}

/** One distinct pair of edges and the groups whose bins stand on it. */
interface Span {
  readonly bin: BinGeom;
  readonly groups: string[];
}

/** The groups and edges of a span, as a refusal names them: `2024 and 2025 (0–10)`. */
function spanWords(span: Span): string {
  return `${groupWords(span.groups)} (${edgeLabel(span.bin.x0)}–${edgeLabel(span.bin.x1)})`;
}

/**
 * THE FIRST TWO BINS THAT OVERLAP WITHOUT SHARING THEIR EDGES, in words, or
 * `undefined` when every bin of every group stands on one set of edges (two
 * bins either have the same edges or do not overlap). Walked in edge order
 * against the span reaching furthest so far, so one pass finds an overlap if
 * any exists.
 */
export function binOverlap(read: GroupRead, geoms: readonly BinGeom[]): string | undefined {
  const byEdges = new Map<string, Span>();
  for (const g of geoms) {
    const key = `${String(g.p0)}\u0000${String(g.p1)}`;
    const group = groupOf(read, g.group)!;
    const span = byEdges.get(key);
    if (span === undefined) byEdges.set(key, { bin: g, groups: [group] });
    else if (!span.groups.includes(group)) span.groups.push(group);
  }
  const spans = [...byEdges.values()].sort((a, b) => a.bin.p0 - b.bin.p0 || a.bin.p1 - b.bin.p1);
  let reach: Span | undefined;
  let found: readonly [Span, Span] | undefined;
  let overlaps = 0;
  for (const span of spans) {
    if (reach !== undefined && span.bin.p0 < reach.bin.p1) {
      overlaps += 1;
      found ??= [reach, span];
    }
    if (reach === undefined || span.bin.p1 > reach.bin.p1) reach = span;
  }
  if (found === undefined) return undefined;
  const more = overlaps > 1 ? `, and ${overlaps - 1} more bin${overlaps === 2 ? '' : 's'} overlap the same way` : '';
  return `bins of ${spanWords(found[0])} and ${spanWords(found[1])} overlap without sharing their edges${more} — overlaid groups are drawn on one set of bin edges. Bin every group on the same edges.`;
}
