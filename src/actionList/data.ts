/**
 * WHICH ROWS THE CHARTS STAND ON, as far as the list was told. New rows under the same picks write no commit, so the log alone
 * does not show them. Each table with a source has the version of its rows, and that is all that the list hears of them.
 */
import type { CommitRecord } from '../log/index.js';
import type { InteractionSession } from '../session/index.js';
import type { Changes } from './types.js';

/** By table. Rows that stand in the definition never change, so they have none. */
export type Versions = NonNullable<CommitRecord['data']>;

export class Data {
  #told: Versions = {};

  constructor(
    private readonly session: InteractionSession,
    private readonly prefix: string,
  ) {}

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
  /** These rows, by their names in the state of a list. */
  changesTo(rows: { readonly [table: string]: string | undefined }): Changes {
    return Object.fromEntries(Object.entries(rows).map(([table, version]) => [`${this.prefix}:data:${table}`, version]));
  }
  /** All rows that the list was told of, and that are not there any more once the dashboard is gone. */
  get gone(): Changes {
    return this.changesTo(Object.fromEntries(Object.keys(this.#told).map((table) => [table, undefined])));
  }
  /** The list has heard it. */
  standsOn(rows: Versions): void {
    this.#told = { ...this.#told, ...rows };
  }
}
