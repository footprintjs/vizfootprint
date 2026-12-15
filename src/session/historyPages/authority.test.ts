import { expect, it, vi } from 'vitest';
import { openHistoryPages, type HistoryIndex, type HistoryPageGrant, type HistoryRow } from './index.js';

const row: HistoryRow = { id: 'tip', actor: 'user', viewId: 'sales', field: 'region', parent: null };
const unavailable = { ok: false, reason: 'unavailable' };

function setup() {
  const lookup = vi.fn<HistoryIndex['lookup']>(() => row);
  const source = { cursor: vi.fn(() => 'tip'), lookup };
  const allows = vi.fn(() => true);
  const grant = { source, revision: 'basis', allows };
  let live: HistoryPageGrant | undefined = grant;
  const open = () => openHistoryPages(source, () => live);
  return { source, lookup, allows, grant, open, replace: (next?: HistoryPageGrant) => { live = next; } };
}

it('requires a live grant for the exact source, a usable revision and a valid cursor', async () => {
  const { source, open, grant, replace } = setup();
  for (const bad of [undefined, { ...grant, source: setup().source }, { ...grant, revision: '' },
    { ...grant, revision: 'x'.repeat(129) }, { ...grant, revision: 1 as unknown as string }]) {
    replace(bad);
    expect(await open().page()).toEqual(unavailable);
  }
  replace(grant);
  source.cursor.mockReturnValueOnce('');
  expect(await open().page()).toEqual(unavailable);
  source.cursor.mockImplementationOnce(() => { throw Error(); });
  expect(open().current()).toBe(false);
  expect(source.lookup).not.toHaveBeenCalled();
});

it('never uses a replaced grant even at the same revision or a moved or unreadable cursor', async () => {
  for (const retire of ['replace', 'revise', 'move', 'throw', 'source']) {
    const { open, source, grant, replace, allows } = setup();
    const reader = open();
    if (retire === 'replace') replace({ ...grant });
    if (retire === 'revise') grant.revision = 'other';
    if (retire === 'move') source.cursor.mockReturnValueOnce('away');
    if (retire === 'throw') source.cursor.mockImplementationOnce(() => { throw Error(); });
    if (retire === 'source') grant.source = setup().source;
    expect(reader.current()).toBe(false);
    expect(await reader.page()).toEqual(unavailable);
    expect(allows).not.toHaveBeenCalled();
  }
});

it('stops before the cursor on withdrawal and before lookup on withdrawal inside the cursor', async () => {
  for (const when of ['before', 'during']) {
    const { open, source, replace, lookup } = setup();
    const reader = open();
    source.cursor.mockClear();
    if (when === 'before') replace();
    else source.cursor.mockImplementationOnce(() => { replace(); return 'tip'; });
    expect(await reader.page()).toEqual(unavailable);
    expect(source.cursor).toHaveBeenCalledTimes(when === 'before' ? 0 : 1);
    expect(lookup).not.toHaveBeenCalled();
  }
});

it('checks access before reading a pending reply and after projecting a row', async () => {
  for (const when of ['pending', 'project', 'policy', 'deny']) {
    const { open, lookup, replace, allows } = setup();
    const reader = open();
    const inspected = vi.fn();
    lookup.mockResolvedValue({
      ...row,
      get field() {
        inspected();
        if (when === 'project') replace();
        return row.field;
      },
    });
    allows.mockImplementation(() => {
      if (when === 'policy') replace();
      return when !== 'deny';
    });
    const pending = reader.page();
    if (when === 'pending') replace();
    expect(await pending).toEqual(unavailable);
    expect(inspected).toHaveBeenCalledTimes(when === 'pending' ? 0 : 1);
    expect(allows).toHaveBeenCalledTimes(when === 'policy' || when === 'deny' ? 1 : 0);
  }
});

it('withholds the whole page on a denied ancestor and cannot resume past it', async () => {
  const { open, lookup, allows } = setup();
  lookup.mockReturnValueOnce({ ...row, parent: 'older' }).mockReturnValueOnce({ ...row, id: 'older' });
  allows.mockReturnValueOnce(true).mockReturnValueOnce(false);
  const reader = open();
  expect(await reader.page(2)).toEqual(unavailable);
  expect(await reader.page(1)).toEqual(unavailable);
  expect(lookup).toHaveBeenCalledTimes(2);
});

it('allows only one pending page and rejects its result after close', async () => {
  const reader = setup().open();
  const first = reader.page();
  expect(await reader.page()).toEqual({ ok: false, reason: 'busy' });
  // The first promise may settle in the same microtask as this await.
  expect((await first).ok).toBe(true);
  const other = setup().open();
  const pending = other.page();
  other.close();
  expect(await pending).toEqual(unavailable);
});

it('honours cancellation at each host boundary without consuming any step', async () => {
  for (const when of ['before', 'lookup', 'throw', 'project', 'policy']) {
    const { open, lookup, allows } = setup();
    const reader = open();
    const cancel = new AbortController();
    if (when === 'before') cancel.abort();
    if (when === 'project') lookup.mockReturnValueOnce({ ...row, get field() { cancel.abort(); return row.field; } });
    if (when === 'lookup' || when === 'throw') lookup.mockImplementationOnce((_, signal) => {
      expect(signal).toBe(cancel.signal);
      cancel.abort();
      if (when === 'throw') throw Error('aborted');
      return row;
    });
    if (when === 'policy') allows.mockImplementationOnce(() => { cancel.abort(); return true; });
    expect(await reader.page(1, cancel.signal)).toEqual({ ok: false, reason: 'cancelled' });
    expect(allows).toHaveBeenCalledTimes(when === 'policy' ? 1 : 0);
    expect(await reader.page(1)).toMatchObject({ ok: true, steps: [{ id: 'tip' }] });
  }
});
