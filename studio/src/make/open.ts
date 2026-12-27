/**
 * THE DEFINITION BECOMES A DESK — the one door out of the wizard.
 *
 * Parse, build, open is the library's door, `openSession` in `vizfootprint/def`:
 * the parse narrows an `unknown` to a typed definition and hands back
 * SENTENCES, the build judges what only the real columns can prove, and only
 * then is there a session. This file adds only what a screen needs on top of
 * that session — the store the cockpit reads and the cells' plan — so a host
 * driving the engine headlessly (a test, a script, an agent) opens the same
 * session through the same door, and its refusals are this desk's refusals.
 */
import { allCalculations } from 'vizfootprint/calculations';
import { openSession, buildRefusals, parseDashboardDef, type Dashboard, type DashboardDef, type OpenSessionOptions } from 'vizfootprint/def';
import type { InteractionSession } from 'vizfootprint/session';
import { createSessionView, sessionSource, type SessionView } from 'vizfootprint/ui';
import { planFromDef, type MadePlan } from './cells.js';

/** A desk that is open: the dashboard, its session, the store the cockpit reads, and what the cells need. */
export interface MadeDesk {
  readonly dash: Dashboard;
  readonly session: InteractionSession;
  readonly view: SessionView;
  readonly plan: MadePlan;
  /** The definition it was opened from — already narrowed and already built, so it is the one to publish. */
  readonly def: DashboardDef;
}

/** Opened, or every reason it could not be — each a sentence, from whichever door refused it. */
export type OpenedDesk = { readonly ok: true; readonly desk: MadeDesk } | { readonly ok: false; readonly refusals: readonly string[] };

/**
 * What a build door said, as sentences — the library's one translation from a
 * thrown refusal to something a person reads, passed on here so a host that
 * already imports the wizard's doors finds it beside `openDesk`.
 */
export { buildRefusals };

/**
 * Parse it, build it, open a session on it — the library's door — then give the screen its store and its plan.
 * The desk is a whole page, so it brings the calculations itself: all of them, because a definition or an assistant may name any.
 */
export function openDesk(def: unknown, options: Pick<OpenSessionOptions, 'session'> = {}): OpenedDesk {
  // A desk opens from DATA. The library's door also reads JSON text; a desk
  // never did, so text keeps the refusal the parse has always given it.
  // (a string is never a plain object, so the parse always refuses it)
  if (typeof def === 'string') return { ok: false, refusals: (parseDashboardDef(def) as { readonly problems: readonly string[] }).problems };
  const opened = openSession(def, { build: { analyses: allCalculations }, session: options.session });
  if (!opened.ok) return opened;
  const { dashboard: dash, session, def: built } = opened;
  return { ok: true, desk: { dash, session, view: createSessionView(sessionSource(session), { as: 'user' }), plan: planFromDef(built), def: built } };
}
