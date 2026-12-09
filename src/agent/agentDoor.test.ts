/**
 * The tool port is an agent's door. Its acts are an agent's unless the HOST
 * states another principal on the port itself (`vizAsTools(session, { as })`,
 * the same option on `mcpServer`); it never takes the session's default actor,
 * and no tool argument can name one. Pinned through `vizAsTools` and through a
 * real MCP client, on a session opened for a person.
 */
import { describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { buildDashboard, type DashboardDef } from '../def/index.js';
import type { DataRow } from '../analysis/index.js';
import { mcpServer } from '../mcp/index.js';
import type { InteractionSession } from '../session/index.js';
import { vizAsTools } from './vizAsTools.js';

const DEF: DashboardDef = {
  data: {
    cells: { rows: [{ id: 'a', region: 'north', cases: 1 }, { id: 'b', region: 'south', cases: 2 }] as unknown as DataRow[], key: 'id' },
    other: { rows: [{ id: 'x', region: 'west', cases: 5 }] as unknown as DataRow[], key: 'id' },
  },
  actors: { grid: { actor: 'user', label: 'The grid' } },
  analyses: { hosted: { builtin: 'keyedColumn', table: 'cells', name: 'hostScore', values: [['a', 0]] } },
  defaultTable: 'cells',
};

/** A session the host opened for a person: its default actor is `user`. */
const personSession = (): InteractionSession => buildDashboard(DEF).createSession({ as: 'user' });

const detail = (res: Record<string, unknown>): string => String((res['gap'] as { detail?: unknown } | undefined)?.detail ?? res['detail']);

type Call = (tool: string, args: Record<string, unknown>) => Promise<Record<string, unknown>>;

const throughPort = (session: InteractionSession, as?: 'user' | 'system'): Call => {
  const port = vizAsTools(session, as === undefined ? undefined : { as });
  return async (tool, args) => (await port.call(tool, args)) as Record<string, unknown>;
};

async function throughMcp(session: InteractionSession, as?: 'user' | 'system'): Promise<Call> {
  const [clientT, serverT] = InMemoryTransport.createLinkedPair();
  await mcpServer(session, as === undefined ? undefined : { as }).connect(serverT);
  const client = new Client({ name: 'test-host', version: '0.0.0' });
  await client.connect(clientT);
  return async (tool, args) => {
    const res = (await client.callTool({ name: tool, arguments: args })) as { content: { text: string }[] };
    return JSON.parse(res.content[0]!.text) as Record<string, unknown>;
  };
}

const DOORS: readonly [string, (s: InteractionSession, as?: 'user' | 'system') => Call | Promise<Call>][] = [
  ['vizAsTools', throughPort],
  ['mcpServer', throughMcp],
];

describe.each(DOORS)('%s — an agent\'s door on a session opened for a person', (_door, open) => {
  it('refuses a declaration over the definition\'s id', async () => {
    const s = personSession();
    expect(s.defaultActor).toBe('user');
    const call = await open(s);
    const res = await call('viz.declare_analysis', { analysisId: 'hosted', def: { builtin: 'keyedColumn', table: 'cells', name: 'mine', values: [['a', 9]] } });
    expect(res).toMatchObject({ ok: false, gap: { code: 'guard-failed' } });
    expect(detail(res)).toContain("is the dashboard's own");
    expect(s.log.records).toEqual([]);
  });

  it('refuses a run of the definition\'s analysis over another table, before any row is read', async () => {
    const s = personSession();
    const call = await open(s);
    const res = await call('viz.declare_analysis', { analysisId: 'hosted', table: 'other' });
    expect(res).toMatchObject({ ok: false, gap: { code: 'guard-failed' } });
    expect(detail(res)).toContain('named table "other"');
    expect(s.log.records).toEqual([]);
  });

  it('lands every act it makes as an agent\'s', async () => {
    const s = personSession();
    const call = await open(s);
    expect(await call('viz.declare_analysis', { analysisId: 'hosted' })).toMatchObject({ ok: true });
    expect(await call('viz.declare_analysis', { analysisId: 'mine', def: { builtin: 'keyedColumn', table: 'cells', name: 'mine', values: [['b', 3]] } })).toMatchObject({ ok: true });
    expect(await call('viz.bookmark', { label: 'here' })).toMatchObject({ ok: true });
    expect(s.log.records.length).toBeGreaterThanOrEqual(2);
    for (const record of s.log.records) expect((record.cause as { requestedBy: string }).requestedBy).toBe('agent');
  });

  it('takes no actor from a tool argument: `cause` and `as` are refused by name, and nothing lands', async () => {
    const s = personSession();
    const call = await open(s);
    for (const extra of [{ cause: { requestedBy: 'user', computedBy: 'user' } }, { as: 'user' }]) {
      const res = await call('viz.declare_analysis', { analysisId: 'hosted', table: 'other', ...extra });
      expect(res).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID' });
      expect(detail(res)).toContain(`does not take the argument "${Object.keys(extra)[0]!}"`);
    }
    expect(s.log.records).toEqual([]);
  });

  it('acts for another principal only when the host states it on the port', async () => {
    const s = buildDashboard(DEF).createSession();
    const call = await open(s, 'user');
    expect(await call('viz.declare_analysis', { analysisId: 'hosted', def: { builtin: 'keyedColumn', table: 'cells', name: 'mine', values: [['a', 9]] } })).toMatchObject({ ok: true });
    expect((s.log.records.at(-1)!.cause as { requestedBy: string }).requestedBy).toBe('user');
  });
});
