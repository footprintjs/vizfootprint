import type { RenderSelection } from '../contract/types.js';

import type { ChartFields } from './snapshot.js';
export type {
  ChartChannel, ChartKind, ChartDescription, ChartSelection, FacetDescription,
  FacetPanelDescription, DashboardSnapshot,
} from './snapshot.js';

interface ColumnTitle {
  readonly field: string;
  readonly unit?: string;
}

/** Inputs taken from the same render decisions as the marks, never from an independent data query. */
export interface ChartDescriptionInput extends ChartFields {
  readonly selection?: RenderSelection | undefined;
  readonly hover?: { readonly hovered: ReadonlySet<string> | null; readonly partly?: ReadonlySet<string> } | undefined;
  readonly columns?: readonly ColumnTitle[] | undefined;
  /** A count derived from rows has no measurement unit, even when the source column has one. */
  readonly unitlessY?: boolean;
  readonly fieldLabels?: readonly ColumnTitle[] | undefined;
}

export interface DashboardContextOptions {
  /** Set false to omit transient pointer counts and keys from the committed picture. */
  readonly includeHover?: boolean;
  /** Count hovers without publishing row identifiers unless explicitly permitted. */
  readonly hoverKeys?: boolean;
  /** Withhold domains, literal selections, outlines and custom details. Labels and field metadata are still readable. */
  readonly includeValues?: boolean;
  /** Host metadata for derived measures. It may fill a missing field but cannot replace a bound field. */
  readonly metadata?: Readonly<Record<string, {
    readonly title?: string;
    readonly channels?: Readonly<Record<string, { readonly label?: string; readonly unit?: string; readonly field?: string }>>;
  }>>;
}
