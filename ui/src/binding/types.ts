import type { ChartDescriptionInput } from '../chartContext/types.js';
import type { MarkFrame } from '../contract/locate.js';

/** A committed render can never choose another mount's address. */
export type BoundDescription = Omit<ChartDescriptionInput, 'viewId'>;

/** The adapter owns rendering. Only completed renders may become evidence. */
export interface ContextSink {
  commit(description: BoundDescription, read?: () => MarkFrame | undefined): void;
  /** Withhold this view during asynchronous updates and failed renders. */
  invalidate(): void;
  /** End this mount, including when the renderer destroys its chart. */
  dispose(): void;
}

/** Connect once per mount and return the adapter's teardown. */
export type ChartContextAdapter = (sink: ContextSink) => () => void;
