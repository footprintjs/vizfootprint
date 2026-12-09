/**
 * WHAT A PORT SERVES IS WHAT IT NAMES (`./servedAnswer.ts`): every port serves the JSON value of the answer, so the
 * name a delta states for its base is the name of the answer the caller holds, in process and over the wire.
 *
 * "Before" is 19787b0: the ordinary and read-grant ports named the JSON they kept and handed the caller the raw object.
 *
 * | # | port                     | act before the held answer                                    | held, in process (before)                      | after                                   |
 * |---|--------------------------|---------------------------------------------------------------|------------------------------------------------|-----------------------------------------|
 * | 1 | ordinary                 | `filter price [60, Infinity]`                                 | refused: "its content gives another name"      | refused AT THE DOOR since the one rule for a range's ends: an end is finite (`[60, null]` reads "at least 60") |
 * | 2 | ordinary                 | `filter price [NaN, 130]`                                     | refused, the same false sentence               | refused at the door: an end is a number |
 * | 3 | ordinary                 | `select price NaN` over rows that hold NaN (untyped rows)     | refused, the same false sentence               | admitted                                |
 * | 4 | read grant               | 1 to 3                                                        | refused, the same false sentence               | admitted                                |
 * | 5 | byte budget              | 1 to 3                                                        | admitted (it already served the JSON value)    | admitted                                |
 * | 6 | every port, over the wire| 1 to 3, both values through `JSON.stringify` / `JSON.parse`   | admitted                                       | admitted                                |
 * | 7 | GENERATED, every port (plain, actors, read grant, read grant with actors, budget, path origins) | 10 acts drawn from a table with non-finite and `-0` bounds | — | the name a delta states is the name of the answer served before it; the door admits it in process; every served answer is a JSON value |
 * | 8 | ordinary, read grant     | two reads                                                     | `links`, `keys`, `relations`, `engines`, `parts` were the same frozen objects on every read | fresh, unfrozen, not shared; a caller's edit reaches no later answer |
 */
import { describe, expect, it } from 'vitest';
import { applySurfaceDelta, buildDashboard, vizAsTools } from 'vizfootprint/agent';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import { allow, fresh } from '../session/orderedHistory/pathOrigin/public.fixture.mjs';
import { answerName } from './answerName.js';
import { asServed } from './servedAnswer.js';

const text = JSON.stringify;
const wire = value => JSON.parse(text(value));
const here = (port, args) => port.call('viz.whats_here', args);
const positionOf = answer => answer.basis.readPosition ?? answer.asOf;

/** Paths where a value is not what JSON carries: a non-finite number, `-0`, `undefined`, a frozen or non-plain object. */
function notJson(value, path = '$', out = []) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || Object.is(value, -0)) out.push(`${path} = ${String(Object.is(value, -0) ? '-0' : value)}`);
  } else if (value === undefined || typeof value === 'function' || typeof value === 'bigint') {
    out.push(`${path} is ${typeof value}`);
  } else if (typeof value === 'object' && value !== null) {
    if (Object.isFrozen(value)) out.push(`${path} is frozen`);
    if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype) out.push(`${path} is not plain`);
    for (const [key, inner] of Object.entries(value)) notJson(inner, `${path}.${key}`, out);
  }
  return out;
}

/** A dashboard over untyped rows, one of which holds NaN (the reviewer's third case). */
const nanRows = () => ({
  data: { data: { rows: [{ category: 'A', price: 10 }, { category: 'B', price: 20 }, { category: 'A', price: 30 }, { category: 'C', price: Number.NaN }] } },
  defaultTable: 'data',
  actors: { bar: { actor: 'user' }, scatter: { actor: 'user' } },
  encodings: [
    { viewId: 'bar', chartKind: 'bar', channels: ['x'], initial: { x: 'category' } },
    { viewId: 'scatter', chartKind: 'scatter', channels: ['x', 'y'], initial: { x: 'price', y: 'price' } },
  ],
});

