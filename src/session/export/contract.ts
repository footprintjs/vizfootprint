import type { Row, SortSpec } from '../../data/index.js';
import type { ReachingClause } from '../types.js';
import type { ExportFormat } from './tabular.js';

/**
 * The structural shape the walk needs from one window — satisfied by
 * `ViewQueryResult`'s `ok: true` arm, and by any mirror of it a host builds.
 *
 * `clauses` is OPTIONAL because a mirror over a door (the `vizfootprint/ui`
 * sheet port speaking to an HTTP endpoint) may not carry them. The receipt then
 * says the clauses were empty — which is the honest reading of "this window did
 * not tell me", since a receipt names what it KNOWS.
 */
export interface ExportWindow {
  readonly ok: true;
  readonly columns: readonly string[];
  readonly rows: readonly Row[];
  readonly rowIds: readonly string[];
  readonly positional: boolean;
  readonly key?: string;
  readonly count: number;
  readonly start: number;
  readonly version: string | null;
  readonly cursor: string | null;
  readonly clauses?: readonly ReachingClause[];
}

/**
 * The words the WALK itself mints, when the door refused nothing but the walk
 * cannot make one file: three about the pages, one about its own options and
 * one about the door's count. A door's own code (`ViewQueryRefusal` over
 * a session, `unreachable` over the sheet's HTTP port) rides through unchanged
 * beside them, which is why `reason` stays a `string` — this union names what
 * THIS file can be the author of.
 */
export type ExportWalkRefusal =
  /** A version, a cursor, the projection or the count changed between pages: two shapes never share a file. */
  | 'moved'
  /** A 3.x version cannot establish continuity between the pages. */
  | 'not-judged'
  /** A page answered no rows while rows remained: the end the count promised cannot be reached. */
  | 'short'
  /** A page answered a window starting somewhere other than where it was asked, or holding more rows than were asked for: the rows cannot be walked in order. */
  | 'misaligned'
  /** `pageRows` or `rowCeiling` was given and is not a finite number: there is no window to ask for, so no page was asked for. */
  | 'option'
  /** The door's count is not a whole number of rows, or does not cover the rows the door itself answered. */
  | 'count';

/** A window that was refused: the code to branch on, beside the sentence to show. */
export interface ExportRefusal {
  readonly ok: false;
  /** The door's own code, or an `ExportWalkRefusal` when the walk itself refused. */
  readonly reason: string;
  readonly rejected: string;
}

/** How the walk asks for one page. The consumer adapts whichever door it has. */
export type ExportAsk = (offset: number, limit: number) => Promise<ExportWindow | ExportRefusal>;

/**
 * The address of what left the system. Written beside the body, never instead
 * of it: the body is the data, the receipt is where the data was read.
 */
export interface ExportReceipt {
  readonly kind: 'vizfootprint-export';
  readonly table: string;
  readonly viewId?: string;
  readonly version: string | null;
  readonly cursor: string | null;
  readonly sort: readonly SortSpec[];
  readonly columns: readonly string[];
  readonly key?: string;
  readonly positional: boolean;
  /** How many rows the view holds — not how many were exported. */
  readonly count: number;
  /** The range that actually left: always from the top, however far it reached. */
  readonly exported: { readonly start: 0; readonly rows: number };
  /** True when the count exceeded the ceiling, so the body holds the first `ceiling` rows. */
  readonly truncated: boolean;
  readonly ceiling: number;
  /**
   * The clauses that reached the view — empty when the window carried none.
   * NEVER carries `fromLabel`: a def's declared labels can be renamed, and this
   * file is written to a `.receipt.json` a reader may hold for a long time — a
   * stale copy would have the receipt claim a name that no longer exists. `from`
   * (the address) is the durable fact; the label is presentation, resolved
   * fresh by whoever reads the receipt back through the session, never baked in.
   */
  readonly clauses: readonly ReachingClause[];
  /** When the export was taken. Optional so a receipt from a host with no clock is still a receipt. */
  readonly at?: string;
}

/**
 * The receipt's own copy of a clause, with `fromLabel` dropped — see
 * `ExportReceipt.clauses`'s WHY. Everything else rides through unchanged: the
 * receipt is the courtesy copy law B promises, not a second author of the
 * clause's other facts.
 */
export function addressedClause(c: ReachingClause): ReachingClause {
  const { fromLabel: _fromLabel, ...rest } = c;
  return rest;
}

export interface ExportOptions {
  readonly table: string;
  readonly viewId?: string;
  readonly sort?: readonly SortSpec[];
  /**
   * The projection to ASK for — read by `exportFromSession` only. `exportWindows`
   * ignores it, because there the `ask` already carries the request it was built
   * with; and no receipt is written from it either way. The receipt's `columns`
   * are the ENGINE's answer, which may hold a declared key this never named.
   */
  readonly columns?: readonly string[];
  readonly format: ExportFormat;
  readonly pageRows?: number;
  readonly rowCeiling?: number;
  /** Injected so a test can pin `receipt.at`. */
  readonly now?: () => Date;
}

export type ExportResult =
  | {
      readonly ok: true;
      readonly body: string;
      readonly receipt: ExportReceipt;
      readonly names: { readonly body: string; readonly receipt: string };
    }
  | { readonly ok: false; readonly reason: string; readonly rejected: string };
