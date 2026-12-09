import { describe, expect, it, vi } from 'vitest';
import { vizAsTools, type VizToolsPort, type VizToolResult } from 'vizfootprint/agent';
import { registerVizFrontendTools, type VizFrontendTool, type VizFrontendToolsOptions } from 'vizfootprint/browser';
import { buildDashboard } from 'vizfootprint/def';
import { makeDashboardDef } from '../session/dashboard.fixture.js';

const unavailable = { ok: false, reason: 'unavailable' };
const point = { viewId: 'bar', field: 'category', kind: 'point', value: 'Casual', commitId: 's1' };
const newGrant = () => Object.freeze({});
const live = (options: VizFrontendToolsOptions['source'] = {}) => {
  const session = buildDashboard(makeDashboardDef()).createSession();
  return { session, port: vizAsTools(session, { ...options, selectionActors: true }) };
};
const hold = () => {
  let release!: () => void;
  const settled = new Promise<void>(resolve => { release = resolve; });
  return { settled, release };
};
const open = (port: Pick<VizToolsPort, 'tools' | 'call'>, options: Partial<VizFrontendToolsOptions> = {}) => {
  const tools: VizFrontendTool[] = [];
  const grant = newGrant();
  const registration = registerVizFrontendTools(port, {
    currentGrant: () => grant,
    register: tool => { tools.push(tool); },
    ...options,
  });
  return { ...registration, tools, here: tools[0]!, paths: tools[1]! };
};
// a host's own port object with no `prepare`: the registration uses only `tools` and `call`
const replyPort = (result: unknown): Pick<VizToolsPort, 'tools' | 'call'> => ({
  tools: live().port.tools,
  async call() { return result as VizToolResult; },
});
const selectionReply = (row: Record<string, unknown> = point) => ({
  ok: true, activeSelections: [row], asOf: 'offer',
});

