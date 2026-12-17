import type { NearbyMark } from '../nearby/index.js';
import type { SeriesPoint } from './geometry.js';

type Series = { name: string | undefined; points: readonly SeriesPoint[] };
type Layer = { marked(point: SeriesPoint): boolean };
type Projection = { x(position: number): number; y(value: number): number };

export function lineMarkId(series: string | undefined, point: SeriesPoint): string {
  return JSON.stringify([series, point.section, point.key]);
}

/** The same buckets, drawn prefix and marker mask as the painted dots. */
export function lineMarks(
  series: readonly Series[], layers: readonly Layer[], drawn: number, place: Projection,
): NearbyMark[] {
  const result: NearbyMark[] = [];
  let count = 0;
  for (const [index, run] of series.entries()) {
    for (const p of run.points) {
      if (count++ >= drawn) return result;
      if (!layers[index]!.marked(p) || !Number.isFinite(p.at) || !Number.isFinite(p.mean)) continue;
      result.push({
        id: lineMarkId(run.name, p), x: place.x(p.at), y: place.y(p.mean),
        rowIds: p.allContributorsNamed ? p.ids : undefined,
      });
    }
  }
  return result;
}
