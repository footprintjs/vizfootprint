import { createContext, useContext, useId, useLayoutEffect, useSyncExternalStore } from 'react';
import type { Publish } from './reports.js';

interface Owner { layer: string; publish: Publish }
export const WarningLayer = createContext<Owner | null>(null);
const subscribe = () => () => {};
const mounted = () => true;
const server = () => false;

/** A static chart keeps its original warning text until a mounted frame can collect it. */
export const useMountedFrame = () => useSyncExternalStore(subscribe, mounted, server);

function MarkReport({ layer, publish, words }: Owner & { words: readonly string[] }) {
  const id = useId();
  useLayoutEffect(() => { publish(id, { layer, words }); });
  useLayoutEffect(() => () => publish(id), [id, publish]);
  return null;
}

export function useMarkWarnings(outside: readonly string[], crowded = '') {
  const owner = useContext(WarningLayer);
  if (!owner) return { outside, crowded, report: null };
  const words = crowded ? [...outside, crowded.replace(/^ — /, '')] : outside;
  return { outside: [], crowded: '', report: words.length ? <MarkReport {...owner} words={words} /> : null };
}