describe('browser read registration', () => {
  it('registers narrowed reads on a real port and preserves its ordinary discovery and state', async () => {
    const { port, session } = live();
    const before = port.tools();
    const native = vi.spyOn(port, 'call');
    const { here, paths } = open(port);
    expect([here.name, paths.name]).toEqual(['whats_here', 'paths']);
    expect(here.inputSchema).toMatchObject({ additionalProperties: false });
    expect(paths.inputSchema).toMatchObject({ properties: { action: { const: 'list' } } });
    expect(await here.execute({})).toMatchObject({ ok: true, activeSelections: [] });
    expect(await paths.execute({ action: 'list' })).toEqual({ ok: true, paths: [] });
    expect(native.mock.calls.slice(0, 2)).toEqual([
      ['viz.whats_here', { of: ['activeSelections', 'asOf'] }], ['viz.paths', { action: 'list' }],
    ]);
    await session.dispatch({
      verb: 'select', viewId: 'bar', field: 'category', value: 'Casual',
      cause: { requestedBy: 'user', computedBy: 'user' },
    });
    const nativeResult = await port.call('viz.whats_here');
    const beforeRead = [session.cursor(), session.commits('anywhere'), session.paths()];
    expect(nativeResult['activeSelections']).toMatchObject([{ requestedBy: 'user', computedBy: 'user' }]);
    expect(await here.execute(Object.create(null))).toEqual({
      ok: true, activeSelections: [point], asOf: nativeResult['asOf'],
    });
    expect(await paths.execute({ action: 'list' })).toEqual({ ok: true, paths: ['main'] });
    expect([session.cursor(), session.commits('anywhere'), session.paths()]).toEqual(beforeRead);
    expect(port.tools()).toEqual(before);
  });

  it('uses the requested subset, actual port receiver and reversible provider names', async () => {
    const names = new Set<string>();
    for (const namespace of ['team:a', 'team/a']) {
      for (const mode of ['dotted', 'api-safe'] as const) {
        const source = { namespace, names: mode };
        const { port } = live(source);
        const wrapped: Pick<VizToolsPort, 'tools' | 'call'> = {
          tools: port.tools,
          async call(name, args) {
            expect(this).toBe(wrapped);
            return port.call(name, args);
          },
        };
        const { tools } = open(wrapped, { source, only: ['paths'] });
        expect(tools).toHaveLength(1);
        names.add(tools[0]!.name);
        Object.assign(tools[0]!, { name: 'viz.dispatch', inputSchema: {} });
        expect(await tools[0]!.execute({ action: 'list' })).toEqual({ ok: true, paths: [] });
      }
    }
    expect(names.size).toBe(2);
  });

  it('refuses invalid enrollment before registering anything', () => {
    const { port } = live();
    const register = vi.fn();
    const options = { register, currentGrant: newGrant };
    for (const only of [[], ['paths', 'paths'], ['constructor']] as VizFrontendToolsOptions['only'][]) {
      expect(() => registerVizFrontendTools(port, { ...options, only })).toThrow(RangeError);
    }
    for (const source of [
      { namespace: '' }, { namespace: 'a'.repeat(65) }, { names: 'invalid' },
    ] as VizFrontendToolsOptions['source'][]) {
      expect(() => registerVizFrontendTools(port, { ...options, source })).toThrow(RangeError);
    }
    for (const tools of [[], [port.tools()[0]!, port.tools()[0]!]]) {
      expect(() => registerVizFrontendTools({ ...port, tools: () => tools }, options)).toThrow(TypeError);
    }
    expect(register).not.toHaveBeenCalled();
  });

  it('refuses every native mutation and extra or accessor properties without a port call', async () => {
    const { port } = live();
    const native = vi.spyOn(port, 'call');
    const { here, paths } = open(port);
    let reads = 0;
    const accessor = { get action() { reads++; throw Error('private'); } };
    for (const action of ['switch', 'rename', 'new', 'archive', 'restore', 'discard', 'adopt']) {
      expect(await paths.execute({ action })).toEqual(unavailable);
    }
    for (const args of [accessor, null, [], {}, { action: 'list', includeArchived: true }]) {
      expect(await paths.execute(args)).toEqual(unavailable);
    }
    for (const args of [
      null, [], { of: ['data'] }, { runId: 'forged' }, { recent_acts: true },
      { [Symbol()]: 'unexpected' }, new Proxy({}, { ownKeys() { throw Error('private'); } }),
    ]) {
      expect(await here.execute(args)).toEqual(unavailable);
    }
    expect(reads).toBe(0);
    expect(native).not.toHaveBeenCalled();
  });

  it('admits only fresh scalar point rows and refuses malformed mixed replies as a whole', async () => {
    for (const value of ['Casual', false, 123]) {
      const response = selectionReply({ ...point, value, fields: ['secret'], travelled: 'hidden' });
      expect(await open(replyPort(response)).here.execute({})).toEqual(
        selectionReply({ ...point, value }),
      );
    }
    const malformed = [
      null, { ...point, viewId: '' }, { ...point, field: undefined }, { ...point, commitId: '' },
      { ...point, kind: 'interval', value: [1, 2] }, { ...point, kind: 'match', value: ['Casual'] },
      ...[null, undefined, { x: 1 }, Infinity, NaN, -0].map(value => ({ ...point, value })),
      { ...point, get value() { throw Error('private'); } },
    ];
    for (const row of malformed) {
      expect(await open(replyPort({
        ok: true, asOf: 'offer', activeSelections: [point, row],
      })).here.execute({})).toEqual(unavailable);
    }
    for (const result of [
      null, { ok: false, detail: 'private' }, { ok: true }, { ok: true, asOf: 'offer' },
      { ok: true, asOf: 'offer', activeSelections: Array(4097) },
      { ok: true, asOf: 'offer', activeSelections: Array(1) },
    ]) {
      expect(await open(replyPort(result)).here.execute({})).toEqual(unavailable);
    }
    expect(await open(replyPort({ ok: true, paths: [{ name: 7 }] })).paths.execute({ action: 'list' }))
      .toEqual(unavailable);
    expect(await open(replyPort({ ok: true })).paths.execute({ action: 'list' })).toEqual(unavailable);
    const broken = { ...live().port, async call() { throw new Error('private error'); } };
    expect(await open(broken).here.execute({})).toEqual(unavailable);
  });

  it('enforces 8,192 compact UTF-8 bytes on the complete reply', async () => {
    const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).byteLength;
    const base = selectionReply({ ...point, value: '' });
    const remaining = 8192 - bytes(base);
    const value = 'é'.repeat(Math.floor(remaining / 2)) + 'a'.repeat(remaining % 2);
    const exact = selectionReply({ ...point, value });
    expect(bytes(exact)).toBe(8192);
    expect(await open(replyPort(exact)).here.execute({})).toEqual(exact);
    const larger = selectionReply({ ...point, value: value + 'a' });
    expect(bytes(larger)).toBe(8193);
    expect(await open(replyPort(larger)).here.execute({})).toEqual(unavailable);
  });
});

