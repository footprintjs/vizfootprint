/**
 * WHAT PREPARE READ IS FIXED AT PREPARE — and `call` still answers what the session answers.
 *
 *  P1 against an independent oracle: two sessions from one fixture. One is driven through `port.call`, the other
 *     straight through `session.dispatch` with the act built by hand. Over a generated set of calls (values a
 *     session holds, and values it refuses: a function, a symbol, nested arrays, dates, objects, a getter on an
 *     object property and on an array element), the answers and the logs are equal.
 *  P4 held: arguments, context and the handed-out act edited between prepare and land change nothing the session
 *     receives (generated), and the reviewer's two cases stay pinned with their exact inputs.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDashboard, vizAsTools } from './index.js';
import type { DispatchAction, InteractionSession } from '../session/index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import type { VizToolCallContext } from './index.js';
import { landPrepared } from './prepared.js';

const fresh = (): InteractionSession => buildDashboard(makeDashboardDef()).createSession();

/** Issued ids differ between two sessions by design; everything else must be equal. */
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
const text = (value: unknown): string => String(JSON.stringify(value)).replace(UUID, '<id>');
const logOf = (session: InteractionSession) => text({ commits: session.commits('anywhere'), gaps: session.gaps(), cursor: session.cursor() });

/** A small seeded generator (mulberry32), so a generated case that fails is the same case next run. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A value of every kind a model's call may carry, nested to `depth`. */
function valueOf(random: () => number, depth = 0): unknown {
  const kinds: (() => unknown)[] = [
    () => ['Casual', 'Formal', 'Party', 'Work', 'Summer', 'nope'][Math.floor(random() * 6)],
    () => Math.floor(random() * 200) - 20,
    () => random() < 0.5,
    () => null,
    () => undefined,
    () => () => 1,
    () => Symbol('s'),
    () => new Date(Date.UTC(2026, 0, 1 + Math.floor(random() * 30))),
    () => Array.from({ length: Math.floor(random() * 3) }, () => (depth < 2 ? valueOf(random, depth + 1) : 1)),
    () => ({ nested: depth < 2 ? valueOf(random, depth + 1) : 'deep' }),
    // a getter, on an object property and on an array element: each answers what it holds, as data would
    () => {
      const held = depth < 2 ? valueOf(random, depth + 1) : 'deep';
      return { get nested() { return held; } };
    },
    () => {
      const held = depth < 2 ? valueOf(random, depth + 1) : 'deep';
      return Object.defineProperty(['first', 'second'], 1, { get: () => held, enumerable: true });
    },
  ];
  return kinds[Math.floor(random() * kinds.length)]!();
}

/** What the session answered, or what it threw, as text: the port's answer is compared with it. */
async function settledText(run: () => unknown): Promise<string> {
  try {
    return text(await run());
  } catch (error) {
    return text({ threw: String(error) });
  }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-01-02T03:04:05Z'));
});
afterEach(() => vi.useRealTimers());

describe('P1 — `port.call` against `session.dispatch`, the act built by hand', () => {
  for (const seed of [1, 2, 3, 20261209]) {
    it(`seed ${seed}: 60 generated selects answer alike and leave the logs alike`, async () => {
      const random = seeded(seed);
      const viaPort = fresh();
      const viaSession = fresh();
      const port = vizAsTools(viaPort);
      for (let n = 0; n < 60; n += 1) {
        const viewId = ['scatter', 'bar', 'ghost'][Math.floor(random() * 3)]!;
        const field = ['category', 'price', 'rating', 'nope'][Math.floor(random() * 4)]!;
        const value = valueOf(random);
        const intent = random() < 0.3 ? `turn ${n}` : undefined;
        const args = { verb: 'select', viewId, field, value, ...(intent !== undefined ? { intent } : {}) };
        const action = {
          verb: 'select', viewId, field, value,
          cause: { requestedBy: 'agent', computedBy: 'agent', ...(intent !== undefined ? { intent } : {}) },
        } as DispatchAction;
        const asPort = JSON.parse(await settledText(() => port.call('viz.dispatch', args))) as Record<string, unknown>;
        const asSession = JSON.parse(await settledText(() => viaSession.dispatch(action, { as: 'agent' }))) as Record<string, unknown>;
        const where = `call ${n}: ${text(args)}`;
        if ('threw' in asSession) {
          expect(asPort, where).toEqual(asSession);
        } else {
          expect(asPort['ok'], where).toBe(asSession['ok']);
          expect(asPort['ok'] === true ? asPort['commit'] : asPort['gap'], where).toEqual(asSession['ok'] === true ? asSession['commit'] : asSession['rejection']);
        }
        expect(logOf(viaPort), where).toBe(logOf(viaSession));
      }
    });
  }
});

