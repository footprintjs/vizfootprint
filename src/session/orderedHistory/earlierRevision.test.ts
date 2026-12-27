/**
 * A REVISION WRITTEN BY 3.x, AT EVERY DOOR THAT READS A STORED ONE — refused
 * in words, never compared; the log beside it is still read.
 *
 * A 3.x checkpoint is built by hand from 3.2.0's own writer: `journal.ts` and
 * `src/log` are unchanged since the tag (`git diff v3.2.0 -- src/session/orderedHistory src/log`
 * prints nothing), so a checkpoint this head takes is the body 3.2.0 takes
 * for the same acts, but for `dashboardRevision`, which is put back as 3.2.0
 * wrote it for the same def (`r-` and FNV-1a over `stableJson`,
 * `../../def/revision.coverage.helpers.ts`), under its own digest, as the host
 * keeps it. A column-history or join capsule wraps one such body.
 *
 * | case | 3.x | now |
 * |---|---|---|
 * | `restoreOrderedHistory`, the body's `dashboardRevision` written by 3.x | compared with the dashboard's | refused: "written by 3.x", never "needs a fresh matching dashboard" |
 * | the same, a session factory of ANOTHER dashboard | refused: "fresh matching dashboard" | the same 3.x sentence: nothing is compared |
 * | the same with `nativeUndo` (version 3) and with a path-origin pointer (version 4) | compared | the 3.x sentence |
 * | a path-origin pointer whose `dashboardRevision` was written by 3.x, the body of this release | compared ("invalid path-origin checkpoint") | refused: the pointer's own 3.x sentence |
 * | both the body and the pointer written by 3.x | compared | the body's sentence (it is read first) |
 * | `reopenColumnHistory`, a capsule whose body was written by 3.x | compared | the 3.x sentence |
 * | `openDashboardJoin` (reopen-source, reopen-successor), a 3.x capsule | compared, or `unavailable` | the 3.x sentence, before the host's store or custody is read |
 * | `openDashboardJoin` create-source | — | no checkpoint is read; opens as before |
 * | the advice followed: the 3.x checkpoint's `log` replayed into a fresh session | — | replays; the records are its records, byte for byte, with `replayed: true` added to each cause |
 * | a checkpoint of this release | restores | restores; its log replays byte for byte the same way |
 * | the log (either release) | carries no revision | carries no revision: there is nothing in it to judge |
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, type DashboardDef } from '../../def/index.js';
import { revision3x } from '../../def/revision.coverage.helpers.js';
import { makeDashboardDef } from '../dashboard.fixture.js';
import {
  openColumnHistory, openDashboardJoin, openOrderedHistory, reopenColumnHistory, restoreOrderedHistory,
  type Checkpoint, type InteractionSession,
} from '../index.js';
import { groupBy } from '../../calculations/index.js';
import { digest } from './journal.js';
import { durable } from './readerHost.coverage.helpers.js';

const identity = { stream: 'records', generation: 'one', dataRevision: 'data' };
const create = (): InteractionSession => buildDashboard(makeDashboardDef()).createSession();
const OLD = revision3x(makeDashboardDef());

const WAYS = 'Restore it with 3.x, or start a new history with the door you opened this one with (`openOrderedHistory`, `openColumnHistory`, ' +
  "or `openDashboardJoin` in mode 'create-source'). The commits in the checkpoint's `log` are still read: `session.replay` replays them into a fresh session.";
const CHECKPOINT = (revision: string): string =>
  `This checkpoint names its dashboard by the revision "${revision}", which an earlier version of this library (3.x) wrote. ` +
  "This version never compares such a revision with a dashboard's, so it cannot tell whether the checkpoint was taken on this dashboard, " +
  `and nothing was restored. ${WAYS}`;
const POINTER = (revision: string): string =>
  `The path-origin pointer names its dashboard by the revision "${revision}", which an earlier version of this library (3.x) wrote. ` +
  "This version never compares such a revision with the checkpoint's, so nothing was restored. " +
  'Store the pointer again whenever you store a checkpoint this version took, from that history: its `lineage` and its `session.revision`.';
/** The words of a comparison: a 3.x revision must never reach one. */
const COMPARED = /fresh matching dashboard|invalid path-origin checkpoint|identity mismatch/;

const sealed = async (body: string): Promise<Checkpoint> => ({ body, sha256: await digest(body) });