describe('browser read lifetime', () => {
  it('keeps the registration inert during enrollment and drains cleanup once in reverse order', async () => {
    const { port } = live();
    const call = vi.spyOn(port, 'call');
    const callbacks: Promise<VizToolResult>[] = [];
    const tools: VizFrontendTool[] = [];
    const removed: string[] = [];
    const grant = newGrant();
    let dispose!: () => void;
    ({ dispose } = registerVizFrontendTools(port, {
      currentGrant: () => grant,
      register(tool) {
        tools.push(tool);
        callbacks.push(tool.execute({}));
        return () => {
          removed.push(tool.name);
          callbacks.push(tools[0]!.execute({}));
          dispose();
          if (tool.name === 'paths') throw Error('private');
        };
      },
    }));
    dispose();
    dispose();
    expect(removed).toEqual(['paths', 'whats_here']);
    expect(await Promise.all(callbacks)).toEqual(Array(4).fill(unavailable));
    expect(call).not.toHaveBeenCalled();
  });

  it('unwinds partial enrollment and closes when an enrollment grant is stale or throws', async () => {
    const { port } = live();
    const stored: VizFrontendTool[] = [];
    const cleanup = vi.fn();
    const grant = newGrant();
    expect(() => registerVizFrontendTools(port, {
      currentGrant: () => grant,
      register(tool) {
        stored.push(tool);
        if (stored.length === 2) throw Error('registration failure');
        return cleanup;
      },
    })).toThrow('registration failure');
    expect(cleanup).toHaveBeenCalledOnce();
    expect(await stored[0]!.execute({})).toEqual(unavailable);
    for (const currentGrant of [() => undefined, () => { throw Error('private'); }]) {
      const register = vi.fn();
      registerVizFrontendTools(port, { register, currentGrant }).dispose();
      expect(register).not.toHaveBeenCalled();
    }
    const stale = open(port, { currentGrant: newGrant });
    expect(await stale.here.execute({})).toEqual(unavailable);
  });

  it.each([1, 2])('aborts inside registrar %s and still releases the late remover once', async index => {
    const { port } = live();
    const call = vi.spyOn(port, 'call');
    const controller = new AbortController();
    const grant = newGrant();
    const tools: VizFrontendTool[] = [];
    const cleanups = [vi.fn(), vi.fn()];
    const registration = registerVizFrontendTools(port, {
      signal: controller.signal,
      currentGrant: () => grant,
      register(tool) {
        tools.push(tool);
        if (tools.length === index) controller.abort();
        return cleanups[tools.length - 1]!;
      },
    });
    registration.dispose();
    expect(tools).toHaveLength(index);
    expect(cleanups[0]).toHaveBeenCalledOnce();
    expect(cleanups[1]).toHaveBeenCalledTimes(index === 2 ? 1 : 0);
    for (const tool of tools) expect(await tool.execute({})).toEqual(unavailable);
    expect(call).not.toHaveBeenCalled();
    const register = vi.fn();
    registerVizFrontendTools(port, { signal: controller.signal, register, currentGrant: () => grant });
    expect(register).not.toHaveBeenCalled();
  });

  it('closes when an aborting registrar returns no remover', async () => {
    const { port } = live();
    const controller = new AbortController();
    const tools: VizFrontendTool[] = [];
    open(port, {
      signal: controller.signal,
      register(tool) {
        tools.push(tool);
        controller.abort();
      },
    });
    expect(tools).toHaveLength(1);
    expect(await tools[0]!.execute({})).toEqual(unavailable);
  });

  it('leaves a late native result unread when its grant was lost during the call', async () => {
    const { port } = live();
    let current: object | undefined = newGrant();
    const descriptor = vi.fn(Reflect.getOwnPropertyDescriptor);
    const late = new Proxy<VizToolResult>(selectionReply(), { getOwnPropertyDescriptor: descriptor });
    const registration = open({
      ...port,
      async call() {
        current = undefined;
        return late;
      },
    }, { currentGrant: () => current });
    expect(await registration.here.execute({})).toEqual(unavailable);
    expect(descriptor).not.toHaveBeenCalled();
  });

  it('keeps the old held callback inert across revoke and regrant, and admits the fresh callback', async () => {
    const { port } = live();
    let current: object | undefined = newGrant();
    const wait = hold();
    let native = 0;
    const wrapped = {
      ...port,
      async call(name: string, args: unknown) {
        native++;
        const response = await port.call(name, args);
        await wait.settled;
        return response;
      },
    };
    const { here } = open(wrapped, { currentGrant: () => current });
    const original = here.execute({});
    expect(native).toBe(1);
    current = undefined;
    current = newGrant();
    const fresh = open(port, { currentGrant: () => current });
    wait.release();
    expect(await original).toEqual(unavailable);
    expect(await here.execute({})).toEqual(unavailable);
    expect(native).toBe(1);
    expect(await fresh.here.execute({})).toMatchObject({ ok: true, activeSelections: [] });
  });

  it.each([1, 2, 3])('checks lifecycle again when grant callback %s reenters', async checkpoint => {
    const { port } = live();
    const call = vi.spyOn(port, 'call');
    const controller = new AbortController();
    const grant = newGrant();
    let checks = 0;
    let armed = false;
    const { here } = open(port, {
      signal: controller.signal,
      currentGrant() {
        if (armed && ++checks === checkpoint) controller.abort();
        return grant;
      },
    });
    armed = true;
    expect(await here.execute({})).toEqual(unavailable);
    expect(call).toHaveBeenCalledTimes(checkpoint === 1 ? 0 : 1);
  });
});
