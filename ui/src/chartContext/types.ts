import type { RenderSelection } from '../contract/types.js';

/** One effective channel of the picture. A measure can be derived and have no source field. */
export interface ChartChannel {
  readonly field?: string | undefined;
  readonly label?: string | undefined;
  readonly unit?: string | undefined;
  readonly scale?: string | undefined;
  readonly domain?: readonly (string | number)[] | undefined;
}

interface ColumnTitle {
  readonly field: string;
  readonly unit?: string;
}

export type ChartKind = 'bar' | 'line' | 'scatter' | 'histogram' | 'heatmap' | 'boxplot' | 'table' | 'network' | 'map' | 'frame';

/** Inputs taken from the same render decisions as the marks, never from an independent data query. */
export interface ChartDescriptionInput {
  readonly partial?: true;
  readonly viewId: string;
  readonly kind: ChartKind;
  readonly title?: string | undefined;
  readonly channels: Readonly<Record<string, ChartChannel | undefined>>;
  readonly marks?: number | undefined;
  readonly omitted?: number | undefined;
  readonly unavailable?: string | undefined;
  readonly actions?: readonly string[] | undefined;
  readonly selection?: RenderSelection | undefined;
  readonly hover?: { readonly hovered: ReadonlySet<string> | null; readonly partly?: ReadonlySet<string> } | undefined;
  readonly details?: Readonly<Record<string, string | number | boolean | undefined>> | undefined;
  readonly outline?: { readonly values: readonly unknown[]; readonly exclude: boolean } | undefined;
  readonly columns?: readonly ColumnTitle[] | undefined;
  readonly fieldLabels?: readonly ColumnTitle[] | undefined;
}

export interface ChartSelection {
  readonly source: string;
  readonly effect: 'self' | 'filter' | 'highlight' | 'navigate' | 'mirror' | 'not-applied';
  readonly kind: string;
  readonly field: string;
  readonly fields?: readonly [string, string];
  readonly value?: unknown;
}
/** One committed scatter panel. Addresses are local to this grid and read scope. */
export interface FacetPanelDescription {
  readonly id: string;
  readonly label?: string;
  readonly rows: number;
  readonly marks?: number;
  readonly omitted?: number;
  readonly actions?: readonly string[];
  readonly domains?: Readonly<Partial<Record<'x' | 'y', ChartChannel['domain']>>>;
  readonly unavailable?: string;
  readonly partial?: true;
}

/** A bounded set of panels sharing one view, one selection and one context slot. */
export interface FacetDescription {
  readonly membership: 'complete' | 'observed';
  readonly scales: Readonly<Record<'x' | 'y', 'shared' | 'independent'>>;
  readonly panels: readonly FacetPanelDescription[];
}

export interface ChartDescription extends Omit<ChartDescriptionInput, 'fieldLabels' | 'columns' | 'hover' | 'selection'> {
  /** A grid without a usable picture reports null. An ordinary chart omits this field. */
  readonly facets?: FacetDescription | null;
  readonly selections: readonly ChartSelection[];
  readonly resolve?: 'union' | 'intersect';
  /** Row identifiers carried by the hover port. Neither count is a count of marks. */
  readonly hovered?: number;
  readonly partlyHovered?: number;
  readonly hoveredKeys?: readonly string[];
  /** One or more fields were over the local bound. Never treat this summary as exhaustive. */
  readonly partial?: true;
}

export interface DashboardSnapshot {
  readonly revision: number;
  readonly charts: readonly ChartDescription[];
  readonly omittedCharts: number;
  readonly cursor?: string | number | null;
  readonly dataVersion?: string | number;
}

export interface DashboardContextOptions {
  /** Set false to omit transient pointer counts and keys from the committed picture. */
  readonly includeHover?: boolean;
  /** Count hovers without publishing row identifiers unless explicitly permitted. */
  readonly hoverKeys?: boolean;
  /** Withhold domains, literal selections and outlines. Labels and field metadata are still readable. */
  readonly includeValues?: boolean;
  /** Host metadata for derived measures. It may fill a missing field but cannot replace a bound field. */
  readonly metadata?: Readonly<Record<string, {
    readonly title?: string;
    readonly channels?: Readonly<Record<string, { readonly label?: string; readonly unit?: string; readonly field?: string }>>;
  }>>;
}
