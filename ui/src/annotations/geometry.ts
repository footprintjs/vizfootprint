import type { ChartFinding } from 'vizfootprint/session';
import { answerIn, type PlotGeometry, type SvgBox } from '../charts/locate/answer.js';
import { screenBoxOf, type ScreenMap } from '../charts/locate/viewport.js';
import type { ScreenBox } from '../contract/locate.js';

/** A drawn mark's geometry and the actual cells/ids it represents. */
export interface FindingMark {
  readonly box: SvgBox;
  readonly ids?: readonly (string | undefined)[];
  readonly cells?: Readonly<Record<string, unknown>>;
  readonly round?: boolean;
}
export interface FindingGeometry extends PlotGeometry {
  readonly findingMarks?: (finding: Extract<ChartFinding, { kind: 'marks' }>) => Iterable<FindingMark>;
}
export interface Outline extends ScreenBox { readonly round?: boolean }
export interface Placements { boxes: Outline[]; ids: Set<string> }
export type FindingReader = (finding: ChartFinding & { readonly layerId?: string }) => Placements;
export const unplaced = (): Placements => ({ boxes: [], ids: new Set() });

type Members = Pick<FindingMark, 'ids' | 'cells'>;

/** Index the requested IDs once per paint, then visit the members of each drawn mark. */
export function markMatcher(finding: Extract<ChartFinding, { kind: 'marks' }>, held: Set<string>): (mark: Members) => boolean {
  if ('field' in finding) {
    return ({ cells }) => cells !== undefined && Object.hasOwn(cells, finding.field) && cells[finding.field] === finding.value;
  }
  const wanted = new Set<string | undefined>(finding.rowIds);
  return ({ ids = [] }) => {
    let hit = false;
    for (const id of ids) {
      if (id !== undefined && wanted.has(id)) {
        held.add(id);
        hit = true;
      }
    }
    return hit;
  };
}

export function placeFinding(finding: ChartFinding, geometry: FindingGeometry, screen: ScreenMap): Placements {
  const result = unplaced();
  if (finding.kind !== 'marks') {
    const placed = finding.kind === 'line'
      ? answerIn(geometry, { kind: 'value', field: finding.field, channel: finding.axis, value: finding.at })
      : answerIn(geometry, { kind: 'range', field: finding.field, channel: finding.axis, from: finding.from, to: finding.to });
    if (!placed.found) return result;
    const box = placed.kind === 'box' ? placed.box : finding.axis === 'x' ?
      { ...geometry.plot, left: placed.x, right: placed.x } : { ...geometry.plot, top: placed.y, bottom: placed.y };
    result.boxes.push(screenBoxOf(screen, box));
    return result;
  }
  if (!geometry.findingMarks) return result;
  const matches = markMatcher(finding, result.ids);
  for (const mark of geometry.findingMarks(finding)) {
    const b = mark.box, p = geometry.plot;
    const clipped = { left: Math.max(b.left, p.left), top: Math.max(b.top, p.top), right: Math.min(b.right, p.right), bottom: Math.min(b.bottom, p.bottom) };
    if (clipped.left <= clipped.right && clipped.top <= clipped.bottom && matches(mark)) {
      result.boxes.push({ ...screenBoxOf(screen, clipped), ...(mark.round ? { round: true } : {}) });
    }
  }
  return result;
}
