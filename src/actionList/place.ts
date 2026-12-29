/** WHERE THE DASHBOARD STANDS, as far as the list was told. To go back in time writes no commit, so the log alone does not show it. */
import type { InteractionSession } from '../session/index.js';
import { listChangesAt, listChangesBetween } from './changes.js';
import type { Changes } from './types.js';

export class Place {
  /** `undefined` while the list knows nothing of a dashboard on which something happened already. */
  #told: string | null | undefined;

  constructor(
    private readonly session: InteractionSession,
    private readonly prefix: string,
  ) {
    this.#told = session.commits('anywhere').length > 0 ? undefined : session.cursor();
  }

  get told(): string | null | undefined {
    return this.#told;
  }
  get isBehind(): boolean {
    return this.session.cursor() !== this.#told;
  }
  /** What is new for the list when the dashboard stands at `to`. Nothing, where the list knows that already. */
  changesTo(to: string | null): Changes | undefined {
    if (to === this.#told) return undefined;
    const log = this.session.commits('anywhere');
    return this.#told === undefined ? listChangesAt(log, to, this.prefix) : listChangesBetween(log, this.#told, to, this.prefix);
  }
  /** The list has heard it. */
  standsAt(at: string | null): void {
    this.#told = at;
  }
}
