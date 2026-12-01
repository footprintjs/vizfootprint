import { describe, expect, it } from 'vitest';
import { buildDashboard, vizAsTools } from './index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import { openHistoryReader, openOrderedHistory, type ReaderStore, type ReaderState } from '../session/index.js';

const name = 'viz.whats_here';
const request = { of: ['acts'] };
const unavailable = { status: 'unavailable' };

function setup() {
  const session = buildDashboard(makeDashboardDef()).createSession();
  const history = openOrderedHistory(session, { stream: 'demo', generation: 'one', dataRevision: '1' });
  const grant = { session, reader: 'local-agent', revision: '1', allows: () => true };
  let state: ReaderState | undefined;
  const store: ReaderStore = { transaction: (_key, apply) => apply({
    read: () => state, write: next => { state = next; },
    accepted: () => undefined, rememberAcceptance: () => {},
  }) };
  const reader = openHistoryReader(history, store, () => grant);
  const port = vizAsTools(session, { acts: reader });
  function issue() {
    expect(reader.qualify()).toBe('ready');
    const historyDeliveryId = reader.issue()!;
    return { toolCallId: 'call-1', historyDeliveryId };
  }
  return { session, reader, port, issue };
}

describe('opt-in ordered acts at the agent entry', () => {
  it('serves the outstanding page on its own session and leaves acceptance to the host', async () => {
    const { session, reader, port, issue } = setup();
    const off = vizAsTools(session);
    const context = issue();
    const id = context.historyDeliveryId;
    const read = () => port.call(name, request, context);
    expect(await read()).toEqual({ status: 'ready', delivery: id, boundary: 'done', acts: [] });
    expect(JSON.stringify(await read(), null, 1)).toBe(reader.page(id));
    expect(port.tools()).toEqual(off.tools());
    expect(await port.call(name)).toEqual(await off.call(name));
    expect(await off.call(name, request, context)).toMatchObject({ ok: false });
    expect(await port.call(name, request)).toEqual(unavailable);
    expect(await port.call(name, { ...request, historyDeliveryId: id }, context)).toEqual(unavailable);
    expect(await port.call(name, { of: ['acts', 'views'] }, context)).toEqual(unavailable);
    expect(await port.call(name, { ...request, since: 'cursor' }, context)).toEqual(unavailable);
    const other = buildDashboard(makeDashboardDef()).createSession();
    expect(await vizAsTools(other, { acts: reader }).call(name, request, context)).toEqual(unavailable);
    const unreadable = { get of() { throw Error('accessor was invoked'); } };
    expect(await port.call(name, unreadable, context)).toEqual(unavailable);
    expect(reader.issue()).toBe(id);
    expect(reader.accept(id)).toBe('accepted');
    expect(await read()).toEqual(unavailable);
  });

  it('preserves complete UTF-8 page admission through the public tool', async () => {
    async function probe(target: string) {
      const { session, reader, port, issue } = setup();
      expect(session.renamePath(target, 'unused', 'user').ok).toBe(false);
      const context = issue();
      const result = await port.call(name, request, context);
      const body = JSON.stringify(result, null, 1);
      expect(body).toBe(reader.page(context.historyDeliveryId));
      return { result, bytes: new TextEncoder().encode(body).length };
    }
    const room = 8192 - (await probe('x')).bytes + 1;
    const exact = '漢'.repeat(Math.floor(room / 3)) + 'x'.repeat(room % 3);
    const atLimit = await probe(exact);
    expect(atLimit.bytes).toBe(8192);
    expect(atLimit.result).toMatchObject({ status: 'ready', acts: [{ target: exact }] });
    expect((await probe(exact + 'x')).result).toEqual({ status: 'unavailable', reason: 'entry-too-large' });
  });
});
