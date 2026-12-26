import type { UntrackedSource } from 'foottrace';
import type { Dashboard } from '../dashboard.js';
import { columnKey, tableKey } from '../keys.js';
import type { Standing } from '../standing.js';
import { columnMadeAgain, columnMayBeMade, columnNotHere, pickMayReach, pickOnNothing, tableMadeAgain, tableMayBeMade, tableNotHere } from '../unknown.js';

/**
 * WHAT ONE STEP USED, collected while its commit is read: the keys, what cannot be said of them, and foottrace's own mark for a
 * step whose keys may not be all. It is asked before the step lands, so everything it finds was there when the step was made.
 */
export class Used {
  readonly #keys = new Set<string>();
  readonly #sentences = new Set<string>();
  readonly #marks = new Set<UntrackedSource>();

  constructor(
    readonly dashboard: Dashboard,
    readonly standing: Standing,
  ) {}

  /** Each key once, in the order in which they were found. */
  get keys(): readonly string[] {
    return [...this.#keys];
  }

  get sentences(): readonly string[] {
    return [...this.#sentences];
  }

  get marks(): ReadonlySet<UntrackedSource> {
    return this.#marks;
  }

  key(key: string): void {
    this.#keys.add(key);
  }

  /** Something that this record cannot say. With a mark where a key may be missing for it. */
  open(sentence: string, mark?: UntrackedSource): void {
    this.#sentences.add(sentence);
    if (mark !== undefined) this.#marks.add(mark);
  }

  /** A table, where a step made its rows. */
  table(name: string): void {
    if (this.standing.makerOf(name) !== undefined) this.#made(tableKey(name), tableMadeAgain(name));
    else if (!this.dashboard.tables.includes(name)) this.open(this.standing.mayHoldUnnamed() ? tableMayBeMade(name) : tableNotHere(name), 'silent');
  }

  /** A column, where a step made it, and its table, where one made the rows: a column may have come with them. */
  column(table: string, name: string): void {
    if (this.standing.makerOf(table) !== undefined) this.table(table);
    const stands = this.standing.column(table, name);
    if (stands === 'made') this.#made(columnKey(table, name), columnMadeAgain(table, name));
    if (stands === 'untold' && this.standing.mayHoldUnnamed(table)) this.open(columnMayBeMade(table, name), 'silent');
  }

  /** …and one that a session asks for before it takes such a step. Where nobody has it, the step was made on another definition, or before something was taken back. */
  required(table: string, name: string): void {
    this.table(table);
    this.column(table, name);
    if (this.standing.column(table, name) === 'absent') this.open(columnNotHere(table, name), 'silent');
  }

  #made(key: string, orAgain: string): void {
    this.key(key);
    if (this.standing.mayBeMadeAgain(key)) this.open(orAgain, 'silent');
  }

  /**
   * The picks that narrowed the rows of a table: each that reaches it and is on columns it has, with those columns.
   * `except` is a chart whose own pick does not count. It answers whether there is one.
   */
  picksOn(table: string, except?: string): boolean {
    let anyPick = false;
    for (const pick of this.standing.picks) {
      const atHome = pick.table === table;
      if (pick.viewId === except || (!atHome && this.dashboard.keepsToItsTable(pick.viewId))) continue;
      // a pick lands only on columns that are there, so on the rows it was made on they were
      const onTheseRows = atHome && pick.madeBy === this.standing.makerOf(table);
      if (!onTheseRows && pick.fields.some((name) => this.standing.column(table, name) === 'absent')) continue;
      anyPick = true;
      this.key(pick.key);
      for (const name of pick.fields) {
        const stands = this.standing.column(table, name);
        if (stands === 'absent') this.open(pickOnNothing(pick.viewId, table, name), 'silent');
        else if (onTheseRows || stands !== 'untold') this.column(table, name);
        else this.open(pickMayReach(pick.viewId, table, name), 'silent');
      }
    }
    return anyPick;
  }
}
