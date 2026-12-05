import { createContext, useContext, useId, useLayoutEffect, useSyncExternalStore } from 'react';
import { outsideNotes, type OutsideAsk } from '../../primitives/scales.js';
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

export function useMarkWarnings(axes: readonly OutsideAsk[], crowded = '') {
  const owner = useContext(WarningLayer);
  if (!owner) return { outside: outsideNotes(axes), crowded, report: null };

  const warnings: Warning[] = axes.flatMap(axis => outsideNotes([axis]).map(text => ({
    text, key: JSON.stringify([text, axis.given]), span: axis.given!.join(', '),
  })));
  if (crowded) warnings.push({ text: crowded.replace(/^ — /, ''), key: crowded, span: '' });
  return { outside: [], crowded: '', report: warnings.length ? <MarkReport {...owner} warnings={warnings} /> : null };
}
