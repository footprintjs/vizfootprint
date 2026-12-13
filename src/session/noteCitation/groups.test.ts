import { describe, expect, it } from 'vitest';
import { vizAsTools } from '../../agent/index.js';
import { buildDashboard, layerAddress, type SavedClause } from '../../def/index.js';
import { deserializeLog, serializeLog } from '../../log/index.js';
import {
  observeNoteSelections, openOrderedHistory, readNoteCitation, restoreOrderedHistory,
  type InteractionSession, type NoteCitationGrant,
} from '../index.js';
import { groupMatcher } from './group.js';

const rows = Array.from({ length: 315 }, (_, i) => ({ id: 'k' + i, zone: i < 53 ? 'A' : 'B', x: i }));
const hits = rows.slice(0, 53).map(row => row.id);
const layer = layerAddress('overlay', 'second');
const dashboard = () => buildDashboard({
  meta: { title: 'Counts' }, defaultTable: 'values',
  data: {
    values: { rows, key: 'id' },
    second: { rows: [{ id: 'k0', zone: 'B' }, { id: 'k1', zone: 'A' }, { id: 'k2', zone: 'A' }], key: 'id' },
  },
  actors: { zones: { actor: 'user' }, rank: { actor: 'user' }, overlay: { actor: 'user' } },
  encodings: [{ viewId: 'overlay', chartKind: 'bar', channels: ['x'], layers: [
    { layerId: 'second', table: 'second', chartKind: 'bar', channels: ['x'], initial: { x: 'zone' } },
  ] }],
});
const create = () => dashboard().createSession({ recordNoteGroups: true });
const identity = { stream: 'sample', generation: '1', dataRevision: 'snapshot' };
const cause = { requestedBy: 'user', computedBy: 'user' } as const;
async function select(session: InteractionSession, viewId = 'zones', value: string | null = 'A') {
  const r = await session.dispatch({ verb: 'select', viewId, field: 'zone', value, cause });
  if (!r.ok || !r.commit) throw Error(JSON.stringify(r));
  return r.commit.id;
}
async function note(s: InteractionSession, ref?: { commit: string } | { saved: string } | { bookmark: string }) {
  const result = await vizAsTools(s, { notes: true }).call('viz.note', { text: 'Group A', refs: ref ? [{ span: [0, 7], ...ref }] : [] });
  if (!result.ok) throw Error(JSON.stringify(result));
  return s.log.records.at(-1)!.id;
}
function grantFor(s: InteractionSession) {
  return { session: s, reader: 'user' as const, revision: 'r1', allowGroups: true, allows: () => true, allowsRows: () => true };
}
const read = (s: InteractionSession, id: string, grant: NoteCitationGrant = grantFor(s)) =>
  readNoteCitation(s, id, 0, { as: 'user', currentGrant: () => grant });

