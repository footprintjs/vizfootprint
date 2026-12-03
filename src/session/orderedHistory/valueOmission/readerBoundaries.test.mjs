import { expect, it } from 'vitest';
import { openOrderedHistory, openValueOmissionReader } from 'vizfootprint/session';
import { create, identity, memoryStore, other } from '../undo/public.fixture.mjs';
import { openOrdinaryCutReader } from '../reader.js';

const unavailable = { status: 'unavailable' };

function host(history, store, decide) {
  const grant = { session:history.session, reader:'reader', revision:'policy', proofIdentity:'proof', decide };
  const endpoint = {};
  return openValueOmissionReader(history, store, () => grant, {
    format:'value-omission',version:1, receiver:endpoint, currentReceiver:() => endpoint,
    inboxId:'inbox', hasApplied:() => false, openPartition:() => true,
  });
}

it('leaves a crossed window policy unchanged before offering an omission page', async () => {
  const history = openOrderedHistory(create(), identity);
  expect((await other(history.session)).ok).toBe(true);
  const stored = memoryStore();
  expect(host(history, stored, () => ({ act:true })).qualify()).toBe('ready');
  const [key, row] = stored.snapshot()[0];
  const crossed = memoryStore([[key, {
    ...row, state:{ ...row.state, window:{ ...row.state.window, binding:'another policy' } },
  }]]);
  const before = crossed.snapshot();
  expect(host(history, crossed, () => ({ act:true })).qualify()).toBe('unavailable');
  expect(crossed.snapshot()).toEqual(before);
});

it.each(['projection', 'publication'])('withholds the page if policy changes at %s', async boundary => {
  const history = openOrderedHistory(create(), identity);
  expect((await other(history.session)).ok).toBe(true);
  const store = memoryStore();
  let reads = 0, withdrawAt = Infinity;
  const reader = host(history, store, () => ++reads >= withdrawAt
    ? {}
    : { act:true, value:true });
  expect(reader.qualify()).toBe('ready');
  const id = reader.issue();
  const before = store.snapshot();
  withdrawAt = reads + (boundary === 'projection' ? 1 : 2);
  expect(JSON.parse(reader.page(id))).toEqual(unavailable);
  expect(store.snapshot()).toEqual(before);
  withdrawAt = Infinity;
  expect(JSON.parse(reader.page(id))).toMatchObject({ status:'ready', delivery:id, acts:[{value:'B'}] });
});

it('requires the exact witnessed span and ordinary ready body before calling inbox recovery', async () => {
  const history = openOrderedHistory(create(), identity);
  expect((await other(history.session)).ok).toBe(true);
  const grant = { session:history.session, reader:'reader', revision:'policy', proofIdentity:'proof', allows:() => true };
  const store = memoryStore();
  let attempts = 0, applicationChecks = 0;
  const recovery = {
    mayCreatePage() {
      if (++attempts === 1) throw Error('inbox temporarily unreadable');
      return true;
    },
    hasApplied() { applicationChecks++; return true; },
  };
  const open = durable => openOrdinaryCutReader(history, durable, () => grant, recovery).reader;
  const reader = open(store);
  expect(reader.qualify()).toBe('ready');
  const id = reader.issue();
  const before = store.snapshot();
  expect(JSON.parse(reader.page(id))).toEqual(unavailable);
  expect(store.snapshot()).toEqual(before);

  const [key, row] = before[0];
  const lost = memoryStore([[key, {
    ...row, state:{ ...row.state, window:{ ...row.state.window, cut:2, verified:2, witness:undefined } },
  }]]);
  const crossed = lost.snapshot();
  expect(JSON.parse(open(lost).page(id))).toEqual(unavailable);
  expect(attempts).toBe(1);
  expect(lost.snapshot()).toEqual(crossed);

  const page = reader.page(id);
  expect(JSON.parse(page)).toMatchObject({status:'ready', delivery:id});
  const [, pending] = store.snapshot()[0];
  pending.state.window.pending.body = '{}';
  const badBody = memoryStore([[key, pending]]);
  expect(open(badBody).accept(id)).toBe('unavailable');
  expect(badBody.snapshot()).toEqual([[key, pending]]);
  expect(applicationChecks).toBe(0);
});
