/**
 * WHICH ROWS THE CHARTS STAND ON, as far as the list was told. New rows under the same picks write no commit, so the log alone
 * does not show them. Each table with a source has the version of its rows, and that is all that the list hears of them.
 */
import type { CommitRecord } from '../log/index.js';
import type { InteractionSession } from '../session/index.js';

/** By table. Rows that stand in the definition never change, so they have none. */
export type Versions = NonNullable<CommitRecord['data']>;

/** The name of the rows of a table, in the state of a list. */
export const rowsName = (prefix: string, table: string): string => `${prefix}:data:${table}`;

export class Data {
  #told: Versions;

  constructor(private readonly session: InteractionSession) {
    this.#told = this.#now();
  }

  #now(): Versions {
    return this.session.log.stampData?.() ?? {};
  }
  get isBehind(): boolean {
    return this.newRows() !== undefined;
  }
  /**
   * The versions that the list has not heard of. With `seen`, only those that a commit was made on. One that began before the
   * new rows came can land after them, and nobody went back to the old rows then. So only what stands there now is new.
   */
  newRows(seen?: Versions): Versions | undefined {
    const now = Object.entries(this.#now());
    const isNew = ([table, version]: (typeof now)[number]): boolean => version !== this.#told[table] && (!seen || seen[table] === version);
    return now.some(isNew) ? Object.fromEntries(now.filter(isNew)) : undefined;
  }
  /** The list has heard it. */
  standsOn(rows: Versions): void {
    this.#told = { ...this.#told, ...rows };
  }
}
