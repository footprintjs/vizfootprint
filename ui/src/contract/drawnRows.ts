import { createContext, useContext, useLayoutEffect } from 'react';

/** The two coordinates and titles supplied by a completed ordinary scatter. */
export interface DrawnRows {
  readonly columns: readonly [string, string];
  readonly coordinates: ReadonlyArray<readonly [number, number]>;
}
type Read = () => DrawnRows | undefined;
type Report = (read: Read) => void;
const pending = new WeakMap<Element, Report>();
export const DrawnRowsContext = createContext<Report | undefined>(undefined);

export function rowReporter(mount: Element) { return pending.get(mount); }

/** Only the view updating this mount can supply its projection for this synchronous paint. */
export function observeDrawnRows<T>(mount: Element, report: Report, update: () => T): T {
  pending.set(mount, report);
  try { return update(); } finally { pending.delete(mount); }
}

/** The render may be discarded. Only its committed effect can offer rows. */
export function useDrawnRows(read: Read): void {
  const report = useContext(DrawnRowsContext);
  useLayoutEffect(() => { report?.(read); }, [report, read]);
}
