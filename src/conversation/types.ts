/** An immutable result revision. Its address conveys no read permission. */
export interface ConversationRef {
  readonly conversation: string;
  readonly resultId: string;
  /** A nonnegative safe integer, increasing within this result stream. */
  readonly revision: number;
}

export type ConversationIntent = 'trend' | 'compare' | 'matrix' | 'relationship' | 'distribution';
export const chartKinds = ['line', 'bar', 'scatter', 'heatmap', 'histogram'] as const;
export type ConversationChartKind = typeof chartKinds[number];

/** One completed, scoped measurement. The host supplies aligned rows and their meaning. */
export interface ConversationResult extends ConversationRef {
  readonly intent: ConversationIntent;
  readonly title: string;
  readonly subject: string;
  readonly scope: string;
  readonly window: string;
  readonly statistic: string;
  readonly unit: string;
  /** Required for a relationship. Use "unitless" for a dimensionless quantity. */
  readonly xUnit?: string;
  readonly grain: 'observation' | 'aggregate';
  /** In axis order, with the measure last. The histogram takes one raw field. */
  readonly fields: readonly string[];
  readonly rows: readonly Readonly<Record<string, unknown>>[];
  readonly prefer?: ConversationChartKind;
}

/** Save the complete panel as the pin to an exact snapshot for a finding. */
export interface ConversationPanel extends ConversationRef {
  /** Stable across compatible refreshes. */
  readonly id: string;
  /** Opaque identity of the exact measurements, independent of the rendering choice. */
  readonly snapshot: string;
}

/** JSON data scoped to one conversation. Contains no result titles, fields or cells. */
export interface ConversationHead extends ConversationRef {
  /** null records a newer completed delivery with no verifiable chart. */
  readonly id: string | null;
  readonly snapshot: string | null;
}

export interface ConversationState {
  readonly format: 2;
  readonly conversation: string;
  readonly panels: readonly ConversationPanel[];
  readonly dismissed: readonly string[];
  readonly latest: readonly ConversationHead[];
}

/** Supply a fresh authorized lookup. Return undefined for expired or withdrawn results. */
export type ResolveConversationResult = (ref: ConversationRef) => ConversationResult | 'expired' | 'denied' | undefined;

/** Ephemeral. Only the named, measured fields appear in rows. */
export interface ConversationView extends ConversationResult {
  readonly id: string;
  readonly bins?: import('../data/bins.js').Bins['bins'];
  readonly chartKind: ConversationChartKind;
  readonly channels: Readonly<Record<string, string>>;
}