const grantFor = (session, extra = {}) => Object.freeze({ session, reader: 'reader', revision: session.revision, ...extra });
const PORTS = {
  ordinary: { open: session => vizAsTools(session), form: [] },
  'read grant': { open: session => { const grant = grantFor(session); return vizAsTools(session, { readPosition: () => grant }); }, form: [] },
  'byte budget': {
    open: session => { const grant = grantFor(session, { overviewPartSizes: true }); return vizAsTools(session, { overviewMaxBytes: 1_000_000, readPosition: () => grant }); },
    form: [{ budgetedOverview: true }],
  },
};
const CASES = {
  'select price NaN over rows that hold NaN': { def: nanRows, act: { verb: 'select', viewId: 'scatter', field: 'price', value: Number.NaN }, then: 'bar' },
};
const reencode = { scatter: { verb: 'reencode', viewId: 'scatter', channel: 'x', field: 'rating' }, bar: { verb: 'select', viewId: 'bar', field: 'category', value: 'A' } };

// CHANGED ON PURPOSE (one rule for a range's two ends): cases 1 and 2 were admitted; a non-finite end is refused now
describe('1 and 2 · a range with a non-finite end never lands: no held answer can come from one', () => {
  for (const [port, { open }] of Object.entries(PORTS)) {
    it.each([
      [[60, Number.POSITIVE_INFINITY], 'the high end is infinite (Infinity) — a bound is a finite number, with null for no bound on that side: [60, null] reads \\"at least 60\\"'],
      [[Number.NaN, 130], 'the low end is not a number (NaN)'],
    ])(`${port}: filter price %j is refused in words`, async (range, says) => {
      const session = buildDashboard(makeDashboardDef()).createSession({ as: 'agent' });
      const refused = await open(session).call('viz.dispatch', { verb: 'filter', viewId: 'scatter', field: 'price', range });
      expect(text(refused)).toContain(says);
      expect(session.log.records).toHaveLength(0);
    });
  }
});

describe('3 to 6 · a held answer that came from a non-finite act takes the delta made from it, in process and over the wire', () => {
  for (const [port, { open, form }] of Object.entries(PORTS)) {
    for (const [label, { def, act, then }] of Object.entries(CASES)) {
      it(`${port}: ${label}`, async () => {
        const session = buildDashboard(def()).createSession({ as: 'agent' });
        const reader = open(session);
        expect(await reader.call('viz.dispatch', act)).toMatchObject({ ok: true });
        const held = await here(reader);
        // the held answer is the JSON value: the non-finite bound or value reads `null`, as the wire carries it
        expect(notJson(held)).toEqual([]);
        expect(text(held)).toContain('null');
        expect(await reader.call('viz.dispatch', reencode[then])).toMatchObject({ ok: true });
        const delta = await here(reader, { since: positionOf(held) });
        expect(delta.since).toMatchObject({ served: 'delta', madeFrom: answerName(held) });
        const now = await here(reader);
        const inProcess = applySurfaceDelta(held, delta, ...form);
        expect(inProcess.ok ? null : inProcess.detail).toBe(null);
        const overTheWire = applySurfaceDelta(wire(held), wire(delta), ...form);
        expect(text(overTheWire)).toBe(text(inProcess));
        // what the door rebuilt is the whole answer the port serves now (a budgeted port marks its rebuilt answer complete)
        const { overviewCoverage: _rebuilt, ...rebuilt } = inProcess.answer;
        const { overviewCoverage: _served, ...served } = now;
        expect(text(rebuilt)).toBe(text(served));
      });
    }
  }
});

