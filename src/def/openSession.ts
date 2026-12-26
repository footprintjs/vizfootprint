/**
 * PARSE, BUILD, OPEN — OR SAY WHY NOT. One door below the React packages.
 *
 * A host that opens a session from a dashboard definition in a Node
 * test, a worker or a server asks this, and gets either an open session (with
 * the dashboard it was opened on and the narrowed definition) or a refusal: a
 * list of sentences, each from the door that refused. It never throws: a
 * definition whose reading throws (a getter, a Proxy whose traps throw) is
 * refused in one sentence that quotes what was thrown, escaped and cut.
 *
 * The order is the point: the parse narrows an `unknown` to a typed definition
 * and hands back sentences, the build judges what only the real columns can
 * prove and throws its own, and only then is there a session. A screen that
 * wants more (a view store, a wizard's cell plan) adds it on top of this door
 * rather than copying its steps (`studio/src/make/open.ts` · `openDesk`).
 *
 * No React, no DOM, no `window` here or in anything this imports
 * (`./openSession.test.ts` reads the import graph and runs the door with
 * `window` and `document` undefined).
 */
import { buildDashboard, type BuildDashboardOptions, type Dashboard } from './buildDashboard.js';
import { DashboardDefError, parseDashboardDef } from './validate.js';
import type { DashboardDef } from './types.js';
import type { InteractionSession } from '../session/contract.js';
import type { SessionOptions } from '../session/types.js';
import { quoted } from '../prose/quoted.js';

/** What a host may hand the two doors this one walks through: the build's options and the session's. */
export interface OpenSessionOptions {
  readonly build?: BuildDashboardOptions;
  readonly session?: SessionOptions;
}

/** Opened — the session to dispatch on and read from, its dashboard, and the definition, already narrowed and built — or every reason it was not. */
export type OpenedSession =
  | { readonly ok: true; readonly dashboard: Dashboard; readonly session: InteractionSession; readonly def: DashboardDef }
  | { readonly ok: false; readonly refusals: readonly string[] };

/**
 * What a build door said, as sentences — the one translation from a thrown
 * refusal to something a person reads, so a host catching its own
 * `buildDashboard` prints what this door prints. A `DashboardDefError` carries
 * the list it was raised with (its message is that list with a prefix);
 * anything else is said in its own words rather than swallowed.
 */
export function buildRefusals(error: unknown): readonly string[] {
  try {
    if (error instanceof DashboardDefError) return error.problems;
  } catch { /* a thrown Proxy whose prototype cannot be read is said by its message below */ }
  return [thrownMessage(error)];
}

/** The message of something thrown, as a sentence may print it. Reading it never throws in turn. */
function thrownMessage(thrown: unknown): string {
  try {
    if ((typeof thrown === 'object' && thrown !== null) || typeof thrown === 'function') {
      const message = (thrown as { message?: unknown }).message;
      return typeof message === 'string' ? message : `a thrown ${typeof thrown} with no message`;
    }
    return String(thrown);
  } catch {
    return 'a thrown value whose message could not be read';
  }
}

/**
 * Open a session from a definition, given as data or as JSON text. Text that
 * is not JSON is refused in one sentence that names the definition as a whole
 * and says where the text broke.
 */
export function openSession(definition: unknown, options: OpenSessionOptions = {}): OpenedSession {
  let value = definition;
  if (typeof definition === 'string') {
    try {
      value = JSON.parse(definition) as unknown;
    } catch (error) {
      return { ok: false, refusals: [`the definition is not JSON text: ${thrownMessage(error)}`] };
    }
  }
  let parsed: ReturnType<typeof parseDashboardDef>;
  try {
    parsed = parseDashboardDef(value, options.build);
  } catch (thrown) {
    return { ok: false, refusals: [`the definition could not be read: reading it threw ${quoted(thrownMessage(thrown))}`] };
  }
  if (!parsed.ok) return { ok: false, refusals: parsed.problems };
  try {
    const dashboard = buildDashboard(parsed.def, options.build);
    return { ok: true, dashboard, session: dashboard.createSession(options.session), def: parsed.def };
  } catch (error) {
    return { ok: false, refusals: buildRefusals(error) };
  }
}
