import type { DataProvider, Engine, DerivedColumnStore, LandedColumns } from '../../data/index.js';
import type { SourceInfo } from '../../source/index.js';
import type { DashboardDef } from '../types.js';
import type { RefreshRecord } from '../refresh.js';
import type { DerivedTableSlots, FilledTableSlots } from './derived.js';
import type { ResourceStore } from './resources.js';

/** Shared references. A refresh must update exactly the tables and journal the dashboard reads. */
export interface Landing {
  readonly def: DashboardDef;
  readonly store: ResourceStore;
  readonly providers: Map<string, DataProvider>;
  readonly engines: Record<string, Engine>;
  readonly sources: Record<string, SourceInfo>;
  readonly journal: RefreshRecord[];
  readonly derived: DerivedColumnStore;
  readonly derivedTables: DerivedTableSlots;
  readonly filled: FilledTableSlots;
  readonly landedColumns: LandedColumns;
}