/** The checkpoint with its `dashboardRevision` as 3.x wrote it, under its own digest; a capsule's inner body too. */
async function as3x(checkpoint: Checkpoint, revision: string): Promise<Checkpoint> {
  const data = JSON.parse(checkpoint.body);
  if (data.original) return sealed(JSON.stringify({ ...data, original: await as3x(data.original, revision) }));
  return sealed(JSON.stringify({ ...data, dashboardRevision: revision }));
}

/** The rejection's message, so a test compares the whole sentence and nothing less. */
async function refusal(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error('expected a refusal');
}

/** A history with a pick, a filter, a bookmark and a seek: something to restore. */
async function taken(options?: { nativeUndo?: true; pathEventOrigins?: true }) {
  const session = create();
  const history = openOrderedHistory(session, identity, options);
  const user = { requestedBy: 'user', computedBy: 'user' } as const;
  expect((await session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause: user }, { as: 'user' })).ok).toBe(true);
  expect((await session.dispatch({ verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 120], cause: user }, { as: 'user' })).ok).toBe(true);
  expect(session.bookmark('mid prices').ok).toBe(true);
  return { session, history, checkpoint: await history.checkpoint() };
}

/** The records of a log with the provenance a replay adds taken off, as the text a log is stored as. */
const withoutReplayed = (session: InteractionSession): string =>
  JSON.stringify(session.log.records.map((record) => {
    const { replayed, ...cause } = record.cause as typeof record.cause & { replayed?: true };
    expect(replayed).toBe(true);
    return { ...record, cause };
  }));

describe('restoreOrderedHistory: a checkpoint whose revision 3.x wrote', () => {
  it.each([
    ['version 2', undefined],
    ['version 3 (native undo)', { nativeUndo: true } as const],
  ])('%s is refused in words, on its own dashboard and on another, and nothing is compared', async (_name, options) => {
    const { checkpoint } = await taken(options);
    const old = await as3x(checkpoint, OLD);
    expect(JSON.parse(old.body).dashboardRevision).toBe('r-71db458e');
    const words = await refusal(restoreOrderedHistory(create, identity, old.body, old.sha256, options));
    expect(words).toBe(CHECKPOINT(OLD));
    expect(words).not.toMatch(COMPARED);
    // a factory of another dashboard: 3.x said "needs a fresh matching dashboard"; nothing is compared now
    const other = (): InteractionSession => buildDashboard({ ...makeDashboardDef(), meta: { title: 'other' } }).createSession();
    expect(await refusal(restoreOrderedHistory(other, identity, old.body, old.sha256, options))).toBe(CHECKPOINT(OLD));
    // this release's own checkpoint restores
    const restored = await restoreOrderedHistory(create, identity, checkpoint.body, checkpoint.sha256, options);
    expect(restored.length).toBe(JSON.parse(checkpoint.body).entries.length);
  });

  it('a revision of neither form is compared as before, and refused as another dashboard', async () => {
    const { checkpoint } = await taken();
    const odd = await as3x(checkpoint, 'r-not-a-revision');
    expect(await refusal(restoreOrderedHistory(create, identity, odd.body, odd.sha256))).toBe('checkpoint needs a fresh matching dashboard');
  });
});

describe('the path-origin pointer', () => {
  it('a pointer whose revision 3.x wrote is refused in its own words, beside a body of this release', async () => {
    const { history, checkpoint } = await taken({ pathEventOrigins: true });
    const pointer = { version: 4 as const, lineage: history.lineage, dashboardRevision: OLD };
    const words = await refusal(restoreOrderedHistory(create, identity, checkpoint.body, checkpoint.sha256, { pathEventOrigins: pointer }));
    expect(words).toBe(POINTER(OLD));
    expect(words).not.toMatch(COMPARED);
    // the advice followed: the pointer stored again from the history, its lineage and its session's revision
    const again = { version: 4 as const, lineage: history.lineage, dashboardRevision: history.session.revision };
    expect((await restoreOrderedHistory(create, identity, checkpoint.body, checkpoint.sha256, { pathEventOrigins: again })).length).toBe(history.length);
  });

  it('a body whose revision 3.x wrote is refused in the body\'s words, whichever pointer comes with it', async () => {
    const { history, checkpoint } = await taken({ pathEventOrigins: true });
    const old = await as3x(checkpoint, OLD);
    for (const dashboardRevision of [OLD, history.session.revision]) {
      const pointer = { version: 4 as const, lineage: history.lineage, dashboardRevision };
      expect(await refusal(restoreOrderedHistory(create, identity, old.body, old.sha256, { pathEventOrigins: pointer }))).toBe(CHECKPOINT(OLD));
    }
  });
});