describe('P4 — what prepare read is held', () => {
  it('the reviewer\'s case: `values: [\'Casual\']`, then `args.values.push(\'Formal\')` before the land, lands `[\'Casual\']`', async () => {
    const session = fresh();
    const port = vizAsTools(session);
    const args = { verb: 'select', viewId: 'scatter', field: 'category', values: ['Casual'] };
    const prepared = await port.prepare('viz.dispatch', args);
    args.values.push('Formal');
    if (prepared.status !== 'ready') throw new Error('expected a ready call');
    expect((prepared.act as { values: unknown }).values).toEqual(['Casual']);
    expect(Object.isFrozen((prepared.act as { values: unknown }).values)).toBe(true);
    await prepared.land();
    expect(session.commits('anywhere')).toMatchObject([{ value: { values: ['Casual'] } }]);
  });

  it('the reviewer\'s case: `values` with a getter at index 1, then `values[0] = \'Party\'`: the act and the session keep `Casual`', async () => {
    const session = fresh();
    const values: unknown[] = ['Casual', 'Work'];
    Object.defineProperty(values, 1, { get: () => 'Work', enumerable: true });
    const prepared = await vizAsTools(session).prepare('viz.dispatch', { verb: 'select', viewId: 'scatter', field: 'category', values });
    values[0] = 'Party';
    if (prepared.status !== 'ready') throw new Error('expected a ready call');
    const held = (prepared.act as unknown as { values: unknown[] }).values;
    expect(held).not.toBe(values);
    expect(Object.isFrozen(held)).toBe(true);
    expect([...held]).toEqual(['Casual', 'Work']);
    await prepared.land();
    expect(session.commits('anywhere')).toMatchObject([{ value: { values: ['Casual', 'Work'] } }]);
  });

  it('the reviewer\'s case: `value: () => 1` answers the guard-failed gap `call` answered, never a DataCloneError', async () => {
    const asPrepared = fresh();
    const asCalled = fresh();
    const args = { verb: 'select', viewId: 'scatter', field: 'category', value: () => 1 };
    const prepared = await vizAsTools(asPrepared).prepare('viz.dispatch', args);
    if (prepared.status !== 'refused') throw new Error('expected a refused call');
    expect(prepared.result).toMatchObject({ ok: false, verb: 'select', gap: { code: 'guard-failed' } });
    expect(text(prepared.result)).toBe(text(await vizAsTools(asCalled).call('viz.dispatch', args)));
    expect(logOf(asPrepared)).toBe(logOf(asCalled));
  });

  it('generated: args, context and the act edited between prepare and land change nothing the session receives', async () => {
    const random = seeded(7);
    for (let round = 0; round < 60; round += 1) {
      const session = fresh();
      const plain = fresh();
      const port = vizAsTools(session);
      const nested = [[random() < 0.5 ? 'Casual' : 'Work'], new Date(Date.UTC(2026, 0, 1 + round))];
      const sent: Record<string, unknown> = [
        () => ({ verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 60 + round] }),
        () => ({ verb: 'select', viewId: 'scatter', field: 'category', values: ['Casual', 'Work'].slice(0, 1 + (round % 2)) }),
        () => ({ verb: 'select', viewId: 'scatter', field: 'category', value: nested }),
        () => ({ verb: 'annotate', target: 'scatter', note: `note ${round}` }),
      ][round % 4]!();
      const context: Record<string, unknown> = { toolCallId: `call-${round}`, runId: 'run-1', correlationId: 'turn' };
      const asSent = structuredClone(sent);
      const prepared = await port.prepare('viz.dispatch', sent, context as unknown as VizToolCallContext);
      const act = prepared.status === 'ready' ? structuredClone(prepared.act) : undefined;
      const seen = vi.spyOn(session, 'dispatch');
      const edits: (() => void)[] = [
        () => { sent['viewId'] = 'bar'; sent['target'] = 'bar'; },
        () => { (sent['range'] as unknown[] | undefined)?.push(1); (sent['values'] as unknown[] | undefined)?.push('Party'); },
        () => { (nested[0] as string[]).push('Party'); (nested[1] as Date).setUTCFullYear(1999); },
        () => { delete sent['verb']; sent['note'] = 'changed'; },
        () => { context['toolCallId'] = 'changed'; context['correlationId'] = 'changed'; },
        () => {
          const handed = prepared.status === 'ready' ? prepared.act as unknown as Record<string, unknown> : {};
          for (const key of Object.keys(handed)) {
            try { handed[key] = 'changed'; } catch { /* frozen */ }
          }
        },
      ];
      for (const edit of edits) if (random() < 0.6) edit();
      // a nested value is no plain value: that call was refused at `prepare`, and its answer is held like any other
      expect(prepared.status).toBe(round % 4 === 2 ? 'refused' : 'ready');
      const result = await landPrepared(prepared);
      if (prepared.status === 'ready') {
        expect(seen.mock.calls[0]?.[0]).toEqual(act);
        expect(seen.mock.calls[0]?.[1]).toEqual({ as: 'agent', agentCall: { toolCallId: `call-${round}`, runId: 'run-1' } });
      } else expect(seen).not.toHaveBeenCalled();
      const expected = await vizAsTools(plain).call('viz.dispatch', asSent, { toolCallId: `call-${round}`, runId: 'run-1', correlationId: 'turn' });
      expect(text(result)).toBe(text(expected));
      expect(logOf(session)).toBe(logOf(plain));
    }
  });
});

