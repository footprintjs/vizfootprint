import { changesOf, familyOf } from '../branches/fold.js';
import { canNameSlot } from '../data/derivedColumns.js';
import { isPairKind } from '../data/types/clauses.js';
import { columnsCutBy } from '../def/builtin/columns.js';
import type { LinkDecl } from '../links/types.js';
import type { CommitRecord } from '../log/index.js';
import { landedWhereMade } from '../session/names/landed.js';
import type { Calculation } from './calculation.js';
import type { Dashboard, KnownColumns } from './dashboard.js';
import { columnKey, columnsOf, tableKey } from './keys.js';
import { leftOut } from './leftOut.js';
import type { RecordEntry, StartEntry } from './types.js';

/** What a step puts under a key, or `undefined` where the key goes. */
export type Change = readonly [key: string, entry: RecordEntry | StartEntry | undefined];

/** A pick that is in force: where it was made, and on which columns. */
export interface PickInForce {
  readonly key: string;
  readonly viewId: string;
  readonly fields: readonly string[];
  readonly table: string;
  /** The step that had made the rows of that table when the pick landed, where a step had. */
  readonly madeBy: string | undefined;
}

/** What a step left behind it: its place on the path, the keys it wrote, and the picks in force after it. */
interface Landed {
  readonly place: number;
  readonly keys: readonly string[];
  readonly picks: ReadonlyMap<string, PickInForce>;
}

/**
 * Who has a column of this name on a table: a step of this path made it, the table has it of its own, it has none, or nobody
 * can tell, because the definition does not name every column of that table or a step does not say which ones it made.
 */
export type ColumnStands = 'made' | 'own' | 'absent' | 'untold';

/**
 * WHAT STANDS AT ONE POINT OF A PATH, one step after the other: the value under every key, who wrote it last, which picks are in
 * force, and which columns and tables the steps before this point made. It is asked what a step finds, and then the step lands.
 */
export class Standing {
  /** What is under each key, and `undefined` where it went. */
  readonly #values: Map<string, RecordEntry | StartEntry | undefined>;
  /** Who wrote a key last. A key that went is here too: its last step is the one that took it away. */
  readonly #writers = new Map<string, string>();
  readonly #landed = new Map<string, Landed>();
  /** By their keys. A step that changes one begins a new map, so every step before it keeps its own. */
  #picks: ReadonlyMap<string, PickInForce> = new Map();
  readonly #links = new Map<string, LinkDecl>();
  readonly #tables = new Map<string, { readonly madeBy: string; readonly columns: KnownColumns }>();
  readonly #columns = new Map<string, Set<string>>();
  /** Tables on which a step may have made columns that its commit does not name. */
  readonly #unnamed = new Set<string>();
  /** …and the same for every table there is, and for tables themselves. */
  #unnamedAnywhere = false;
  /** Tables whose rows a step has made since then: those are new. */
  readonly #newSince = new Set<string>();
  /** Keys of columns and tables that such a step may have made again. */
  readonly #doubtful = new Set<string>();

  constructor(
    private readonly dashboard: Dashboard,
    private readonly start: ReadonlyMap<string, StartEntry>,
  ) {
    this.#values = new Map(start);
    for (const [key, entry] of start) this.#link(key, entry);
  }

  /** What is under a key. */
  at(key: string): RecordEntry | StartEntry | undefined {
    return this.#values.get(key);
  }

  /** The keys that a step of this path wrote, those it took away among them. Absent for a commit that is not among the steps so far. */
  keysOf(commitId: string): readonly string[] | undefined {
    return this.#landed.get(commitId)?.keys;
  }

  /** Did this step write that key last? */
  wroteLast(commitId: string, key: string): boolean {
    return this.#writers.get(key) === commitId;
  }

  /** Has no step written that key since this one? */
  stoodSince(commitId: string, key: string): boolean {
    const writer = this.#writers.get(key);
    return writer === undefined || this.#landed.get(writer)!.place <= this.#landed.get(commitId)!.place;
  }

  /** The picks in force, in the order in which a session holds them. */
  get picks(): Iterable<PickInForce> {
    return this.#picks.values();
  }

  /** …and those that were in force after a step of this path. */
  picksAfter(commitId: string): Iterable<PickInForce> {
    return this.#landed.get(commitId)!.picks.values();
  }

  /** The links in force by their keys, in the order in which a session holds them: the declared ones, then those that steps made. */
  get links(): Iterable<readonly [key: string, link: LinkDecl]> {
    return this.#links;
  }

  /** The step that made the rows of this table, where one did. */
  makerOf(table: string): string | undefined {
    return this.#tables.get(table)?.madeBy;
  }