const columnDefinition = (): DashboardDef => ({
  data: { cases: { key: 'id', rows: [{ id: 'case-a', category: 'A' }, { id: 'case-b', category: 'B' }],
    columns: { id: { role: 'identifier' }, category: { role: 'dimension' } } } },
  actors: { incidents: { actor: 'user', label: 'Incidents' } },
  encodings: [{ viewId: 'incidents', chartKind: 'bar', channels: ['x'], initial: { x: 'category' } }],
  defaultTable: 'cases',
});

describe('column history and the dashboard join: a capsule whose body 3.x wrote', () => {
  const column = { stream: 'column-records', generation: 'one', dataRevision: 'rows' };
  const grant = { reader: 'fixture', revision: 'policy', proofIdentity: 'approved', allows: () => true };
  const COLUMN_OLD = revision3x(columnDefinition());

  async function capsule() {
    const host = durable();
    const options = { store: host.store, current: () => grant };
    const owner = openColumnHistory(columnDefinition(), column, options);
    await owner.select('category', 'A');
    const checkpoint = (await owner.checkpoint()) as Checkpoint;
    return { host, options, checkpoint, old: await as3x(checkpoint, COLUMN_OLD) };
  }

  it('reopenColumnHistory refuses it in the same words, and reopens the capsule of this release', async () => {
    const { options, checkpoint, old } = await capsule();
    expect(await refusal(reopenColumnHistory(columnDefinition(), column, options, old))).toBe(CHECKPOINT(COLUMN_OLD));
    expect(typeof (await reopenColumnHistory(columnDefinition(), column, options, checkpoint)).select).toBe('function');
  });

  it.each(['reopen-source', 'reopen-successor'] as const)('openDashboardJoin (%s) refuses it in the same words before the host is read', async (mode) => {
    const { old } = await capsule();
    const touched: string[] = [];
    // every member of the host but the store's `transaction` records being read, and the store is never called
    const host = new Proxy({ store: { transaction: () => touched.push('transaction') } }, {
      get: (target, key) => (key === 'store' ? target.store : (touched.push(String(key)), () => undefined)),
    });
    const words = await refusal(openDashboardJoin({ mode, definition: columnDefinition(), identity: column, host, checkpoint: old } as never));
    expect(words).toBe(CHECKPOINT(COLUMN_OLD));
    expect(touched).toEqual([]);
  });

  it('openDashboardJoin create-source reads no checkpoint, so a 3.x body cannot stop it, even one passed to it by mistake', async () => {
    const { old } = await capsule();
    const touched: string[] = [];
    const host = new Proxy({ store: { transaction: () => undefined }, analyses: [groupBy] }, {
      get: (target, key) => (key === 'store' || key === 'analyses' ? target[key as 'store'] : (touched.push(String(key)), () => undefined)),
    });
    // past the words-refusals, the door asks the host for its recipient: with none, it answers `unavailable`, as before
    const result = await openDashboardJoin({ mode: 'create-source', definition: columnDefinition(), identity: column, host, inboxId: 'inbox', checkpoint: old } as never);
    expect(result).toEqual({ status: 'unavailable' });
    expect(touched).toContain('currentRecipient');
  });
});

describe('the log is still read: a 3.x checkpoint\'s log replays, and so does one of this release, byte for byte', () => {
  it('neither log carries a revision; replayed into a fresh session, each gives back its records with `replayed: true` added and nothing else', async () => {
    const { session, checkpoint } = await taken();
    const old = await as3x(checkpoint, OLD);
    const log = JSON.parse(checkpoint.body).log as string;
    const oldLog = JSON.parse(old.body).log as string;
    // the log is the one part of a checkpoint that names no dashboard: the two are the same bytes
    expect(oldLog).toBe(log);
    expect(log).not.toMatch(/r-sha256:|r-[0-9a-f]{8}\b|dashboardRevision/);
    expect(log).toBe(JSON.stringify(session.log.records));
    for (const text of [oldLog, log]) {
      const fresh = create();
      const replayed = await fresh.replay(text);
      expect(replayed.ok).toBe(true);
      expect(withoutReplayed(fresh)).toBe(text);
    }
  });
});
