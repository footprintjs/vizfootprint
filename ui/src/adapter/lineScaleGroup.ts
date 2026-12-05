import { frameDomains, type AbsenceDecl, type FrameLayer, type ResolvedChannel, type ViewEncodingDecl } from 'vizfootprint/def';
import type { Row, TableSilence } from 'vizfootprint/data';
import type { ViewQueryResult } from 'vizfootprint/session';
import { lineNumberOf } from '../primitives/lineCell.js';
import { cellsFor, FRAME_ROW_LIMIT, silenceFor, type FrameColumn } from './frame.js';

export interface LineScaleGroup {
  readonly id: string;
  /** Addresses of separate stock line views. Their x fields measure the same quantity. */
  readonly views: readonly string[];
}

/** A fresh identity for one admitted host update. Replace it before any member's input can change. */
export interface LineScaleCut {
  readonly cursor: string | null;
  readonly tableVersions: ReadonlyMap<string, string | null>;
}

export interface LineScaleMember {
  /** The host's captured cut, held from before the window read. */
  readonly cut: LineScaleCut;
  readonly view: Pick<ViewEncodingDecl, 'viewId' | 'chartKind' | 'layers' | 'frame'>;
  readonly table: string;
  readonly encodings: Readonly<Record<string, string>>;
  /** Current column declarations, including trusted schema for a source whose empty window has no projected columns. */
  readonly columns: readonly FrameColumn[];
  readonly absence?: AbsenceDecl | readonly AbsenceDecl[];
  /** The actual, admitted row window used for this view. */
  readonly window: ViewQueryResult;
  /** An explicit host override. A view's ordinary inferred frame is not an override. */
  readonly hostDomain?: readonly [number, number];
  /** Units declared by the host, when known. */
  readonly unit?: string;
}

type LineScaleFrame = { readonly x: Extract<ResolvedChannel, { scale: 'quantitative' }> };
type LineScaleFrames = Readonly<Partial<Record<string, LineScaleFrame>>>;
type LineScaleRefusal =
  | 'invalid-group' | 'missing-member' | 'stale-member' | 'refused-window'
  | 'incomplete-window' | 'unsupported-view' | 'explicit-domain' | 'incompatible-axis'
  | 'row-limit' | 'no-span';

export type LineScaleGroupResult =
  | { readonly ok: true; readonly groupId: string; readonly frames: LineScaleFrames }
  | { readonly ok: false; readonly groupId: string; readonly reason: LineScaleRefusal; readonly viewId?: string; readonly frames: LineScaleFrames };

interface AdmittedMember {
  readonly viewId: string;
  readonly field: string;
  readonly rows: readonly Row[];
  readonly silence: TableSilence;
  readonly zeroGuide: boolean | undefined;
}
const NO_FRAMES: LineScaleFrames = Object.freeze(Object.create(null) as LineScaleFrames);

/**
 * Fold a shared x span from one complete, already authorized render update.
 * Read `current` from the host immediately before this synchronous call, and replace the
 * host's entire group map with the result, including the empty map on refusal.
 */
export function lineScaleGroup(
  group: LineScaleGroup,
  current: LineScaleCut,
  members: ReadonlyMap<string, LineScaleMember>,
): LineScaleGroupResult {
  const refuse = (reason: LineScaleRefusal, viewId?: string): LineScaleGroupResult =>
    ({ ok: false, groupId: group.id, reason, viewId, frames: NO_FRAMES });
  const ids = new Set(group.views);
  if (!group.id || ids.size !== group.views.length || ids.size < 2 || ids.has('')) return refuse('invalid-group');

  const admitted: AdmittedMember[] = [];
  const zeroPolicies = new Set<boolean>();
  const units = new Set<string>();
  let rows = 0;
  for (const viewId of ids) {
    const member = members.get(viewId);
    if (!member) return refuse('missing-member', viewId);
    if (member.cut !== current) return refuse('stale-member', viewId);
    const { view, table, encodings, columns, absence, window, hostDomain, unit } = member;
    if (view.viewId !== viewId || view.chartKind !== 'line' || (view.layers?.length ?? 0) > 0) {
      return refuse('unsupported-view', viewId);
    }
    const axis = view.frame?.x;
    if (hostDomain !== undefined || (axis?.mode !== 'independent' && axis?.bounds !== undefined)) {
      return refuse('explicit-domain', viewId);
    }
    const field = encodings.x;
    if (!field || columns.find(column => column.field === field)?.type !== 'number'
      || axis?.mode === 'independent' || axis?.transform === 'log') {
      return refuse('incompatible-axis', viewId);
    }
    zeroPolicies.add(axis?.zero ?? false);
    if (unit !== undefined) units.add(unit);
    if (zeroPolicies.size > 1 || units.size > 1) return refuse('incompatible-axis', viewId);

    if (!window.ok) return refuse('refused-window', viewId);
    if (window.cursor !== current.cursor || window.version !== current.tableVersions.get(table)) {
      return refuse('stale-member', viewId);
    }
    const silence = silenceFor({ columns: { [table]: columns }, ...(absence === undefined ? {} : { absence: { [table]: absence } }) }, table);
    const state = silence.silenceFor(field)?.state;
    const needed = state === undefined ? [field] : [field, state];
    if (window.start !== 0 || window.rows.length !== window.count || (window.notJudged?.length ?? 0) > 0
      || (window.count > 0 && needed.some(column => !window.columns.includes(column)))) {
      return refuse('incomplete-window', viewId);
    }
    rows += window.rows.length;
    if (rows > FRAME_ROW_LIMIT) return refuse('row-limit', viewId);
    admitted.push({ viewId, field, rows: window.rows, silence, zeroGuide: axis?.zeroGuide });
  }

  // Every admitted member is already quantitative. The common fold can supply only
  // a quantitative span or no span, and receives no declarations that would leave an unfolded entry.
  const x = frameDomains(admitted.map(scaleInput), {
    x: { mode: 'shared', basis: 'rows', guide: 'per-layer', zero: zeroPolicies.has(true) },
  }).x as LineScaleFrame['x'] | undefined;
  if (x === undefined) return refuse('no-span');

  const domain = Object.freeze(x.domain);
  const frames: Record<string, LineScaleFrame> = Object.create(null);
  for (const { viewId, zeroGuide } of admitted) {
    frames[viewId] = Object.freeze({ x: Object.freeze({ ...x, domain, zeroGuide }) });
  }
  return { ok: true, groupId: group.id, frames: Object.freeze(frames) };
}

function scaleInput({ viewId, field, rows, silence }: AdmittedMember): FrameLayer {
  return {
    layerId: viewId, chartKind: 'line',
    channels: { x: { type: 'number', values: cellsFor(rows, field, silence).map(lineNumberOf) } },
  };
}
