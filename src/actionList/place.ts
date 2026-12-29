/** WHERE THE DASHBOARD STANDS, as far as the list was told. To go back in time writes no commit, so the log alone does not show it. */
import type { InteractionSession } from '../session/index.js';
import { listChangesAt, listChangesBetween } from './changes.js';
import type { Changes } from './types.js';

export class Place {
  /** `undefined` until the dashboard has said its first word. */
  #told: string | null | undefined;

  constructor(
    private readonly session: InteractionSession,
    private readonly prefix: string,
  ) {}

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
  /** The place and every pick that the list was told of, and that is not there any more once the dashboard is gone. */
  get gone(): Changes {
    return listChangesBetween(this.session.commits('anywhere'), this.#told ?? null, null, this.prefix);
  }
  /** The list has heard it. */
  standsAt(at: string | null): void {
    this.#told = at;
  }
}
