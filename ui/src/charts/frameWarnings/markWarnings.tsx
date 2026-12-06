import { createContext, useContext, useId, useLayoutEffect, useSyncExternalStore } from 'react';
import { excludedNote, outsideNotes, type OutsideAsk } from '../../primitives/scales.js';
import type { NoteGroup } from './MarginNotes.js';
import type { Publish, Warning } from './reports.js';

interface Owner { layer: string; publish: Publish }
export const WarningLayer = createContext<Owner | null>(null);
const subscribe = () => () => {};
const mounted = () => true;
const server = () => false;

/** A static chart keeps its original warning text until a mounted frame can collect it. */
export const useMountedFrame = () => useSyncExternalStore(subscribe, mounted, server);

function MarkReport({ layer, publish, warnings }: Owner & { warnings: readonly Warning[] }) {
  const id = useId();
  useLayoutEffect(() => { publish(id, { layer, warnings }); });
  useLayoutEffect(() => () => publish(id), [id, publish]);
  return null;
}

/**
 * Plain sentences a layer hands the collection above it: what a layer drawn
 * through its own `mount` reported, or the sentence a failed layer stands
 * replaced by. With no collection (static markup) it adds nothing.
 */
export function LayerWarnings({ texts, forSize }: { readonly texts: readonly string[]; readonly forSize?: boolean }) {
  const owner = useContext(WarningLayer);
  if (!owner || texts.length === 0) return null;
  return <MarkReport {...owner} warnings={texts.map((text) => ({ text, key: text, span: '', ...(forSize ? { forSize: true as const } : {}) }))} />;
}

/** Every notice a mark can give besides its outside-bounds sentences. */
export interface MarkNotes {
  /** How many values a logarithmic axis could not place (`excludedNote`). */
  readonly excluded?: number;
  /** A zero guide refused in words (`zeroGuideNotes`). */
  readonly zero?: readonly string[];
  /** The crowded-marks sentence, with its leading separator (`crowdedMarksNote`). */
  readonly crowded?: string;
  /** What a grouped chart says about its groups: rows that name none, groups past the last dash (`../groups`). */
  readonly groups?: readonly string[];
}

const strip = (words: string) => words.replace(/^ — /, '');

/**
 * A mark's notices go to the warning collection above it. With none (static markup, or a chart used
 * by itself) the chart draws them: `groups` is the one stack, in the order its accessible name reads.
 */
export function useMarkWarnings(axes: readonly OutsideAsk[], notes: MarkNotes = {}) {
  const owner = useContext(WarningLayer);
  const excluded = notes.excluded ?? 0;
  const zero = notes.zero ?? [];
  const crowded = notes.crowded ?? '';
  const grouped = notes.groups ?? [];
  if (!owner) {
    const outside = outsideNotes(axes);
    const groups: NoteGroup[] = [
      { className: 'vzf-excluded-note', notes: excluded > 0 ? [strip(excludedNote(excluded))] : [] },
      { className: 'vzf-zero-note', notes: zero },
      { className: 'vzf-outside-note', notes: outside },
      { className: 'vzf-crowded-note', notes: crowded ? [strip(crowded)] : [] },
      ...(grouped.length === 0 ? [] : [{ className: 'vzf-group-note', notes: grouped }]),
    ];
    return { excluded, zero, outside, crowded, grouped, groups, report: null };
  }

  const plain = (text: string): Warning => ({ text, key: text, span: '' });
  const warnings: Warning[] = [
    ...(excluded > 0 ? [plain(strip(excludedNote(excluded)))] : []),
    ...zero.map(plain),
    ...axes.flatMap(axis => outsideNotes([axis]).map(text => ({ text, key: JSON.stringify([text, axis.given]), span: axis.given!.join(', ') }))),
  ];
  if (crowded) warnings.push({ text: strip(crowded), key: crowded, span: '' });
  warnings.push(...grouped.map(plain));
  return { excluded: 0, zero: [], outside: [], crowded: '', grouped: [] as readonly string[], groups: [], report: warnings.length ? <MarkReport {...owner} warnings={warnings} /> : null };
}
