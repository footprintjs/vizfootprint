import type { Overview } from 'vizfootprint/session';

/** The dedicated mount and the public snapshot the host used to paint it. */
export interface ChartExportView {
  readonly element: Element;
  readonly viewId: string;
  readonly revision: string;
  readonly overview: Pick<Overview, 'views' | 'time' | 'sources' | 'resources'>;
  /** Host disclosures drawn outside this mount, in their display order. */
  readonly warnings?: readonly string[];
}

export interface ChartExportRecord {
  readonly viewId: string;
  readonly revision: string;
  readonly commit: string | null;
  readonly sources: Readonly<Record<string, string>>;
  readonly resources: Readonly<Record<string, string>>;
  readonly exportedAt: string;
  readonly warnings: readonly string[];
}

function versions(readings: Readonly<Record<string, { readonly version: string }>>) {
  return Object.fromEntries(Object.entries(readings).map(([name, reading]) => [name, reading.version]));
}

export function recordAtPaint(view: ChartExportView): ChartExportRecord {
  const { overview, element, viewId, revision } = view;
  if (!revision || !overview.views.some((entry) => entry.viewId === viewId)) {
    throw new Error('Chart export requires a dashboard revision and a view in the painted overview.');
  }
  const notices = element.querySelectorAll([
    '.vzf-frame-warnings li', '.vzf-excluded-note', '.vzf-undated-note', '.vzf-zero-note',
    '.vzf-outside-note', '.vzf-crowded-note', '.vzf-group-note', '.vzf-draw-note', '[role="tooltip"]',
  ].join(','));
  const warnings = Array.from(notices, (node) => node.textContent!.trim()).filter(Boolean);
  for (const gap of overview.time.notJudged ?? []) warnings.push(`${gap.table}: not judged (${gap.reason})`);
  return { viewId, revision, commit: overview.time.cursor,
    sources: versions(overview.sources), resources: versions(overview.resources ?? {}),
    exportedAt: new Date().toISOString(), warnings: [...warnings, ...(view.warnings ?? [])] };
}