describe('7 · GENERATED: on every port, the name a delta states is the name of the answer served before it', () => {
  const ACTS = [
    { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, Number.POSITIVE_INFINITY] },
    { verb: 'filter', viewId: 'scatter', field: 'price', range: [Number.NEGATIVE_INFINITY, 90] },
    { verb: 'filter', viewId: 'scatter', field: 'price', range: [Number.NaN, 130] },
    { verb: 'filter', viewId: 'scatter', field: 'price', range: [-0, 100] },
    { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 100] },
    { verb: 'select', viewId: 'scatter', field: 'price', value: -0 },
    { verb: 'reencode', viewId: 'scatter', channel: 'x', field: 'rating' },
    { verb: 'reencode', viewId: 'scatter', channel: 'x', field: 'price' },
  ];
  const plainDef = () => ({
    data: { data: { rows: [{ id: 'a', price: 65, rating: 1, category: 'A' }, { id: 'b', price: 80, rating: 2, category: 'B' },
      { id: 'c', price: -0, rating: 3, category: 'B' }, { id: 'd', price: Number.NaN, rating: Number.POSITIVE_INFINITY, category: 'C' }] } },
    defaultTable: 'data',
    actors: { scatter: { actor: 'user' }, other: { actor: 'user' } },
    encodings: [
      { viewId: 'scatter', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'price', y: 'rating' } },
      { viewId: 'other', chartKind: 'bar', channels: ['x'], initial: { x: 'category' } },
    ],
  });
  const KINDS = {
    plain: async () => { const session = buildDashboard(plainDef()).createSession({ as: 'agent' }); return { port: vizAsTools(session), form: [] }; },
    'plain with actors': async () => {
      const session = buildDashboard(plainDef()).createSession({ as: 'agent' });
      return { port: vizAsTools(session, { selectionActors: true }), form: [] };
    },
    'read grant': async () => { const session = buildDashboard(plainDef()).createSession({ as: 'agent' }); return { port: PORTS['read grant'].open(session), form: [] }; },
    'read grant with actors': async () => {
      const session = buildDashboard(plainDef()).createSession({ as: 'agent' });
      const grant = grantFor(session, { selectionActors: true });
      return { port: vizAsTools(session, { readPosition: () => grant, selectionActors: true }), form: [] };
    },
    'byte budget': async () => { const session = buildDashboard(plainDef()).createSession({ as: 'agent' }); return { port: PORTS['byte budget'].open(session), form: [{ budgetedOverview: true }] }; },
    'path origins': async () => {
      const { history } = await fresh();
      const grant = allow(history);
      return { port: vizAsTools(history.session, { pathEventOrigins: true, readPosition: () => grant }), form: [] };
    },
  };

  for (const [kind, open] of Object.entries(KINDS)) {
    it(kind, async () => {
      const { port, form } = await open();
      let seed = kind.length * 7919;
      const pick = () => { seed = (Math.imul(seed, 1_103_515_245) + 12_345) >>> 0; return seed % ACTS.length; };
      let held = await here(port);
      let deltas = 0;
      for (let step = 0; step < 10; step += 1) {
        expect(notJson(held)).toEqual([]);
        expect(answerName(held)).toBe(answerName(wire(held)));
        await port.call('viz.dispatch', ACTS[pick()]);
        const reply = await here(port, { since: positionOf(held) });
        if (reply.since?.served === 'delta') {
          deltas += 1;
          expect(reply.since.madeFrom).toBe(answerName(held));
          const rebuilt = applySurfaceDelta(held, reply, ...form);
          expect(rebuilt.ok ? null : rebuilt.detail).toBe(null);
          held = rebuilt.answer;
        } else {
          held = await here(port);
        }
      }
      expect(deltas).toBeGreaterThan(5);
    });
  }
});

describe('8 · a served answer is the caller’s own: fresh, unfrozen, shared with nothing', () => {
  for (const port of ['ordinary', 'read grant']) {
    it(port, async () => {
      const session = buildDashboard(makeDashboardDef()).createSession({ as: 'agent' });
      const reader = PORTS[port].open(session);
      const one = await here(reader);
      const two = await here(reader);
      for (const part of ['links', 'keys', 'relations', 'engines', 'parts']) {
        expect([part, one[part] === two[part], Object.isFrozen(one[part])]).toEqual([part, false, false]);
      }
      // within one answer too: `encodings` and the views' own encodings are separate values
      expect(notJson(one)).toEqual([]);
      const before = text(two);
      one.parts.push('a caller’s edit');
      one.links.views = [];
      expect(text(await here(reader))).toBe(before);
    });
  }
});

describe('asServed', () => {
  it('is the JSON value of the whole answer and its bytes: one stringify, one parse', () => {
    const inner = Object.freeze({ shared: true });
    const whole = Object.freeze({ asOf: 'o-1', basis: { asOf: 'o-1' }, ok: true, open: [60, Number.POSITIVE_INFINITY], nan: Number.NaN, zero: -0, gone: undefined, a: inner, b: inner });
    const served = asServed(whole);
    expect(served.bytes).toBe(text(whole));
    expect(served.bytes).toBe(text(served.full));
    expect(served.full).toEqual({ asOf: 'o-1', basis: { asOf: 'o-1' }, ok: true, open: [60, null], nan: null, zero: 0, a: { shared: true }, b: { shared: true } });
    expect(Object.is(served.full.zero, 0)).toBe(true);
    expect(served.full.a).not.toBe(served.full.b);
    expect(notJson(served.full)).toEqual([]);
  });
});
