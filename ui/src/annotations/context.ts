import { createContext, useContext, useLayoutEffect, useRef } from 'react';
import { unplaced, type FindingReader } from './geometry.js';

export const FindingLayer = createContext<string | undefined>(undefined);
export const FindingNotes = createContext<readonly string[]>([]);
export interface GeometryReaders extends Set<FindingReader> { changed?: () => void }
export const FindingReaders = createContext<GeometryReaders | undefined>(undefined);

/** Keep the last committed geometry of every chart in a frame, including each facet. */
export function useFindingReader(read: FindingReader): void {
  const readers = useContext(FindingReaders);
  const layer = useContext(FindingLayer);
  const latest = useRef(read);
  useLayoutEffect(() => { latest.current = read; readers?.changed?.(); });
  useLayoutEffect(() => {
    if (!readers) return;
    const fromCommit: FindingReader = finding => finding.layerId !== undefined && finding.layerId !== layer ? unplaced() : latest.current(finding);
    readers.add(fromCommit);
    return () => { readers.delete(fromCommit); };
  }, [readers, layer]);
}
