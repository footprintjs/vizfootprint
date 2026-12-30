/**
 * THE ASSISTANT IS OFFERED THE WALKS THAT FOLLOW THE EDGES ONLY WHERE THE
 * DASHBOARD SAYS WHICH WAY THEY POINT. Without a direction the menu is the one
 * every port already serves, byte for byte, and no text names a walk that
 * could not run.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, layerAddress, type RelationDecl } from '../def/index.js';
import { NETWORK_RELATIONS, makeNetworkDef } from '../def/network.fixture.js';
import type { InteractionSession } from '../session/index.js';
import { openWalkSelectionReader, vizAsTools, vizToolDescriptors } from './index.js';
import { allCalculations } from '../calculations/index.js';

const EDGES_ADDRESS = layerAddress('net', 'edges');
const plainRelations: readonly RelationDecl[] = NETWORK_RELATIONS;
const pointedRelations: readonly RelationDecl[] = [{ ...NETWORK_RELATIONS[0]!, end: 'source' }, { ...NETWORK_RELATIONS[1]!, end: 'target' }];
const networkSession = (relations: readonly RelationDecl[]) =>
  buildDashboard(makeNetworkDef(undefined, { relations, capabilities: [{ viewId: 'net', canProbe: true, encodings: ['point', 'neighbourhood'] }] }), { analyses: allCalculations }).createSession();

const dispatchOf = (tools: readonly { name: string; description?: string; inputSchema?: unknown }[]) => tools.find((t) => t.name.endsWith('dispatch'))!;
const walkWords = (tools: Parameters<typeof dispatchOf>[0]): string =>
  (dispatchOf(tools).inputSchema as { properties: { walk: { description: string } } }).properties.walk.description;
const portOf = (relations: readonly RelationDecl[]) => vizAsTools(networkSession(relations));
const ask = (port: ReturnType<typeof portOf>, walk: unknown) =>
  port.call('viz.dispatch', { verb: 'select', viewId: EDGES_ADDRESS, field: 'source', seed: 'cold', walk }) as Promise<Record<string, unknown>>;

describe('the menu', () => {
  it('names no directed walk where no direction is declared', () => {
    expect(JSON.stringify(portOf(plainRelations).tools())).toBe(JSON.stringify(vizToolDescriptors()));
    expect(JSON.stringify(portOf(plainRelations).tools())).not.toMatch(/upstream|downstream/);
  });

  it('says in plain words which way each walk goes, and how to take one step, where one is', () => {
    const tools = portOf(pointedRelations).tools();
    const words = walkWords(tools);
    expect(words).toContain('"upstream" (everything that leads to the seed, however far)');
    expect(words).toContain('"downstream" (everything the seed leads to, however far)');
    expect(words).toMatch(/"ego" .+ "path" .+ "component" .+ all UNDIRECTED \(either end joins\)\. Two walks follow the edges/);
    expect(words).toContain(
      'For ONE step along the edges use no walk: a point select of the node on the target column keeps the edges that lead straight to it, and on the source column the edges that leave it. ',
    );
    expect(words).toContain('end: "source" and end: "target"');
  });

  it('changes the words of `walk` and nothing else, and the descriptors can be asked for without a session', () => {
    const plain = vizToolDescriptors();
    const tools = portOf(pointedRelations).tools();
    expect(tools.filter((tool, i) => JSON.stringify(tool) !== JSON.stringify(plain[i])).map((t) => t.name)).toEqual([dispatchOf(tools).name]);
    expect(JSON.stringify(vizToolDescriptors({ directedWalks: true }))).toBe(JSON.stringify(tools));
    expect(walkWords(vizToolDescriptors({ directedWalks: true, selectionHistory: true }))).toBe(walkWords(tools));
    const { walk: _plainWalk, ...restPlain } = (dispatchOf(plain).inputSchema as { properties: Record<string, unknown> }).properties;
    const { walk: _walk, ...rest } = (dispatchOf(tools).inputSchema as { properties: Record<string, unknown> }).properties;
    expect(rest).toEqual(restPlain);
    expect(dispatchOf(tools).description).toBe(dispatchOf(plain).description);
  });
});

describe('the act', () => {
  it('lands both walks through the tool, and says which one landed', async () => {
    const port = portOf(pointedRelations);
    expect(await ask(port, { derivation: 'downstream' })).toMatchObject({ ok: true, commit: { value: { seed: 'cold', derivation: 'downstream', hops: 1, ids: ['cold', 'strep'] } } });
    expect(await ask(port, { derivation: 'upstream' })).toMatchObject({ ok: true, commit: { value: { seed: 'cold', derivation: 'upstream', hops: 1, ids: ['cold', 'flu'] } } });
  });

  it('one step is the point select the menu describes: the target column for what leads to a node, the source column for what leaves it', async () => {
    const session = networkSession(pointedRelations);
    const port = vizAsTools(session);
    const edgesOf = async (field: string) => {
      expect(await port.call('viz.dispatch', { verb: 'select', viewId: EDGES_ADDRESS, field, value: 'cold' })).toMatchObject({ ok: true });
      return (await session.selectedRows('edges')).map((row) => `${String(row.source)} > ${String(row.target)}`);
    };
    expect(await edgesOf('target')).toEqual(['flu > cold']);
    expect(await edgesOf('source')).toEqual(['cold > strep']);
  });

  it('refuses the walk with what to declare where no direction is', async () => {
    expect(JSON.stringify(await ask(portOf(plainRelations), { derivation: 'upstream' }))).toContain('declare end: \\"source\\" on the relation the edges start from');
  });

  it('a payload with no name in it is told the names this dashboard offers', async () => {
    expect(JSON.stringify(await ask(portOf(plainRelations), { derivation: 7 }))).toContain('walk.derivation must be a string: \\"ego\\", \\"path\\" or \\"component\\"');
    expect(JSON.stringify(await ask(portOf(pointedRelations), { derivation: 7 }))).toContain('walk.derivation must be a string: \\"ego\\", \\"path\\", \\"component\\", \\"upstream\\" or \\"downstream\\"');
  });

  it('a session that is not the library\'s own is offered the walks every network answers', () => {
    const session = networkSession(pointedRelations);
    const own = { log: session.log, dispatch: session.dispatch.bind(session), overview: session.overview.bind(session) } as unknown as InteractionSession;
    expect(walkWords(vizAsTools(own).tools())).toBe(walkWords(vizToolDescriptors()));
  });

  it('the exact reader of a landed walk serves both by name', async () => {
    const session = networkSession(pointedRelations);
    const grant = Object.freeze({ session, reader: 'local reader', allows: () => true });
    const reader = openWalkSelectionReader(session, { currentGrant: () => grant, overviewMaxBytes: 16_000 });
    for (const [derivation, ids] of [['downstream', ['cold', 'strep']], ['upstream', ['cold', 'flu']]] as const) {
      const landed = await session.dispatch({ verb: 'select', viewId: EDGES_ADDRESS, field: 'source', seed: 'cold', walk: { derivation }, cause: { requestedBy: 'user', computedBy: 'user' } });
      if (!landed.ok) throw new Error('the walk did not land');
      const page = await reader.call('viz.selection_value', JSON.stringify({ viewId: EDGES_ADDRESS, commitId: landed.commit!.id }));
      expect(page).toMatchObject({ ok: true, question: { seed: 'cold', derivation, hops: 1 }, ids });
    }
  });
});
