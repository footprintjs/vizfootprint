import { expect, it, vi } from 'vitest';
import { openWalkSelectionReader } from '../index.js';
import type { WalkSelectionAsk } from './authority.js';
import * as preparing from './prepareWalk.js';
import { selectWalk, walkSession, edges } from './fixture.coverage.helpers.js';

const tool = 'viz.selection_value';
const refused = { ok: false, reason: 'WALK_SELECTION_UNAVAILABLE' };
const start = (commitId: string) => JSON.stringify({ viewId: edges, commitId });
const page = (read: unknown, offset: number) => JSON.stringify({ read, offset });

async function fixture() {
  const session = walkSession();
  const a = await selectWalk(session);
  const b = await selectWalk(session, 'strep');
  let allows = (_ask: WalkSelectionAsk) => true;
  const grant = Object.freeze({ session, reader: 'receiver', allows: (ask: WalkSelectionAsk) => allows(ask) });
  const reader = openWalkSelectionReader(session, { currentGrant: () => grant, overviewMaxBytes: 16_000 });
  const opening = await reader.call(tool, start(a.id));
  expect(opening).toMatchObject({ ok: true });
  return { reader, a, b, opening, policy: (rule: typeof allows) => { allows = rule; } };
}

for (const mode of ['page', 'first-page retry'] as const) {
  const request = (opening: Record<string, unknown>, commitId: string) =>
    mode === 'page' ? page(opening.read, 1) : start(commitId);

  it(`enqueues exactly the current ${mode} through the actual inbox`, async () => {
    const { reader, a, b, opening, policy } = await fixture();
    const args = request(opening, a.id);
    const byteTwin = JSON.stringify(await reader.call(tool, args));

    const aFirst = (await reader.prepare(tool, args))!;
    const bSecond = (await reader.prepare(tool, start(b.id)))!;
    expect(aFirst).toBeDefined();
    expect(Object.keys(aFirst)).toEqual([]);
    expect(reader.send(aFirst)).toBe(true);
    expect(reader.receive()).toBe(byteTwin);
    expect(reader.send(bSecond)).toBe(true);
    const bMessage = JSON.parse(reader.receive()!);
    expect(bMessage.commitId).toBe(b.id);
    expect(await reader.call(tool, page(opening.read, 0))).toEqual(refused);

    const a2 = await reader.call(tool, start(a.id));
    const aStale = (await reader.prepare(tool, request(a2, a.id)))!;
    const bWins = (await reader.prepare(tool, start(b.id)))!;
    expect(reader.send(bWins)).toBe(true);
    expect(JSON.parse(reader.receive()!).commitId).toBe(b.id);
    expect(reader.send(aStale)).toBe(false);
    expect(reader.receive()).toBeUndefined();

    const a3 = await reader.call(tool, start(a.id));
    const oldA = (await reader.prepare(tool, request(a3, a.id)))!;
    const viaB = (await reader.prepare(tool, start(b.id)))!;
    expect(reader.send(viaB)).toBe(true);
    expect(JSON.parse(reader.receive()!).commitId).toBe(b.id);
    const a4 = await reader.call(tool, start(a.id));
    expect(a4.read).not.toBe(a3.read);
    expect(reader.send(oldA)).toBe(false);
    expect(reader.receive()).toBeUndefined();

    const unchangedArgs = request(a4, a.id);
    const aHeld = (await reader.prepare(tool, unchangedArgs))!;
    const bDenied = (await reader.prepare(tool, start(b.id)))!;
    policy(ask => ask.commitId !== b.id);
    expect(reader.send(bDenied)).toBe(false);
    expect(reader.receive()).toBeUndefined();
    expect(reader.send(aHeld)).toBe(true);
    const accepted = reader.receive();
    const retry = (await reader.prepare(tool, unchangedArgs))!;
    expect(reader.send(retry)).toBe(true);
    expect(reader.receive()).toBe(accepted);
    expect(JSON.parse(accepted!).read).toBe(a4.read);
  });

  it.each(['B replaces A', 'B refuses', 'A sends first', 'A/B/A'] as const)(
    `seals the actual in-process ${mode} when %s`, async (order) => {
      const { reader, a, b, opening, policy } = await fixture();
      const args = request(opening, a.id);
      const expected = await reader.call(tool, args);
      let release!: () => void;
      let signal!: () => void;
      const stopped = new Promise<void>(resolve => { signal = resolve; });
      const bound = new Promise<void>(resolve => { release = resolve; });
      const real = preparing.prepareWalk;
      const stub = vi.spyOn(preparing, 'prepareWalk').mockImplementationOnce(async (...inputs) => {
        const prepared = await real(...inputs);
        signal();
        await bound;
        return prepared;
      });
      const result = reader.call(tool, args);
      try {
        await stopped;
        if (order === 'A sends first') {
          release();
          expect(await result).toEqual(expected);
          expect(await reader.call(tool, start(b.id))).toMatchObject({ ok: true, commitId: b.id });
          return;
        }
        if (order === 'B refuses') policy(ask => ask.commitId !== b.id);
        const replacement = await reader.call(tool, start(b.id));
        if (order === 'B refuses') expect(replacement).toEqual(refused);
        else expect(replacement).toMatchObject({ ok: true, commitId: b.id });
        if (order === 'A/B/A') {
          const a2 = await reader.call(tool, start(a.id));
          expect(a2).toMatchObject({ ok: true, commitId: a.id });
          expect(a2.read).not.toBe(opening.read);
        }
        release();
        expect(await result).toEqual(order === 'B refuses' ? expected : refused);
      } finally {
        release();
        stub.mockRestore();
      }
    },
  );
}