describe('two exotic inputs the held copy reads differently from a reader that reaches them directly', () => {
  it('a context given as a Proxy that answers only `get` is read as empty: the call answers PAYLOAD_INVALID', async () => {
    const context = new Proxy({}, { get: (_target, key) => (key === 'toolCallId' ? 'call-1' : undefined) }) as VizToolCallContext;
    const result = await vizAsTools(fresh()).call('viz.dispatch', { verb: 'annotate', target: 'scatter', note: 'n' }, context);
    expect(result).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID' });
  });

  it('arguments given as such a Proxy are read as empty too, as argument admission always read them', async () => {
    const args = new Proxy({}, { get: (_target, key) => (key === 'verb' ? 'annotate' : undefined) });
    const result = await vizAsTools(fresh()).call('viz.dispatch', args);
    expect(result).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID', detail: expect.stringContaining('verb must be one of') });
  });

  it('a Proxy nested in the arguments lands as its target\'s data, where the session reached directly throws', async () => {
    // a Proxy whose `get` throws for an element: the copy reads its elements from their descriptors, as data
    const nested = () => new Proxy(['Casual'], {
      get: (target, key, receiver) => {
        if (key === 'length' || typeof key === 'symbol') return Reflect.get(target, key, receiver);
        throw new Error('the caller\'s trap ran');
      },
    });
    const viaPort = await vizAsTools(fresh()).call('viz.dispatch', { verb: 'select', viewId: 'scatter', field: 'category', values: nested() });
    expect(viaPort).toMatchObject({ ok: true, commit: { value: { values: ['Casual'] } } });
    const direct = fresh();
    const action = { verb: 'select', viewId: 'scatter', field: 'category', values: nested(), cause: { requestedBy: 'agent', computedBy: 'agent' } } as DispatchAction;
    await expect(Promise.resolve().then(() => direct.dispatch(action, { as: 'agent' }))).rejects.toThrow('the caller\'s trap ran');
  });
});
