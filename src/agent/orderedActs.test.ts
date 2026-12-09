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

  it('keeps native identity validation and audit gaps on an enrolled acts route with a budgeted overview', async () => {
    const ordinary = setup();
    const { session, reader, issue } = setup();
    const budgeted = vizAsTools(session, {
      acts: reader, overviewMaxBytes: 50,
      readPosition: () => ({ session, reader: 'local-agent', revision: '1', overviewPartSizes: true }),
    });
    const context = issue();
    const empty = { ...context, toolCallId: '' };
    const left = await ordinary.port.call(name, request, { ...ordinary.issue(), toolCallId: '' });
    const right = await budgeted.call(name, request, empty);
    expect(right).toEqual(left);
    expect(right).toMatchObject({ reason: 'PAYLOAD_INVALID', gap: { code: 'guard-failed', op: 'toolCall' } });
    expect(session.gaps()).toEqual([right.gap]);
    expect(reader.issue()).toBe(context.historyDeliveryId);

    const ambiguous = { of: ['acts', 'views'] };
    expect(await budgeted.call(name, ambiguous, empty)).toEqual(
      await ordinary.port.call(name, ambiguous, { ...ordinary.issue(), toolCallId: '' }),
    );
    expect(await budgeted.call(name, ambiguous, context)).toEqual(unavailable);
    const reply = await budgeted.call(name, request, context);
    expect(reply).toMatchObject({ status: 'ready', delivery: context.historyDeliveryId });
    expect(JSON.stringify(reply, null, 1)).toBe(reader.page(context.historyDeliveryId));

    for (const args of [{ of: ['views'] }, { since: 'x'.repeat(51) }]) {
      const refusal = await budgeted.call(name, args, empty);
      expect(refusal).toEqual({ ok: false, reason: 'OVERVIEW_REPLY_UNAVAILABLE' });
      expect(new TextEncoder().encode(JSON.stringify(refusal))).toHaveLength(50);
    }
    expect(session.gaps()).toHaveLength(2);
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
    // One byte more: the refusal is still delivered, its target left out and named, so reading goes on.
    const over = (await probe(exact + 'x')).result as { status: string; acts: Record<string, unknown>[] };
    expect(over).toMatchObject({ status: 'ready', boundary: 'done', acts: [{ kind: 'refused', op: 'renamePath', omitted: { target: 'too-large' } }] });
    expect(over.acts[0]).not.toHaveProperty('target');
  });
});
