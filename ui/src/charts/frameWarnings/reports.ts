import { useCallback, useState } from 'react';

/**
 * A sentence a mark hands the collection. `forSize` marks a refusal that goes once the view is given the
 * size it names (`../refusal/plotRoom.ts`): the layout counts the entries the view keeps when the chart
 * draws, so the size it names is the size that draws (`../refusal/viewRoom.tsx`).
 */
export interface Warning { readonly text: string; readonly key: string; readonly span: string; readonly forSize?: true }

/** One entry of the collection: a sentence and the layers that reported it. */
export interface Note { readonly key: string; readonly text: string; readonly layers: ReadonlySet<string>; readonly forSize?: true }

interface Report {
  readonly layer: string;
  readonly warnings: readonly Warning[];
}
type Reports = ReadonlyMap<string, Report>;
export type Publish = (source: string, report?: Report) => void;

export function useWarningReports() {
  const [reports, setReports] = useState<Reports>(() => new Map());
  const publish: Publish = useCallback((source, report) => {
    setReports(previous => {
      const old = previous.get(source);
      if (old && report && old.layer === report.layer && old.warnings.length === report.warnings.length &&
        old.warnings.every((warning, index) => warning.key === report.warnings[index]!.key)) return previous;

      const next = new Map(previous);
      if (report) next.set(source, report);
      else next.delete(source);
      return next;
    });
  }, []);
  return { reports, publish };
}

/**
 * Group by the original bounds and sentence in layer order. Normalized axes can share a sentence.
 * `own` are the frame's own sentences (a zero guide it was asked for on its merged axis): they belong
 * to no layer, so they come first and name none.
 */
export function warningsInOrder(layers: readonly { layerId: string }[], reports: Reports, own: readonly string[] = []): Note[] {
  const byLayer = new Map<string, Warning[]>();
  for (const { layer, warnings } of reports.values()) {
    const list = byLayer.get(layer);
    if (list) list.push(...warnings);
    else byLayer.set(layer, [...warnings]);
  }
  const groups = new Map<string, { warning: Warning; layers: Set<string> }>();
  const seenText = new Set<string>();
  const ambiguous = new Set<string>();
  for (const { layerId } of layers) {
    for (const warning of byLayer.get(layerId) ?? []) {
      const group = groups.get(warning.key);
      if (group) group.layers.add(layerId);
      else {
        groups.set(warning.key, { warning, layers: new Set([layerId]) });
        if (seenText.has(warning.text)) ambiguous.add(warning.text);
        seenText.add(warning.text);
      }
    }
  }
  const frame: Note[] = own.map(text => ({ key: `frame:${text}`, text, layers: new Set<string>() }));
  return [...frame, ...Array.from(groups.values(), ({ warning, layers }) => ({
    key: warning.key, layers, ...(warning.forSize ? { forSize: true as const } : {}),
    text: ambiguous.has(warning.text) ? `${warning.text} (given [${warning.span}])` : warning.text,
  }))];
}