it('compares the slot after a reentrant final policy call and preserves confirmed sink outcomes', async () => {
  const { reader, a, b, opening, policy } = await fixture();
  const bTicket = (await reader.prepare(tool, start(b.id)))!;
  expect(bTicket).toBeDefined();
  let calls = 0;
  policy(ask => {
    if (ask.commitId === a.id && ++calls === 2) expect(reader.send(bTicket)).toBe(true);
    return true;
  });
  expect(await reader.call(tool, page(opening.read, 1))).toEqual(refused);
  expect(JSON.parse(reader.receive()!).commitId).toBe(b.id);
  const prepared = (await reader.prepare(tool, start(b.id)))!;
  expect(reader.send(prepared)).toBe(true);
  reader.dispose();
  expect(JSON.parse(reader.receive()!).commitId).toBe(b.id);
  expect(await reader.call(tool, start(b.id))).toEqual(refused);
});

it('bounds pending preparations and preserves a held handle on a full-inbox refusal', async () => {
  const { reader, a, b, opening } = await fixture();
  const a1 = (await reader.prepare(tool, page(opening.read, 1)))!;
  const b1 = (await reader.prepare(tool, start(b.id)))!;
  expect(await reader.prepare(tool, start(a.id))).toBeUndefined();
  expect(reader.send(a1)).toBe(true);
  expect(reader.send(b1)).toBe(false);
  expect(JSON.parse(reader.receive()!).commitId).toBe(a.id);
  const again = (await reader.prepare(tool, start(a.id)))!;
  const foreign = (await fixture()).reader;
  expect(foreign.send(again)).toBe(false);
  reader.discard(again);
  expect(reader.send(again)).toBe(false);
  expect((await reader.call(tool, start(a.id))).read).toBe(opening.read);
});

it('withholds cases abandoned during preparation or at final grant lookup', async () => {
  const session = walkSession();
  const a = await selectWalk(session);
  let live = true;
  const grant = Object.freeze({ session, reader: 'receiver', allows: () => true });
  const reader = openWalkSelectionReader(session, { overviewMaxBytes: 16_000, currentGrant: () => live ? grant : undefined });
  const ticket = await reader.prepare(tool, start(a.id));
  expect(ticket).toBeDefined();
  live = false;
  expect(reader.send(ticket!)).toBe(false);
  expect(reader.receive()).toBeUndefined();

  const active = openWalkSelectionReader(session, { overviewMaxBytes: 16_000, currentGrant: () => grant });
  const real = preparing.prepareWalk;
  const stub = vi.spyOn(preparing, 'prepareWalk');
  try {
    stub.mockRejectedValueOnce(new Error('fixture: preparing broke'));
    expect(await active.call(tool, start(a.id))).toEqual(refused);
    stub.mockImplementationOnce(async (...input) => {
      const result = await real(...input);
      active.dispose();
      return result;
    });
    expect(await active.call(tool, start(a.id))).toEqual(refused);
  } finally {
    stub.mockRestore();
  }
});

it('publishes only the winning start prepared from the same empty slot', async () => {
  const session = walkSession();
  const a = await selectWalk(session);
  const b = await selectWalk(session, 'strep');
  const grant = Object.freeze({ session, reader: 'receiver', allows: () => true });
  const reader = openWalkSelectionReader(session, { currentGrant: () => grant, overviewMaxBytes: 16_000 });
  const [fromA, fromB] = await Promise.all([reader.prepare(tool, start(a.id)), reader.prepare(tool, start(b.id))]);
  expect(fromA).toBeDefined();
  expect(fromB).toBeDefined();
  expect(reader.send(fromB!)).toBe(true);
  const accepted = JSON.parse(reader.receive()!);
  expect(accepted.commitId).toBe(b.id);
  expect(reader.send(fromA!)).toBe(false);
  expect(reader.receive()).toBeUndefined();
  expect(await reader.call(tool, start(b.id))).toEqual(accepted);
  const freshA = await reader.call(tool, start(a.id));
  expect(freshA).toMatchObject({ ok: true, commitId: a.id });
  expect(freshA.read).not.toBe(accepted.read);
  expect(await reader.call(tool, page(accepted.read, 0))).toEqual(refused);
});
