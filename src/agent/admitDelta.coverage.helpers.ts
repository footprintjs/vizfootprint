/**
 * Test helpers shared by the `admitDelta.*.test.ts` files and `lens.test.ts`: the real
 * port's `viz.whats_here`, an act that must land, the two dashboards the cases run over, and the
 * envelope a hand-built fragment needs before the door admits it.
 */
import { expect } from 'vitest';
import { buildDashboard, vizAsTools } from './index.js';
import { answerName } from './answerName.js';
import type { ApplyResult, DashboardDef, VizPrepare, VizToolsPort } from './index.js';
import type { InteractionSession } from '../session/index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import { allCalculations } from '../calculations/index.js';

export type Answer = Record<string, unknown>;
export const text = (value: unknown): string => JSON.stringify(value);
export const here = async (port: VizToolsPort, args?: Record<string, unknown>): Promise<Answer> =>
  (await port.call('viz.whats_here', args)) as Answer;
export const act = async (port: VizToolsPort, tool: string, args: Record<string, unknown>): Promise<void> => {
  const result = (await port.call(tool, args)) as { ok?: boolean };
  expect({ tool, args, ok: result.ok }).toEqual({ tool, args, ok: true });
};
export const basisOf = (answer: Answer): Record<string, string> => answer['basis'] as Record<string, string>;
export const detailOf = (result: ApplyResult): string => (result.ok ? `ACCEPTED ${text(result.answer).slice(0, 200)}` : result.detail);
export const refusedWith = (result: ApplyResult, ...phrases: readonly string[]): void => {
  expect(detailOf(result)).not.toMatch(/^ACCEPTED/);
  for (const phrase of phrases) expect(detailOf(result)).toContain(phrase);
};

export const BAND = { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 130] };
export const REBIND = { verb: 'reencode', viewId: 'scatter', channel: 'x', field: 'rating' };
export const PICK = { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' };

/** A dashboard over inline rows that declare no column types, beside the typed fixture. */
export const untypedDef = (): DashboardDef => ({
  data: { data: { rows: [{ category: 'A', price: 10 }, { category: 'B', price: 20 }, { category: 'A', price: 30 }] } },
  defaultTable: 'data',
  actors: { bar: { actor: 'user' }, scatter: { actor: 'user' } },
  encodings: [
    { viewId: 'bar', chartKind: 'bar', channels: ['x'], initial: { x: 'category' } },
    { viewId: 'scatter', chartKind: 'scatter', channels: ['x', 'y'], initial: { x: 'price', y: 'price' } },
  ],
} as DashboardDef);

/** The audit's walk: A, a filter, B, a re-encode — all through the real session and port. */
export async function auditWalk(): Promise<{ port: VizToolsPort & VizPrepare; session: InteractionSession; a: Answer; b: Answer }> {
  const session = buildDashboard(makeDashboardDef(), { analyses: allCalculations }).createSession({ as: 'agent' });
  const port = vizAsTools(session);
  const a = await here(port);
  await act(port, 'viz.dispatch', BAND);
  await act(port, 'viz.dispatch', PICK);
  const b = await here(port);
  await act(port, 'viz.dispatch', REBIND);
  return { port, session, a, b };
}

/**
 * The overlay's own unit tests (`lens.test.ts`) hand-build their fragments. The ordinary door admits a delta only over
 * a whole answer that names the position the delta was asked from and is the answer the delta names as its base
 * (`./admitDelta.ts`), so each fragment is dressed the way the port serves it: a held answer read at `o-1`, and a
 * delta made from that held answer, asked since `o-1` and made at `o-2`.
 */
const MADE_BY = { session: 'sess1', revision: 'r1' };
export const heldAt = (parts: Record<string, unknown>): Record<string, unknown> => ({ ok: true, ...parts, basis: { ...MADE_BY, asOf: 'o-1' } });
export const deltaFrom = (held: Record<string, unknown>, parts: Record<string, unknown>, unchanged: readonly string[] = []): Record<string, unknown> => ({
  ok: true, ...parts, basis: { ...MADE_BY, asOf: 'o-2' }, since: { requested: 'o-1', served: 'delta', madeFrom: answerName(held) },
  ...(unchanged.length > 0 ? { omitted: unchanged.map((part) => ({ part, reason: 'unchanged-since' })) } : {}),
});
export const answerAt = (parts: Record<string, unknown>): Record<string, unknown> => ({ ok: true, ...parts, basis: { ...MADE_BY, asOf: 'o-2' } });