describe('group citations are checked at the recorded position', () => {
  it('reopens the same 53 rows from a named selection, a position and a bookmark without moving the viewer', async () => {
    const s = create(), history = openOrderedHistory(s, identity);
    const at = await select(s);
    expect(s.saveSelection('Named', { live: 'all' }).ok).toBe(true);
    expect(s.bookmark('Original', at).ok).toBe(true);
    const group = await note(s, { saved: 'p1' });
    const point = await note(s, { commit: at });
    const bookmark = await note(s, { bookmark: 'b1' });
    expect(s.renameSaved('Named', 'Renamed').ok).toBe(true);
    await select(s, 'zones', 'B');
    const cp = await history.checkpoint();
    const { session } = await restoreOrderedHistory(create, identity, cp.body, cp.sha256);
    expect(await read(session, group)).toMatchObject({ reason: 'unverified-source' });
    expect(session.restoreSaved(JSON.parse(JSON.stringify(s.saved()))).restored).toEqual(['Renamed']);
    const before = JSON.stringify([session.cursor(), session.log.records, session.saved()]);
    for (const id of [group, point, bookmark]) {
      expect(await read(session, id)).toMatchObject({
        ok: true, noteCommitId: id, commitId: id === group ? group : at, rowIds: hits, viewId: 'zones', table: 'values',
      });
      expect(await read(session, id, { ...grantFor(session), allowGroups: false })).toMatchObject({
        reason: id === group ? 'no-position' : 'ambiguous',
      });
    }
    expect(JSON.stringify([session.cursor(), session.log.records, session.saved()])).toBe(before);
    const wire = deserializeLog(serializeLog(s.log.records));
    expect(wire.find(step => step.id === group)?.savedSources?.p1).toMatch(/^data-sha256:[0-9a-f]{64}$/);
    expect(() => deserializeLog(JSON.stringify([{ ...wire[0], savedSources: { p1: 'bad' } }]))).toThrow(/savedSources/);
  });

  it('does not grant an unstamped saved reference on replay', async () => {
    const s = dashboard().createSession({ recordNoteCitations: true });
    await select(s);
    s.saveSelection('Named', { live: 'all' });
    expect(await read(s, await note(s, { saved: 'p1' }))).toMatchObject({ reason: 'no-position' });
    const fresh = create();
    expect(fresh.log.records).toHaveLength(0);
    await note(fresh);
    expect(fresh.log.records.at(-1)).not.toHaveProperty('savedSources');
  });

  it('checks every contributing view and keeps only their intersection for sets and intervals', async () => {
    const s = create();
    const pick = await select(s);
    const step = await s.dispatch({ verb: 'filter', viewId: 'rank', field: 'x', range: [50, 55], cause });
    if (!step.ok || !step.commit) throw Error('missing range');
    s.saveSelection('Both', { live: 'all' });
    const pair = await note(s, { commit: step.commit.id });
    const named = await note(s, { saved: 'p1' });
    for (const id of [pair, named]) {
      expect(await read(s, id)).toMatchObject({ ok: true, rowIds: ['k50', 'k51', 'k52'] });
      expect(await read(s, id, { ...grantFor(s), allows: (_, field) => field !== 'x' })).toMatchObject({ reason: 'not-authorized' });
      expect(await read(s, id, { ...grantFor(s), allowsRows: view => view !== 'zones' })).toMatchObject({ reason: 'not-authorized' });
      const changing = grantFor(s);
      const waiting = read(s, id, changing);
      changing.allowGroups = false;
      expect(await waiting).toMatchObject({ reason: 'not-authorized' });
    }
    expect(await read(s, pair, { ...grantFor(s), allowGroups: false })).toMatchObject({ reason: 'not-point' });
    expect(await read(s, await note(s, { commit: pick }))).toMatchObject({ rowIds: hits });
    s.saveSelection('Set', { conditions: [{ viewId: 'rank', kind: 'match', field: 'x', value: { values: [4, 9] } }] });
    expect(await read(s, await note(s, { saved: 'p2' }))).toMatchObject({ rowIds: ['k4', 'k9'] });
  });

  it('resolves a second table on its own and refuses mixed table groups even with overlapping row IDs', async () => {
    const s = create();
    const second = await select(s, layer);
    s.saveSelection('Second', { live: 'all' });
    for (const id of [await note(s, { commit: second }), await note(s, { saved: 'p1' })]) {
      expect(await read(s, id)).toMatchObject({ rowIds: ['k1', 'k2'], viewId: layer, table: 'second' });
    }
    const both = await select(s);
    s.saveSelection('Mixed', { live: 'all' });
    for (const id of [await note(s, { commit: both }), await note(s, { saved: 'p2' })]) {
      expect(await read(s, id)).toMatchObject({ reason: 'ambiguous' });
    }
  });

  it('restores a saved group by its declared layer address on a second table', async () => {
    const s = create(), history = openOrderedHistory(s, identity);
    await select(s, layer);
    expect(s.saveSelection('Second', { live: 'all' }).ok).toBe(true);
    const named = await note(s, { saved: 'p1' });
    const cp = await history.checkpoint();
    const { session } = await restoreOrderedHistory(create, identity, cp.body, cp.sha256);
    const pictures = JSON.parse(JSON.stringify(s.saved()));
    expect(session.restoreSaved(pictures).restored).toEqual(['Second']);
    expect(await read(session, named)).toMatchObject({ rowIds: ['k1', 'k2'], viewId: layer, table: 'second' });
    const second = dashboard();
    expect(second.restoreSaved(pictures).restored).toEqual(['Second']);
    for (const viewId of [layerAddress('overlay', 'missing'), layerAddress(layer, 'nested'), layerAddress('overlay', '')]) {
      const invalid = [{ ...pictures[0], name: 'Missing', conditions: [{ ...pictures[0].conditions[0], viewId }] }];
      expect(session.restoreSaved(invalid).refused).toHaveLength(1);
      expect(second.restoreSaved(invalid).refused).toHaveLength(1);
    }
    let open = true;
    const pending = read(session, named, { ...grantFor(session),
      allowsRows: (address, table, key) => open && address === layer && table === 'second' && key === 'id' });
    open = false;
    expect(await pending).toMatchObject({ reason: 'not-authorized' });
  });

  it('retires a pending read on forget, rejects reused IDs and closes observers across a shared dashboard', async () => {
    const d = dashboard(), s = d.createSession({ recordNoteGroups: true }), other = d.createSession();
    await select(s);
    s.saveSelection('A', { live: 'all' });
    const [saved] = s.saved();
    const id = await note(s, { saved: 'p1' });
    const events: string[] = [];
    const stopBad = observeNoteSelections(s, () => { throw Error('retired'); });
    const stop = observeNoteSelections(s, item => events.push(item));
    const pending = read(s, id);
    expect(other.forgetSaved('A').ok).toBe(true);
    expect(await pending).toMatchObject({ reason: 'version-moved' });
    expect(await read(s, id)).toMatchObject({ reason: 'unverified-source' });
    stop!(); stop!(); stopBad!();
    expect(other.restoreSaved([{ ...saved!, conditions: [{ viewId: 'zones', field: 'zone', kind: 'point', value: 'B' }] }]).restored).toEqual(['A']);
    expect(await read(s, id)).toMatchObject({ reason: 'unverified-source' });
    expect(other.forgetSaved('A').ok).toBe(true);
    expect(events).toEqual(['p1']);
  });

  it('a rename keeps pending evidence, but an identical restore requires a fresh read', async () => {
    const d = dashboard(), s = d.createSession({ recordNoteGroups: true }), other = d.createSession();
    await select(s);
    s.saveSelection('First', { live: 'all' });
    const id = await note(s, { saved: 'p1' });
    const rename = read(s, id);
    expect(other.renameSaved('First', 'Second').ok).toBe(true);
    expect(await rename).toMatchObject({ ok: true, rowIds: hits });
    const snapshot = other.saved();
    const pending = read(s, id);
    expect(other.forgetSaved('Second').ok).toBe(true);
    expect(other.restoreSaved(snapshot).restored).toEqual(['Second']);
    expect(await pending).toMatchObject({ reason: 'version-moved' });
    expect(await read(s, id)).toMatchObject({ ok: true, rowIds: hits });
  });

  it('refuses invalid conditions instead of interpreting a missing predicate as an all-row selection', async () => {
    const bad: SavedClause = { viewId: 'zones', field: 'zone', kind: 'match', value: {} };
    const s = create();
    expect(s.saveSelection('Invalid', { conditions: [bad] }).ok).toBe(true);
    expect(await read(s, await note(s, { saved: 'p1' }))).toMatchObject({ reason: 'ambiguous' });
    for (const kind of ['cell', 'interval', 'point', 'neighbourhood'] as const) {
      expect(groupMatcher({ ...bad, kind, value: null })).toBeUndefined();
    }
    const at = await note(s);
    expect(await read(s, await note(s, { commit: at }))).toMatchObject({ reason: 'not-point' });
  });
});
