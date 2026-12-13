import type { ChartEmission } from 'vizfootprint/selection';
import type { SelfSelectedSet } from '../../contract/selection.js';
import type { RenderSelection } from '../../contract/types.js';
import type { HorizontalBrushOptions } from '../../primitives/brush.js';
import { inForceOn, finiteBound, type InForce } from '../../primitives/rangeInForce.js';
import { valueOnScale, type BrushKeyOptions } from '../../primitives/brushKeys.js';
import { matchEmission, clickEmission } from '../../primitives/pointSelect.js';
import { slotValues, slotPress, noSlotValuesNote, type SlotRow } from '../../primitives/slotValues.js';
import { announce } from '../../primitives/announce.js';
import {
  pointerValue, epochOf, dateOfEpoch, slotsCovered, slotAt, noSlotsCoveredNote,
  valuesCovered, noValuesCoveredNote, type LinearScale, type ScaleKind,
} from '../../primitives/scales.js';
import type { XPosition, XKind } from './geometry.js';

interface LineBrush {
  readonly x: LinearScale;
  readonly xKind?: ScaleKind;
  readonly kind: XKind;
  readonly positions: readonly XPosition[];
  readonly band?: readonly string[];
  readonly slot: number;
  readonly slotRows: readonly SlotRow[];
  readonly width: number;
  readonly height: number;
  readonly top: number;
  readonly pad: { readonly l: number; readonly r: number; readonly b: number };
  readonly dateField: string;
  readonly xLabel: string;
  readonly formatDate: (iso: string) => string;
  readonly titleOf: (field: string) => string;
  readonly xSelection?: RenderSelection;
  readonly set: SelfSelectedSet;
  readonly onEmit?: HorizontalBrushOptions['onEmit'];
  readonly onMarkTap?: HorizontalBrushOptions['onMarkTap'];
}

/** Pointer and key gestures use the same positions and inverse scale as the drawn line. */
export function lineBrush({
  x, xKind, kind, positions, band, slot, slotRows, width, height, top, pad,
  dateField, xLabel, formatDate, titleOf, xSelection, set, onEmit, onMarkTap,
}: LineBrush): { inForce: InForce; options: HorizontalBrushOptions } {
  // Keep the exact inverse, including the endpoints. Empty ranges have no clause.
  const numericSpan = (loPx: number, hiPx: number): [number, number] | null => {
    // the value under each end, as it is; a pointer held at an edge of the plot is the axis's own end,
    // exactly (`pointerValue`): the edge pixel's inverse can miss it in the last bit, and with it the
    // highest point of a drag across everything
    const lo = pointerValue(x, loPx);
    const hi = pointerValue(x, hiPx);
    if (valuesCovered(positions.map((d) => d.at), lo, hi).length === 0) {
      announce(noValuesCoveredNote());
      return null;
    }
    return [lo, hi];
  };

  /** The distinct data date NEAREST an epoch (positions are chronological on a run, monotone in their argument). */
  const snapToDate = (epoch: number): XPosition | null => {
    if (positions.length === 0) return null;
    let best = positions[0]!;
    for (const d of positions) {
      if (Math.abs(d.at - epoch) < Math.abs(best.at - epoch)) best = d;
    }
    return best;
  };

  // A drag across slots matches their actual cells, in band order and with the current polarity.
  const selectSlots = (names: readonly string[], loPx: number, hiPx: number): ChartEmission | null => {
    const covered = slotsCovered(pad.l, width - pad.r, names.length, loPx, hiPx);
    if (covered.length === 0) {
      announce(noSlotsCoveredNote());
      return null;
    }
    // A slot name can be a numeric label even when the backing cell is a number.
    const values = slotValues(covered.map((at) => names[at]!), slotRows);
    if (values.length === 0) {
      announce(noSlotValuesNote());
      return null;
    }
    return matchEmission(dateField, values, set.exclude);
  };

  // A single tap toggles one unambiguous cell, exactly as in a bar on the same band.
  const tapSlot = (names: readonly string[], px: number): void => {
    const at = slotAt(pad.l, width - pad.r, names.length, px);
    // An empty band has no tap target.
    if (at < 0) return;
    // Refuse to guess when the label stands for several values.
    const pressed = slotPress(names[at]!, slotRows);
    if ('note' in pressed) {
      announce(pressed.note);
      return;
    }
    onEmit?.(clickEmission(dateField, pressed.value, set));
  };

  // Bands show the current match as outlines. Runs show an interval on the x scale.
  const inForce: InForce = band !== undefined ? { notes: [] } : inForceOn(xSelection, { x: {
    scale: x, kind: xKind, field: dateField, label: xLabel,
    read: (b) => (kind === 'numbers' ? finiteBound(b) : typeof b === 'string' ? epochOf(b) : null),
    // a date the axis cannot read is said as it was recorded: a caller's date formatter is never handed a non-date,
    // and never the words the range adds to an end (the owner of range words adds those after the formatter's)
    format: (b) => (kind === 'dates' && typeof b === 'string' && epochOf(b) !== null ? formatDate(b) : String(b)),
  } }, titleOf);
  // A key steps between slots or dates, or along the continuous numeric scale.
  const across = { label: xLabel, crossStart: top, crossSpan: height - top - pad.b };
  const keyAxis: BrushKeyOptions = band !== undefined
    ? {
        ...across,
        stops: Array.from({ length: band.length + 1 }, (_, at) => pad.l + at * slot),
        valueAt: (px) => {
          const at = Math.max(0, slotAt(pad.l, width - pad.r, band.length, px));
          return { now: at, text: band[at] ?? '' };
        },
      }
    : kind === 'numbers'
      ? { ...across, valueAt: valueOnScale(x, xKind), say: (b) => ({ now: b as number, text: String(b) }) }
      : {
          ...across,
          stops: positions.map((p) => x(p.at)),
          valueAt: (px) => {
            const epoch = x.invert(px);
            const near = snapToDate(epoch);
            return near === null
              ? { now: epoch, text: '', bound: dateOfEpoch(Math.round(epoch)) }
              : { now: near.at, text: formatDate(near.key), bound: near.key };
          },
          say: (b) => ({ now: epochOf(b as string)!, text: formatDate(b as string) }),
        };
  const options: HorizontalBrushOptions = {
    held: inForce.held?.x ?? null,
    ...(onEmit === undefined ? {} : { keys: keyAxis }),
    onMarkTap,
    plotLeft: pad.l,
    plotRight: width - pad.r,
    width,
    field: dateField,
    snap: kind === 'numbers' ? numericSpan : (loPx, hiPx) => {
      const lo = snapToDate(x.invert(loPx));
      const hi = snapToDate(x.invert(hiPx));
      // no dated rows at all — nothing to snap to; never fabricate an interval
      if (lo === null || hi === null) return null;
      // ISO strings on the interval rail: src/selection/emission.ts's ChartEmission tuple is
      // typed numerically (predates date intervals); src/data's IntervalClause
      // types + evaluates [string, string] — the documented cast, nowhere else.
      return [lo.key, hi.key] as unknown as [number, number];
    },
    // Runs retain the default tap-to-clear. Only a band maps a tap to a slot.
    ...(band === undefined ? {} : {
      select: (loPx: number, hiPx: number) => selectSlots(band, loPx, hiPx),
      onTap: (px: number): void => tapSlot(band, px),
    }),
    onEmit,
  };
  return { inForce, options };
}
