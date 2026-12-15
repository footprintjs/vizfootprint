import type { ReactNode } from 'react';

/** A durable address. No mark IDs, display text, row data or grants in the address. */
export interface WorkspaceCitation {
  readonly sheetId: string;
  readonly revision: string;
  readonly sourceVersion: string;
  readonly commitId: string;
  readonly chartId: string;
}

export interface WorkspaceSlide {
  readonly id: string;
  /** A combined finding. Hidden if any of its figures cannot be verified. */
  readonly text: string;
  readonly citations: readonly WorkspaceCitation[];
}

/** A host-approved, detached snapshot at the requested commit. */
export interface WorkspaceFigure {
  readonly citation: WorkspaceCitation;
  readonly label: string;
  /** Words for this finding only, highlighted independently of other findings. */
  readonly phrase: string;
  readonly filters: string;
  /** Use canonical, unambiguous periods, measures (including aggregation) and units. */
  readonly period: string;
  readonly measure: string;
  readonly unit: string;
  readonly value: number;
  /** Invalidate on revocation, sign-out or source replacement, or promptly rerender. */
  readonly signal?: AbortSignal;
  /** Draw the saved chart, emphasizing the cited marks only when requested. */
  render(highlighted: boolean): ReactNode;
}

export type ResolveFigure = (citation: WorkspaceCitation) => WorkspaceFigure | undefined;

const fields = ['sheetId', 'revision', 'sourceVersion', 'commitId', 'chartId'] as const;
const present = (value: string) => typeof value === 'string' && value.trim().length > 0;

export function pinCitation({ sheetId, revision, sourceVersion, commitId, chartId }: WorkspaceCitation): WorkspaceCitation {
  const pin = { sheetId, revision, sourceVersion, commitId, chartId };
  if (!fields.every(field => present(pin[field]))) throw new Error('A saved figure needs a complete citation.');
  return Object.freeze(pin);
}

/** A failed lookup affects this citation alone. Never substitute live rows. */
export function verifyFigure(saved: WorkspaceCitation, resolve: ResolveFigure): WorkspaceFigure | undefined {
  try {
    const pin = pinCitation(saved);
    const held = resolve(pin);
    if (!held) return;
    const { signal, citation } = held;
    if (signal?.aborted || !fields.every(field => citation[field] === pin[field])) return;
    const { label, phrase, filters, period, measure, unit, value } = held;
    if (typeof filters !== 'string' || !Number.isFinite(value) || ![label, phrase, period, measure, unit].every(present)) return;
    return { citation: pin, signal, label, phrase, filters, period, measure, unit, value, render: held.render.bind(held) };
  } catch {
    return;
  }
}

/** Create an immutable report draft from new or restored entries. The
 * caller owns persistence of the authorized measurements behind each pin. */
export function appendFinding(slides: readonly WorkspaceSlide[], finding: WorkspaceSlide): readonly WorkspaceSlide[] {
  const ids = new Set<string>();
  return Object.freeze([...slides, finding].map(({ id, text, citations }) => {
    if (!present(id) || ids.has(id) || !present(text) || !Array.isArray(citations) || citations.length === 0) {
      throw new Error('Each finding needs a unique ID, text and at least one chart citation.');
    }
    ids.add(id);
    return Object.freeze({ id, text, citations: Object.freeze(Array.from(citations, pinCitation)) });
  }));
}
