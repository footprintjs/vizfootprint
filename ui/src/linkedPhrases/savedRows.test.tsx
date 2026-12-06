// @vitest-environment jsdom
/**
 * THE ROWS EACH CITED SELECTION HOLDS, asked and kept for a render tree.
 *
 * | case | before | after |
 * |---|---|---|
 * | no source, or nothing cited | — | nothing asked; every id `undefined` |
 * | a source | — | each distinct id asked once; answered ids read back |
 * | `when` changes | — | earlier answers dropped at once, every id asked again |
 * | a late answer from an earlier `when` | — | never read |
 * | the render between a new `when` and its effect | — | already reads nothing: no paint lights rows from the position left |
 * | a source that throws (an Error, or anything) | — | a refusal in its words (`engine`) |
 * | unmount before the answer | — | nothing set after |
 * | `usePhraseLinking` with no source / with one | its texts showed "reading" forever | `rowsOf` absent: the page reads no rows, and its texts know it / a reader |
 * | `savedRowsWhen` over two states | — | equal when cursor, selections, saved and tables are equal (other fields ignored); different when any of the four moves |
 */
import { describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import type { JSX } from 'react';
import type { SavedRowsResult } from 'vizfootprint/session';
import type { SessionViewState } from '../adapter/types.js';
import { createDashboardHover } from './dashboardHover.js';
import { savedRowsWhen, usePhraseLinking, useSavedRows, type SavedRowsSource } from './savedRows.js';

const answer = (savedId: string, rowIds: string[]): SavedRowsResult => ({ ok: true, savedId, name: savedId, table: 'd', rowIds, related: [], views: [] });
const settle = () => act(async () => new Promise((r) => setTimeout(r, 0)));

function Probe({ source, ids, when, read }: { readonly source: SavedRowsSource | undefined; readonly ids: readonly string[]; readonly when: unknown; readonly read: readonly string[] }): JSX.Element {
  const rowsOf = useSavedRows(source, ids, when);
  return <span>{JSON.stringify(read.map((id) => rowsOf(id) ?? null))}</span>;
}

describe('useSavedRows', () => {
  it('no source, or nothing cited: nothing asked, nothing answered', async () => {
    const source = { savedRows: vi.fn((id: string) => answer(id, ['r1'])) };
    const a = render(<Probe source={undefined} ids={['p1']} when={1} read={['p1']} />);
    const b = render(<Probe source={source} ids={[]} when={1} read={['p1']} />);
    await settle();
    expect([a.container.textContent, b.container.textContent]).toEqual(['[null]', '[null]']);
    expect(source.savedRows).not.toHaveBeenCalled();
  });

  it('asks each distinct id once and reads the answers back', async () => {
    const source = { savedRows: vi.fn(async (id: string) => answer(id, [`${id}-row`])) };
    const { container } = render(<Probe source={source} ids={['p2', 'p1', 'p2']} when={1} read={['p1', 'p2', 'p3']} />);
    await settle();
    expect(source.savedRows.mock.calls.map((c) => c[0])).toEqual(['p1', 'p2']);
    expect(JSON.parse(container.textContent!)).toEqual([answer('p1', ['p1-row']), answer('p2', ['p2-row']), null]);
  });

  it('a new `when` drops the earlier answers at once and asks again; a late answer from the earlier one is never read', async () => {
    let release: ((r: SavedRowsResult) => void) | undefined;
    const source = {
      savedRows: vi
        .fn<(id: string) => Promise<SavedRowsResult>>()
        .mockImplementationOnce(async () => answer('p1', ['old']))
        .mockImplementationOnce(() => new Promise((r) => (release = r)))
        .mockImplementationOnce(async () => answer('p1', ['new'])),
    };
    const view = render(<Probe source={source} ids={['p1']} when={1} read={['p1']} />);
    await settle();
    expect(JSON.parse(view.container.textContent!)[0].rowIds).toEqual(['old']);
    view.rerender(<Probe source={source} ids={['p1']} when={2} read={['p1']} />);
    expect(view.container.textContent).toBe('[null]');
    view.rerender(<Probe source={source} ids={['p1']} when={3} read={['p1']} />);
    await settle();
    release!(answer('p1', ['late']));
    await settle();
    expect(JSON.parse(view.container.textContent!)[0].rowIds).toEqual(['new']);
  });

  it('the very render that brings a new `when` reads nothing, before any effect has run', async () => {
    const seen: [unknown, SavedRowsResult | null][] = [];
    function Recorder({ when }: { readonly when: number }): JSX.Element {
      const rowsOf = useSavedRows(source, ['p1'], when);
      seen.push([when, rowsOf('p1') ?? null]);
      return <span />;
    }
    const source = { savedRows: vi.fn(async (id: string) => answer(id, ['r1'])) };
    const view = render(<Recorder when={1} />);
    await settle();
    expect(seen.at(-1)).toEqual([1, answer('p1', ['r1'])]);
    view.rerender(<Recorder when={2} />);
    expect(seen.filter(([w]) => w === 2).map(([, r]) => r)[0]).toBeNull();
  });

  it.each([
    ['an Error', new Error('the session is gone'), 'the session is gone'],
    ['anything else', 'no', 'no'],
  ])('a source that throws %s answers a refusal in its words', async (_name, thrown, words) => {
    const source = {
      savedRows: () => {
        throw thrown;
      },
    };
    const { container } = render(<Probe source={source} ids={['p1']} when={1} read={['p1']} />);
    await settle();
    expect(JSON.parse(container.textContent!)).toEqual([{ ok: false, savedId: 'p1', reason: 'engine', rejected: words }]);
  });

  it('an answer that arrives after unmount sets nothing', async () => {
    let release: ((r: SavedRowsResult) => void) | undefined;
    const source = { savedRows: () => new Promise<SavedRowsResult>((r) => (release = r)) };
    const view = render(<Probe source={source} ids={['p1']} when={1} read={['p1']} />);
    await settle();
    view.unmount();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    release!(answer('p1', ['r1']));
    await settle();
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });
});

describe('savedRowsWhen — when the rows are asked again', () => {
  const state = (over: Record<string, unknown> = {}): SessionViewState => ({ cursor: 'c1', selections: [], saved: [], tables: [], defaultTable: 'books', views: [], ...over }) as unknown as SessionViewState;
  it('ignores what the rows do not move with', () => {
    expect(savedRowsWhen(state({ views: [{ id: 'v' }], defaultTable: 'loans' }))).toBe(savedRowsWhen(state()));
  });
  it.each([['cursor', 'c2'], ['selections', [{ viewId: 'v' }]], ['saved', [{ id: 'p1' }]], ['tables', [{ name: 'books' }]]] as const)('moves with %s', (field, value) => {
    expect(savedRowsWhen(state({ [field]: value }))).not.toBe(savedRowsWhen(state()));
  });
});

describe('usePhraseLinking', () => {
  function Linking({ source }: { readonly source: SavedRowsSource | undefined }): JSX.Element {
    const linking = usePhraseLinking(createDashboardHover(), source, ['p1'], 1);
    return <span>{typeof linking.rowsOf}</span>;
  }

  it('with no source it reads no rows, and says so (`rowsOf` absent); with one, it reads', () => {
    const a = render(<Linking source={undefined} />);
    const b = render(<Linking source={{ savedRows: (id) => answer(id, ['r1']) }} />);
    expect([a.container.textContent, b.container.textContent]).toEqual(['undefined', 'function']);
  });
});
