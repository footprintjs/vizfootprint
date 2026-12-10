import type { Overview } from 'vizfootprint/session';

/** Host-supplied provenance for the frame in this update. */
export interface ChartProvenance {
  readonly viewId: string;
  readonly revision: string;
  readonly overview: Pick<Overview, 'views' | 'time' | 'sources' | 'resources'>;
  /** Host disclosures drawn outside this mount, in their display order. */
  readonly warnings?: readonly string[];
}

export interface ChartExportRecord {
  readonly provenanceSource: 'host';
  readonly viewId: string;
  readonly revision: string;
  readonly commit: string | null;
  readonly sources: Readonly<Record<string, string>>;
  readonly resources: Readonly<Record<string, string>>;
  readonly exportedAt: string;
  readonly warnings: readonly string[];
}

// Copy primitive values at admission so later export cannot call back into a host object.
function text(value: unknown): string {
  if (typeof value !== 'string') throw new Error('Chart provenance requires text values.');
  return value;
}

function versions(readings: Readonly<Record<string, { readonly version: string }>>) {
  return Object.fromEntries(Object.entries(readings).map(([name, reading]) => [name, text(reading.version)]));
}

export function hostBasis(viewId: string, view: ChartProvenance): Omit<ChartExportRecord, 'exportedAt'> {
  const { overview } = view;
  const revision = text(view.revision);
  if (view.viewId !== viewId || !revision || !overview.views.some((entry) => entry.viewId === viewId)) {
    throw new Error('Chart export requires a dashboard revision and a view in the painted overview.');
  }
  const warnings: string[] = [];
  for (const gap of overview.time.notJudged ?? []) warnings.push(`${gap.table}: not judged (${gap.reason})`);
  const cursor = overview.time.cursor;
  return { provenanceSource: 'host', viewId, revision, commit: cursor === null ? null : text(cursor),
    sources: versions(overview.sources), resources: versions(overview.resources ?? {}),
    warnings: [...warnings, ...Array.from(view.warnings ?? [], text)] };
}
