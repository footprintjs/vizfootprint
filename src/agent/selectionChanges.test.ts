import { describe, expect, it, vi } from 'vitest';
import { buildDashboard, vizAsTools, type SelectionHistoryGrant } from 'vizfootprint/agent';
import { makeDashboardDef } from '../session/dashboard.fixture.js';

function setup() {
  const session = buildDashboard(makeDashboardDef()).createSession();
  const grant: SelectionHistoryGrant = {
    session, revision: 'v1', reader: 'agent',
    allows: (view, field) => view === 'bar' && field === 'category',
  };
  const port = vizAsTools(session, { as: 'agent', selectionHistory: () => grant });
  return { session, grant, port, history: port.selectionHistory };
}

describe('the public agent entry’s optional selection history', () => {
  it('keeps ordinary discovery and deltas independent of the fixed opt-in tool', async () => {
    const { session, grant, port, history } = setup();
    const ordinary = vizAsTools(session, { as: 'agent' });
    expect(ordinary.selectionHistory).toBeUndefined();
    const menu = ordinary.tools();
    expect(port.tools().slice(0,-1)).toEqual(menu);
    expect(port.tools().at(-1)?.name).toBe(history.name);
    expect((await ordinary.call(history.name)).reason).toBe('UNKNOWN_TOOL');
    const first = await ordinary.call('viz.whats_here');
    expect(await port.call('viz.whats_here')).toEqual(first);
    const marker = JSON.parse(history.read()).to;
    const landed = await session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Casual',
      cause: { requestedBy: 'user', computedBy: 'user' } });
    expect(landed.ok).toBe(true);
    const result = await port.call(history.name, { after: marker });
    expect(result.entries).toMatchObject([{ commitId: 's1', value: 'Casual', requestedBy: 'user' }]);
    expect(result.changedByOthers).toEqual(['s1']);
    expect(await port.call('viz.whats_here', { since:first.asOf })).toEqual(await ordinary.call('viz.whats_here', { since:first.asOf }));
    const other = vizAsTools(session, { namespace: 'a b', as:'agent', selectionHistory: () => grant });
    expect(other.selectionHistory.name).toBe('a_b.selection_changes');
    expect(JSON.parse(other.selectionHistory.read({ after: marker })).reason).toBe('baseline-unavailable');
    expect((await port.call('missing')).tools).toEqual(port.tools().map(t=>t.name));
    history.dispose();
    expect(JSON.parse(history.read()).rebaselineAvailable).toBe(false);
    expect(port.tools().slice(0,-1)).toEqual(menu);
  });

  it('accepts only the two JSON operations and keeps identity and grants with the host', async () => {
    const { history, port } = setup();
    const get = vi.fn(()=>'rebaseline');
    for (const args of [null, [], 1, {other:1}, {mode:'no'}, {mode:'rebaseline',after:'x'},
        {after:1}, {mode:undefined}, {reader:'agent'}, Object.create({after:'x'}),
        Object.defineProperty({}, 'mode', {get}), { [Symbol('key')]: true }]) {
      expect(JSON.parse(history.read(args))).toMatchObject({ok:false,reason:'PAYLOAD_INVALID'});
    }
    expect(get).not.toHaveBeenCalled();
    const invalid = await port.call(history.name, {}, {toolCallId:''});
    expect(invalid.reason).toBe('PAYLOAD_INVALID');
    const reset = JSON.parse(history.read({mode:'rebaseline'}));
    expect(reset.pastHistoryRead).toBe(false);
    const reply = JSON.parse(history.read(Object.assign(Object.create(null),{mode:'changes',after:reset.baseline})));
    expect(reply.entries).toEqual([]);
    expect(JSON.parse(history.read({after:'x'.repeat(10000)})).reason).toBe('invalid-baseline');
  });

  it('binds authority to this session and acting principal for the life of the registration', () => {
    const { session, grant } = setup();
    for (const bad of [undefined, {...grant, reader:'user' as const}]) {
      const port = vizAsTools(session,{as:'agent',selectionHistory:()=>bad});
      expect(JSON.parse(port.selectionHistory.read())).toMatchObject({reason:'history-not-authorized',rebaselineAvailable:false});
    }
    let active: SelectionHistoryGrant | undefined = grant;
    const port = vizAsTools(session,{as:'agent',selectionHistory:()=>active});
    const marker = JSON.parse(port.selectionHistory.read()).to;
    active = undefined;
    expect(JSON.parse(port.selectionHistory.read({after:marker})).reason).toBe('history-not-authorized');
    active = grant;
    expect(JSON.parse(port.selectionHistory.read({mode:'rebaseline'})).rebaselineAvailable).toBe(false);
  });

  it('grants access only to the exact live session, including when two labels match', async () => {
    const first = setup();
    const second = setup();
    expect(first.session.id).toBe(second.session.id);
    expect(first.session).not.toBe(second.session);
    const refused = vizAsTools(second.session, { as: 'agent', selectionHistory: () => first.grant });
    const expected = { status: 'unavailable', reason: 'history-not-authorized', rebaselineAvailable: false };
    expect(JSON.parse(refused.selectionHistory.read())).toMatchObject(expected);
    expect(await refused.call(refused.selectionHistory.name, { mode: 'rebaseline' })).toMatchObject(expected);
    for (const { port, history } of [first, second]) {
      expect(JSON.parse(history.read()).status).toBe('ready');
      expect(await port.call(history.name, { mode: 'rebaseline' })).toMatchObject({ status: 'rebaselined' });
    }
  });

  it('refuses uninspectable input on both read paths and keeps the port usable', async () => {
    const { history, port } = setup();
    const invalid = history.read(null);
    expect(JSON.parse(invalid).reason).toBe('PAYLOAD_INVALID');
    const revoked = Proxy.revocable({}, {});
    revoked.revoke();
    const inaccessible = () => { throw Error('host input unavailable'); };
    const inputs = [revoked.proxy, new Proxy({}, { getPrototypeOf: inaccessible }),
      new Proxy({}, { ownKeys: inaccessible }), new Proxy({}, { getOwnPropertyDescriptor: inaccessible })];
    for (const input of inputs) {
      expect(history.read(input)).toBe(invalid);
      expect(await port.call(history.name, input)).toEqual(JSON.parse(invalid));
    }
    const marker = JSON.parse(history.read({ mode: 'rebaseline' })).baseline;
    expect(await port.call(history.name, { after: marker })).toMatchObject({ status: 'ready', entries: [] });
  });
});
