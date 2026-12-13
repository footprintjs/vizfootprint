import type { DatasetStats, EngineThresholds } from '../chooseEngine.js';
import type { ProfileSourceRef } from '../profile/types.js';
import type { ResolvedEngine } from '../types.js';

/** The host binds a field to an authorized selection in one immutable source. */
export interface MeasureQuery {
  readonly source: ProfileSourceRef;
  readonly selectionRef: string;
  readonly field: string;
  readonly unit: string;
  readonly grain: string;
  /** value reads a single precomputed observation without reaggregating it. */
  readonly statistic: 'value' | 'mean' | 'sum' | 'min' | 'max';
  /** Optional half-open UTC interval in epoch milliseconds. */
  readonly window?: { readonly startMs: number; readonly endMs: number };
}

export interface MeasureReading {
  readonly query: MeasureQuery;
  /** All rows in the selection, including missing values. */
  readonly rows: number;
  readonly known: number;
  readonly value: number | null;
}

export interface MeasureResult extends MeasureReading {
  readonly engine: ResolvedEngine;
}

/** The adapter owns authorization and selection. Only one scalar may cross this boundary. */
export interface MeasureAdapter {
  calculate(query: MeasureQuery, signal?: AbortSignal): MeasureReading | Promise<MeasureReading>;
}

export interface MeasureOptions {
  readonly adapters: Partial<Readonly<Record<ResolvedEngine, MeasureAdapter>>>;
  readonly engine?: 'auto' | ResolvedEngine;
  readonly stats?: DatasetStats;
  readonly thresholds?: EngineThresholds;
  readonly signal?: AbortSignal;
}
