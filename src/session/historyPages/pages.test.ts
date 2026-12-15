import { expect, it, vi } from 'vitest';
import { CauseSelectionSession } from '../../log/index.js';
import { openHistoryPages, type HistoryIndex, type HistoryRow } from './index.js';

const row = (id: string, parent: string | null): HistoryRow =>
  ({ id, parent, actor: 'agent', viewId: 'sales', field: 'region' });

it('reads only requested ancestors from the writer index without a log snapshot or a hidden sibling', async () => {
  const log = new CauseSelectionSession();
  function add(id: string, parent: string | null) {
    log.commit({
      id, parent, viewId: 'sales', field: 'region', kind: 'point', value: 'private',
      actorMeta: { actor: 'user', label: 'person' }, cause: { requestedBy: 'agent', computedBy: 'system', intent: 'internal' },
    });
  }
  add('root', null);
  add('other', 'root');
  add('choice', 'root');
  add('tip', 'choice');
  const records = vi.spyOn(log, 'records', 'get').mockImplementation(() => { throw Error('full scan'); });
  const source = { log, cursor: () => 'tip' };
  const allows = vi.fn(() => true);
  const grant = { source, revision: 'A', allows };
  const reader = openHistoryPages(source, () => grant);
  expect(allows).not.toHaveBeenCalled();
  const step = (id: string) => ({ id, actor: 'agent', viewId: 'sales', field: 'region' });
  expect(await reader.page(2)).toEqual({ ok: true, steps: [step('tip'), step('choice')], more: true });
  expect(allows.mock.calls).toEqual([[step('tip')], [step('choice')]]);
  expect(await reader.page()).toEqual({ ok: true, steps: [step('root')], more: false });
  expect(await reader.page()).toEqual({ ok: true, steps: [], more: false });
  expect(records).not.toHaveBeenCalled();
  expect(await openHistoryPages(Object.assign(source, { cursor: () => 'missing' }), () => grant).page()).toEqual({
    ok: false, reason: 'unavailable',
  });
});

it('performs three indexed reads on a million-step asynchronous path and never reads an extra payload', async () => {
  const lookup = vi.fn(async (id: string) => ({
    ...row(id, String(Number(id) - 1)),
    get value(): never { throw Error('not authorized'); },
  }));
  const source = { cursor: () => '1000000', lookup, log: () => {} };
  const grant = { source, revision: '1', allows: () => true };
  const reader = openHistoryPages(source, () => grant);
  for (const limit of [-1, 0, 0.5, NaN, 101]) expect(await reader.page(limit)).toEqual({ ok: false, reason: 'invalid-limit' });
  expect(lookup).not.toHaveBeenCalled();
  expect(await reader.page(2)).toMatchObject({ ok: true, more: true });
  expect(await reader.page(1)).toMatchObject({ ok: true, steps: [{ id: '999998' }] });
  expect(lookup.mock.calls.map(([key]) => key)).toEqual(['1000000', '999999', '999998']);
});

it('detects cycles within one page and across page boundaries', async () => {
  const source: HistoryIndex = { cursor: () => 'a', lookup: id => row(id, id === 'a' ? 'b' : 'a') };
  const grant = { source, revision: '1', allows: () => true };
  const reader = openHistoryPages(source, () => grant);
  expect(await reader.page(1)).toMatchObject({ ok: true, more: true });
  for (const current of [reader, openHistoryPages(source, () => grant)]) {
    expect(await current.page()).toEqual({ ok: false, reason: 'unavailable' });
    expect(current.current()).toBe(false);
  }
});

it('discloses no prefix when the next ancestor is missing, mismatched, malformed or throws', async () => {
  const valid = row('parent', null);
  for (const bad of [undefined, { ...valid, id: 'other' }, { ...valid, actor: 'unverified' },
    { ...valid, viewId: '' }, { ...valid, field: '' }, { ...valid, parent: '' }, false]) {
    const source: HistoryIndex = { cursor: () => 'tip', lookup(id) {
      if (id === 'tip') return row(id, 'parent');
      if (bad === false) throw Error('unavailable');
      return bad as HistoryRow | undefined;
    } };
    const grant = { source, revision: '1', allows: () => true };
    expect(await openHistoryPages(source, () => grant).page()).toEqual({ ok: false, reason: 'unavailable' });
  }
});

it('represents an empty session and closes it without any source calls after closing', async () => {
  const source = { cursor: vi.fn(() => null), lookup: vi.fn() };
  const grant = { source, revision: '1', allows: () => true };
  const reader = openHistoryPages(source, () => grant);
  expect(await reader.page()).toEqual({ ok: true, steps: [], more: false });
  reader.close();
  source.cursor.mockClear();
  expect(await reader.page()).toEqual({ ok: false, reason: 'unavailable' });
  expect(source.cursor).not.toHaveBeenCalled();
  expect(source.lookup).not.toHaveBeenCalled();
});
