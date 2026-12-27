/**
 * THE DESK OPENS THROUGH THE LIBRARY'S DOOR — and nothing a person sees moved.
 *
 * `openDesk` now asks `openSession` (`vizfootprint/def`) to parse, build and
 * open, and adds only the screen's store and the cells' plan. This file holds
 * the three of them equal:
 *
 *  - `openDeskBefore` below is `openDesk` as it was written before the door
 *    existed, kept as the oracle. It brings the calculations, as every page does;
 *  - every example definition in this workspace opens through all three to
 *    the same session state (its overview, its commits, its id, its default
 *    table, and the commits a first act leaves) and the same plan;
 *  - every broken definition in the table is refused in the same sentences.
 */
import { describe, expect, it } from 'vitest';
import { allCalculations } from 'vizfootprint/calculations';
import { buildDashboard, DashboardDefError, openSession, parseDashboardDef, type Dashboard, type DashboardDef } from 'vizfootprint/def';
import type { InteractionSession } from 'vizfootprint/session';
import { createSessionView, sessionSource } from 'vizfootprint/ui';
import { openDesk, type OpenedDesk } from './open.js';
import { planFromDef } from './cells.js';
import { assembleDef } from './steps.js';
import { BARS, LINE, salesDraft } from './make.fixture.js';
import { libraryDef, WRITERS } from '../cards/cards.fixture.js';

/** `openDesk` before it called the library's door — the oracle. */
function openDeskBefore(def: unknown): OpenedDesk {
  const parsed = parseDashboardDef(def);
  if (!parsed.ok) return { ok: false, refusals: parsed.problems };
  let dash: Dashboard;
  try {
    dash = buildDashboard(parsed.def, { analyses: allCalculations });
  } catch (error) {
    return { ok: false, refusals: error instanceof DashboardDefError ? error.problems : [error instanceof Error ? error.message : String(error)] };
  }
  const session = dash.createSession();
  return { ok: true, desk: { dash, session, view: createSessionView(sessionSource(session), { as: 'user' }), plan: planFromDef(parsed.def), def: parsed.def } };
}

/** A first act each desk can take: a point on its first chart. */
interface FirstAct {
  readonly viewId: string;
  readonly field: string;
  readonly value: string;
}
const REGION: FirstAct = { viewId: 'regions', field: 'region', value: 'North' };
const QUARTER: FirstAct = { viewId: 'quarters', field: 'region', value: 'North' };
const SHELF: FirstAct = { viewId: 'shelves', field: 'shelf', value: 'poetry' };

const EXAMPLES: ReadonlyArray<readonly [string, () => DashboardDef, FirstAct]> = [
  ['the made sales desk', () => assembleDef(salesDraft()), REGION],
  ['the made desk with one chart', () => assembleDef(salesDraft({ views: [BARS] })), REGION],
  ['the made desk with a line only', () => assembleDef(salesDraft({ views: [LINE] })), QUARTER],
  ['the made desk with an analysis', () => assembleDef(salesDraft({ analysis: { id: 'by region', decl: { builtin: 'groupBy', by: 'region', measure: 'sales' } as never } })), REGION],
  ['the library', () => libraryDef(), SHELF],
  ['the library with its writers', () => libraryDef({ writers: WRITERS }), SHELF],
];

const cause = { requestedBy: 'user', computedBy: 'user' } as const;

/** What a session holds before anyone acts: what it says it is, and what it has recorded. */
function stateOf(session: InteractionSession): string {
  return JSON.stringify({ id: session.id, defaultTable: session.defaultTable, overview: session.overview(), commits: session.commits('anywhere') });
}

/** What the first act answers, and the commits it leaves. */
async function afterFirstAct(session: InteractionSession, act: FirstAct): Promise<string> {
  const answer = await session.dispatch({ verb: 'select', ...act, cause }, { as: 'user' });
  return JSON.stringify({ answer, commits: session.commits('anywhere') });
}

describe('every example definition opens to the same state through the old desk, the new desk and the library door', () => {
  it.each(EXAMPLES)('%s', async (_name, make, act) => {
    const before = openDeskBefore(make());
    const now = openDesk(make());
    const door = openSession(make(), { build: { analyses: allCalculations } });
    expect(before.ok && now.ok && door.ok).toBe(true);
    if (!before.ok || !now.ok || !door.ok) return;

    expect(stateOf(now.desk.session)).toBe(stateOf(before.desk.session));
    expect(stateOf(door.session)).toBe(stateOf(before.desk.session));
    expect(now.desk.plan).toEqual(before.desk.plan);
    expect(now.desk.def).toEqual(before.desk.def);
    expect(door.def).toEqual(before.desk.def);
    expect(JSON.stringify(now.desk.view.getState())).toBe(JSON.stringify(before.desk.view.getState()));

    const said = await afterFirstAct(before.desk.session, act);
    expect(said).toContain('"ok":true');
    expect(await afterFirstAct(now.desk.session, act)).toBe(said);
    expect(await afterFirstAct(door.session, act)).toBe(said);
    before.desk.view.dispose();
    now.desk.view.dispose();
  });
});

/** Broken definitions — the parse's refusals, the build's, and what a desk was never handed. */
const BROKEN: ReadonlyArray<readonly [string, unknown]> = [
  ['nothing', undefined],
  ['null', null],
  ['a number', 42],
  ['an array', []],
  ['JSON text, which a desk never read', JSON.stringify(libraryDef())],
  ['text that is not JSON', '{ data: '],
  ['no data, no actors', {}],
  ['an empty data block', { data: {}, actors: {} }],
  ['an actor that is no actor', { ...libraryDef(), actors: { shelves: { actor: 'robot' } } }],
  ['a default table that is not declared', { ...libraryDef(), defaultTable: 'magazines' }],
  ['an analysis missing an option', assembleDef(salesDraft({ analysis: { id: 'the analysis', decl: { builtin: 'groupBy', by: 'region' } as never } }))],
  ['a remote source', { ...assembleDef(salesDraft()), data: { data: { source: { format: 'csv', via: 'http', at: 'https://example.test/rows.csv' } } } }],
];

describe('every broken definition is refused in the same sentences', () => {
  it.each(BROKEN)('%s', (_name, def) => {
    const before = openDeskBefore(def);
    expect(before.ok).toBe(false);
    expect(openDesk(def)).toEqual(before);
    // the library door says the same for data; text it reads first (a desk never did), so it is compared on what the text holds
    if (typeof def !== 'string') expect(openSession(def)).toEqual(before);
  });
});
