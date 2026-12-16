import { createContext, useContext, useId, useSyncExternalStore } from 'react';
import { excludedNote, noValueNote, outsideNotes, undatedNote, type OutsideAsk } from '../../primitives/scales.js';
import { noteLinesRoom, type NoteGroup } from './MarginNotes.js';
import type { Publish, Warning } from './reports.js';
import { useIsomorphicLayoutEffect } from '../../primitives/useIsomorphicLayoutEffect.js';

interface Owner { layer: string; publish: Publish }
export const WarningLayer = createContext<Owner | null>(null);
const subscribe = () => () => {};
const mounted = () => true;
const server = () => false;

/** A static chart keeps its original warning text until a mounted frame can collect it. */
export const useMountedFrame = () => useSyncExternalStore(subscribe, mounted, server);

function MarkReport({ layer, publish, warnings }: Owner & { warnings: readonly Warning[] }) {
  const id = useId();
  useIsomorphicLayoutEffect(() => { publish(id, { layer, warnings }); });
  useIsomorphicLayoutEffect(() => () => publish(id), [id, publish]);
  return null;
}

/**
 * Plain sentences a layer hands the collection above it: what a layer drawn
 * through its own `mount` reported, or the sentence a failed layer stands
 * replaced by. With no collection (static markup) it adds nothing.
 */
export function LayerWarnings({ texts }: { readonly texts: readonly string[] }) {
  const owner = useContext(WarningLayer);
  if (!owner || texts.length === 0) return null;
  return <MarkReport {...owner} warnings={texts.map((text) => ({ text, key: text, span: '' }))} />;
}

/** Every notice a mark can give besides its outside-bounds sentences. */
export interface MarkNotes {
  /** How many values a logarithmic axis could not place (`excludedNote`). */
  readonly excluded?: number;
  /** How many values a date axis could not place, because their text names no moment (`undatedNote`). */
  readonly undated?: number;
  /** How many points an axis could not place, because their cell is missing (`noValueNote`) — never counted as undated. */
  readonly noValue?: number;
  /**
   * The rows that draw nothing because a cell has no value or holds one the axis cannot place as a number:
   * ONE sentence in the doors' words (`undrawnWords`, "2 rows draw nothing: …"), without a leading separator.
   */
  readonly undrawn?: string;
  /** A zero guide refused in words (`zeroGuideNotes`). */
  readonly zero?: readonly string[];
  /** The crowded-marks sentence, with its leading separator (`crowdedMarksNote`). */
  readonly crowded?: string;
  /** What a grouped chart says about its groups: rows that name none, groups past the last dash (`../groups`). */
  readonly groups?: readonly string[];
  /** What a draw that stopped short says: it failed or was cancelled, and at how many marks (`../markLayers`). */
  readonly draw?: readonly string[];
}

/**
 * One axis's outside-bounds sentences, kept per ask: a chart that hands the same ask on its next render
 * (it keeps its asks per data, `useMemo`) has its values counted once, not on every hover.
 */
const counted = new WeakMap<OutsideAsk, readonly string[]>();
function outsideOf(axis: OutsideAsk): readonly string[] {
  let notes = counted.get(axis);
  if (notes === undefined) counted.set(axis, (notes = outsideNotes([axis])));
  return notes;
}

const strip = (words: string) => words.replace(/^ — /, '');

/** A chart's notices at a size: the room their lines take in its top margin, and the entries they add to the collection above it. */
export interface NoteLines {
  readonly room: number;
  readonly entries: number;
}

/**
 * A mark's notices go to the warning collection above it. With none (static markup, or a chart used
 * by itself) the chart draws them: `groups` is the one stack, in the order its accessible name reads.
 */
export function useMarkWarnings(axes: readonly OutsideAsk[], notes: MarkNotes = {}) {
  const owner = useContext(WarningLayer);
  /**
   * The same notices as they would be at another size (a crowded-marks sentence comes and goes with the
   * slots' width): the room their lines take in the chart's own top margin, and the entries they add to
   * the collection above it. With a collection the lines are entries and take no margin; without one the
   * chart draws them (`noteRoom`). Asked by the room check (`../refusal/plotRoom.ts`), so the size it
   * names is laid out with the notices that size has.
   */
  const linesAt = (at: MarkNotes): NoteLines => {
    const lines = ((at.excluded ?? 0) > 0 ? 1 : 0) + ((at.undated ?? 0) > 0 ? 1 : 0) + ((at.noValue ?? 0) > 0 ? 1 : 0) + (at.undrawn ? 1 : 0) + (at.zero ?? []).length + axes.flatMap(outsideOf).length + (at.crowded ? 1 : 0) + (at.groups ?? []).length + (at.draw ?? []).length;
    return owner ? { room: 0, entries: lines } : { room: noteLinesRoom(lines), entries: 0 };
  };
  const excluded = notes.excluded ?? 0;
  const undated = notes.undated ?? 0;
  const noValue = notes.noValue ?? 0;
  const undrawn = notes.undrawn ?? '';
  // what the x axis could not place: missing cells first (the doors' order, `noValue` before `notANumber`), then
  // undatable ones; then the rows whose cells draw nothing, in the doors' own sentence
  const unplaced = [noValueNote(noValue), undatedNote(undated)].filter((words) => words !== '').map(strip).concat(undrawn === '' ? [] : [undrawn]);
  const zero = notes.zero ?? [];
  const crowded = notes.crowded ?? '';
  const grouped = notes.groups ?? [];
  const draw = notes.draw ?? [];
  if (!owner) {
    const outside = axes.flatMap(outsideOf);
    const groups: NoteGroup[] = [
      { className: 'vzf-excluded-note', notes: excluded > 0 ? [strip(excludedNote(excluded))] : [] },
      ...(unplaced.length === 0 ? [] : [{ className: 'vzf-undated-note', notes: unplaced }]),
      { className: 'vzf-zero-note', notes: zero },
      { className: 'vzf-outside-note', notes: outside },
      { className: 'vzf-crowded-note', notes: crowded ? [strip(crowded)] : [] },
      ...(grouped.length === 0 ? [] : [{ className: 'vzf-group-note', notes: grouped }]),
      ...(draw.length === 0 ? [] : [{ className: 'vzf-draw-note', notes: draw }]),
    ];
    return { hasOutside: outside.length > 0, excluded, undated, noValue, undrawn, zero, outside, crowded, grouped, draw, groups, report: null, linesAt };
  }

  const plain = (text: string): Warning => ({ text, key: text, span: '' });
  const warnings: Warning[] = [
    ...(excluded > 0 ? [plain(strip(excludedNote(excluded)))] : []),
    ...unplaced.map(plain),
    ...zero.map(plain),
    ...axes.flatMap(axis => outsideOf(axis).map(text => ({ text, key: JSON.stringify([text, axis.given]), span: axis.given!.join(', ') }))),
  ];
  if (crowded) warnings.push({ text: strip(crowded), key: crowded, span: '' });
  warnings.push(...grouped.map(plain), ...draw.map(plain));
  return { hasOutside: axes.some(axis => outsideOf(axis).length > 0), excluded: 0, undated: 0, noValue: 0, undrawn: '', zero: [], outside: [], crowded: '', grouped: [] as readonly string[], draw: [] as readonly string[], groups: [], report: warnings.length ? <MarkReport {...owner} warnings={warnings} /> : null, linesAt };
}
