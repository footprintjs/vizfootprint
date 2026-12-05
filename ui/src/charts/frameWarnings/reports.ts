import { useCallback, useState } from 'react';

interface Report {
  readonly layer: string;
  readonly words: readonly string[];
}
type Reports = ReadonlyMap<string, Report>;
export type Publish = (source: string, report?: Report) => void;

export function useWarningReports() {
  const [reports, setReports] = useState<Reports>(() => new Map());
  const publish: Publish = useCallback((source, report) => {
    setReports(previous => {
      const old = previous.get(source);
      if (old && report && old.layer === report.layer && old.words.length === report.words.length &&
        old.words.every((word, index) => word === report.words[index])) return previous;

      const next = new Map(previous);
      if (report) next.set(source, report);
      else next.delete(source);
      return next;
    });
  }, []);
  return { reports, publish };
}

/** Keep the mark's units and scope intact. A repeated sentence names each contributor once. */
export function warningsInOrder(layers: readonly { layerId: string }[], reports: Reports) {
  const byLayer = new Map<string, string[]>();
  for (const { layer, words } of reports.values()) {
    const list = byLayer.get(layer);
    if (list) list.push(...words);
    else byLayer.set(layer, [...words]);
  }
  const contributors = new Map<string, Set<string>>();
  for (const { layerId } of layers) {
    for (const word of byLayer.get(layerId) ?? []) {
      const ids = contributors.get(word);
      if (ids) ids.add(layerId);
      else contributors.set(word, new Set([layerId]));
    }
  }
  return contributors;
}