  /** The columns that steps made on this table. */
  madeOn(table: string): readonly string[] {
    return [...(this.#columns.get(table) ?? [])];
  }

  column(table: string, name: string): ColumnStands {
    if (this.#columns.get(table)?.has(name) === true) return 'made';
    const { names, whole } = this.#own(table);
    return names.has(name) ? 'own' : whole && !this.mayHoldUnnamed(table) ? 'absent' : 'untold';
  }

  /** May a step have made columns on this table that no commit names? Without a table: may one have made a table so? */
  mayHoldUnnamed(table?: string): boolean {
    return table === undefined ? this.#unnamedAnywhere : this.#unnamed.has(table) || (this.#unnamedAnywhere && !this.#newSince.has(table));
  }

  /** May a later step have made this column or table again, without saying so? */
  mayBeMadeAgain(key: string): boolean {
    return this.#doubtful.has(key);
  }

  /**
   * Lands a step and answers everything it changes, in order. What the definition declares comes back where an edit is taken
   * back. To clear what is not there, or to take back what nobody edited, changes nothing, and foottrace keeps no row of it either.
   * A pick or a clear that no session counts changes nothing too.
   */
  land(commit: CommitRecord, calculation: Calculation | undefined): readonly Change[] {
    const folded = leftOut(commit, this.dashboard) === undefined ? changesOf(commit) : [];
    const changes = folded.map(([key, entry]): Change => [key, entry ?? this.start.get(key)]).filter(([key, entry]) => this.#values.get(key) !== entry);
    if (familyOf(commit) === 'interaction') this.#pick(commit, changes);
    if (calculation !== undefined) changes.push(...this.#made(calculation, commit.id));
    for (const [key, entry] of changes) {
      this.#values.set(key, entry);
      this.#link(key, entry);
      this.#writers.set(key, commit.id);
      this.#doubtful.delete(key);
    }
    this.#landed.set(commit.id, { place: this.#landed.size, keys: changes.map(([key]) => key), picks: this.#picks });
    return changes;
  }

  #own(table: string): KnownColumns {
    return this.#tables.get(table)?.columns ?? this.dashboard.columnsOf(table);
  }

  #pick({ viewId, kind, field, fields }: CommitRecord, changes: readonly Change[]): void {
    const picks = new Map(this.#picks);
    const table = this.dashboard.tableAt(viewId);
    for (const [key, entry] of changes) {
      if (entry === undefined) picks.delete(key);
      else picks.set(key, { key, viewId, fields: isPairKind(kind) ? fields! : [field], table, madeBy: this.makerOf(table) });
    }
    this.#picks = picks;
  }

  /** An edited link keeps its place, and one that went and comes again is the last. */
  #link(key: string, entry: RecordEntry | StartEntry | undefined): void {
    if (entry === undefined) this.#links.delete(key);
    else if (entry.kind === 'link') this.#links.set(key, entry.link as LinkDecl);
  }

  /** The columns and the table that a calculation leaves behind. */
  #made({ id, act, record, open }: Calculation, commitId: string): readonly Change[] {
    if (act === undefined || open === 'unreadable') {
      this.#unnamedAnywhere = true;
      this.#newSince.clear();
      this.#doubt('column:', 'table:');
      return [];
    }
    if (open === 'older code') {
      this.#unnamed.add(act.landsOn ?? act.table);
      this.#doubt(columnsOf(act.landsOn ?? act.table));
    }
    const changes: Change[] = [];
    // a session lands nothing for a commit whose id cannot name a slot
    for (const { kind, name, table } of canNameSlot(commitId) ? landedWhereMade(this.dashboard, id, record, act) : []) {
      if (kind === 'table') {
        // its rows are new, so nothing that a step added to the rows before is on them
        changes.push(...this.madeOn(name).map((column): Change => [columnKey(name, column), undefined]));
        this.#columns.delete(name);
        this.#unnamed.delete(name);
        this.#newSince.add(name);
        const cut = columnsCutBy(record, this.dashboard.kinds);
        this.#tables.set(name, { madeBy: commitId, columns: cut.length > 0 ? { names: new Set(cut), whole: true } : this.dashboard.columnsOf(name) });
        changes.push([tableKey(name), { kind, name, analysisId: id, commitId }]);
      } else if (this.#holds(table) && !this.#own(table).names.has(name)) {
        this.#columns.set(table, (this.#columns.get(table) ?? new Set()).add(name));
        changes.push([columnKey(table, name), { kind, table, name, analysisId: id, commitId }]);
      }
    }
    return changes;
  }

  #doubt(...prefixes: readonly string[]): void {
    for (const key of this.#values.keys()) if (prefixes.some((prefix) => key.startsWith(prefix))) this.#doubtful.add(key);
  }

  #holds(table: string): boolean {
    return this.#tables.has(table) || this.dashboard.tables.includes(table);
  }
}
