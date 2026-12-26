import type { CommitBundle } from 'foottrace';
import type { FoldEntry } from '../branches/types.js';
import type { BringsAnalyses } from '../def/builtin/brought/contract.js';
import type { DashboardDef } from '../def/types.js';
import type { CommitRecord } from '../log/index.js';

/** The two things a page already saves: the definition and the log. Its code may bring kinds of calculation beside them, and those no file can hold. */
export interface SavedSession extends BringsAnalyses {
  /** The definition that the dashboard is built from. */
  readonly def: DashboardDef;
  /** The log: `session.log.records` of an open session, or a saved one, as records or as the text that `serializeLog` wrote. */
  readonly log: readonly CommitRecord[] | string;
  /** The default table of a session that was opened with one of its own. Absent, it is the definition's. */
  readonly defaultTable?: string;
}

/** Which path of the log. */
export interface SessionRecordOptions {
  /**
   * The id of the last step of the path: with an open session, the tip that `session.paths()` gives for a path. Absent, it
   * is the last step of the log. `null` is the start, before any step.
   */
  readonly to?: string | null;
}

/** A column that a calculation made, under `columnKey(table, name)`. */
export interface MadeColumn {
  readonly kind: 'column';
  readonly table: string;
  readonly name: string;
  readonly analysisId: string;
  readonly commitId: string;
}

/** A table whose rows a calculation made, under `tableKey(name)`. */
export interface MadeTable {
  readonly kind: 'table';
  readonly name: string;
  readonly analysisId: string;
  readonly commitId: string;
}

/** What a step puts under a key. */
export type RecordEntry = FoldEntry | MadeColumn | MadeTable;

/** What the definition shows under a key before the first step. No step wrote it, so it names no commit. */
export type StartEntry = RecordEntry extends infer Entry ? (Entry extends RecordEntry ? Omit<Entry, 'commitId'> : never) : never;

/** One path of a session, as foottrace reads a record. */
export interface SessionRecord {
  /** `timeTravel(record)` walks it. Its values are {@link RecordEntry}, and {@link StartEntry} in `initialState`. */
  readonly record: { readonly commitLog: CommitBundle[]; readonly initialState: Record<string, unknown> };
  /** The keys that each step used, by the step's id. Every step has a list, and an empty one where it used none. */
  readonly reads: ReadonlyMap<string, readonly string[]>;
  /** What this record cannot say of a step, in sentences, by the step's id. A step that is not here has nothing open, as far as its log says. */
  readonly unknown: ReadonlyMap<string, readonly string[]>;
  /** The commit that each step is, by the step's id. Who asked, who computed and why is on the commit. */
  readonly commitOf: ReadonlyMap<string, string>;
}

/** Why no record can be made, in words. */
export class SessionRecordError extends Error {
  constructor(why: string, options?: ErrorOptions) {
    super(`vizfootprint record: ${why}`, options);
    this.name = 'SessionRecordError';
  }
}
