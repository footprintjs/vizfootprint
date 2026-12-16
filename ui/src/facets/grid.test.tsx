// @vitest-environment jsdom
/**
 * case                         | 5.0.0                     | facet grid
 * facet bound on a point view  | one plot                   | one named cell per value
 * brush on A                   | host splits panels         | one interval on the view, B's matching row reaches the linked view
 * shared / independent axes    | host supplies four scales  | independently chosen per axis
 * incomplete or stale universe | host checks its own reads  | clear grid with an explicit status
 * no universe permission       | ordinary view read         | only observed groups
 * exactly MAX / MAX + 1        | no grid cap                | all panels / exact count in refusal
 */
import { expect, it, vi } from 'vitest';
import { fireEvent } from '@testing-library/dom';
import { buildDashboard, type ViewEncodingDecl } from 'vizfootprint/def';
import type { ViewQueryResult } from 'vizfootprint/session';
import {
  createSessionView,
  sessionSource,
  emptySelection,
  mountFacetGrid,
  MAX_FACETS,
  type FacetSource,
} from '../index.js';
import { polyfillPointerEvent } from '../contract/pointerEvent.coverage.helpers.js';

polyfillPointerEvent();

const rows = [
  { id: 'b8', cohort: 'B', dose: 8, response: 100 },
  { id: 'a2', cohort: 'A', dose: 2, response: 10 },
  { id: 'b3', cohort: 'B', dose: 3, response: 40 },
  { id: 'a4', cohort: 'A', dose: 4, response: 25 },
];

async function example(
  typed: boolean,
  scales?: NonNullable<ViewEncodingDecl['facet']>['scales'],
  positional = false,
  observations: readonly typeof rows[number][] = rows,
) {
  const view: ViewEncodingDecl = {
    viewId: 'dots',
    chartKind: 'point',
    channels: ['x', 'y'],
    initial: { x: 'dose', y: 'response' },
    facet: { field: 'cohort', ...(scales ? { scales } : { columns: 2 }) },
  };
  const board = buildDashboard({
    defaultTable: 't',
    data: {
      other: { key: 'id', rows: [...rows, { id: 'c9', cohort: 'C', dose: 9, response: 99 }] },
      t: {
        rows: observations,
        ...(positional ? {} : { key: 'id' }),
        ...(typed
          ? {
              columns: {
                id: { type: 'string' },
                dose: { type: 'number' },
                response: { type: 'number' },
                cohort: { type: 'string' },
              },
            }
          : {}),
      },
    },
    actors: { dots: { actor: 'user' }, linked: { actor: 'user' } },
    encodings: [view],
    links: [
      { source: 'dots', kind: 'interval', target: 'linked', response: 'filter' },
      { source: 'linked', kind: 'point', target: 'dots', response: 'filter' },
    ],
  });
  const session = board.createSession({ as: 'user' });
  const store = createSessionView(sessionSource(session), { as: 'user' });
  await store.refresh();
  const el = document.body.appendChild(document.createElement('div'));
  const acts: ReturnType<typeof store.emit>[] = [];
  const callbacks = {
    emit(body: Parameters<typeof store.emit>[1]) {
      acts.push(store.emit('dots', body));
    },
    hover: vi.fn(),
    navigate: vi.fn(),
    reencodeRequest: vi.fn(),
  };
  let source: FacetSource = { cursor: session.cursor(), version: null, viewQuery: (q) => session.viewQuery(q) };
  const grid = mountFacetGrid(el, { view, table: 't', callbacks, current: () => source });
  const update = (hover: readonly string[] | null = null, size = { width: 640, height: 420 }) =>
    grid.update({
      encodings: session.viewEncodings('dots'),
      size,
      hover,
      selection: emptySelection('dots'),
      theme: {},
    });
  const close = async () => {
    grid.unmount();
    el.remove();
    store.dispose();
    await board.close();
  };
  return {
    el,
    session,
    store,
    acts,
    update,
    close,
    source,
    callbacks,
    replace: (s: FacetSource) => {
      source = s;
    },
  };
}

it('counts the rows of a panel as people write them, in its caption and in its name', async () => {
  const many = Array.from({ length: 1200 }, (_, i) => ({ id: `a${i}`, cohort: 'A', dose: i, response: i }));
  const f = await example(true, undefined, false, [...many, rows[0]!]);
  try {
    await f.update();
    const figures = [...f.el.querySelectorAll('figure')];
    expect(figures.map((el) => el.querySelector('figcaption')?.textContent)).toEqual(['A · 1,200 rows', 'B · 1 row']);
    expect(figures.map((el) => el.getAttribute('aria-label'))).toEqual(['A · 1,200 rows', 'B · 1 row']);
  } finally {
    await f.close();
  }
});

it.each([false, true])('draws the two panels and records one brush through the view (typed=%s)', async (typed) => {
  const f = await example(typed);
  try {
    expect(f.session.viewEncodings('dots').facet).toBe('cohort');
    expect(f.store.getState().views.find((v) => v.viewId === 'dots')?.facet?.field).toBe('cohort');
    await f.update();
    const figures = [...f.el.querySelectorAll('figure')];
    expect(figures.map((el) => el.querySelector('figcaption')?.textContent)).toEqual(['A · 2 rows', 'B · 2 rows']);
    expect(figures.map((el) => el.querySelectorAll('.vzf-dot').length)).toEqual([2, 2]);
    const svg = figures[0]!.querySelector('svg.vzf-scatter')!;
    const at = (i: number) => {
      const dot = svg.querySelectorAll('.vzf-dot')[i]!;
      return {
        pointerId: 1,
        clientX: Number(dot.getAttribute('cx')) + (i === 0 ? -0.5 : 0.5),
        clientY: Number(dot.getAttribute('cy')),
      };
    };
    fireEvent.pointerDown(svg, at(0));
    fireEvent.pointerMove(svg, at(1));
    fireEvent.pointerUp(svg, at(1));
    expect(f.acts).toHaveLength(1);
    expect((await f.acts[0]!).ok).toBe(true);
    expect(f.session.log.records).toHaveLength(1);
    const record = f.session.log.records[0]!;
    expect(record).toMatchObject({ viewId: 'dots', field: 'dose', kind: 'interval' });
    const [low, high] = record.value as number[];
    expect(low!).toBeLessThanOrEqual(2);
    expect(high!).toBeGreaterThanOrEqual(4);
    expect(high!).toBeLessThan(8);
    const answer = await f.session.viewQuery({ viewId: 'linked', table: 't' });
    expect(answer.ok && answer.rowIds).toEqual(['a2', 'b3', 'a4']);
  } finally {
    await f.close();
  }
});

it('preserves cells across refresh and removes groups, restores them only from the permitted universe', async () => {
  const f = await example(false);
  try {
    const all = await f.source.viewQuery({ viewId: 'dots', table: 't' });
    if (!all.ok) throw Error(all.rejected);
    let visible = all;
    const scope = { ...f.source, viewQuery: () => visible };
    f.replace(scope);
    await f.update();
    const first = f.el.querySelector('figure');
    visible = { ...all, count: 1, rows: [rows[1]!], rowIds: ['a2'] };
    await f.update();
    expect(f.el.querySelector('figure')).toBe(first);
    expect(f.el.querySelectorAll('figure')).toHaveLength(1);
    const readUniverse = vi.fn(() => all);
    f.replace({ ...scope, readUniverse });
    await f.update();
    expect(readUniverse).toHaveBeenCalledWith('dots', {
      viewId: null,
      table: 't',
      columns: ['cohort'],
      limit: 100000,
    });
    expect([...f.el.querySelectorAll('figcaption')].map((c) => c.textContent)).toEqual(['A · 1 row']);
    visible = { ...visible, count: 3 };
    await f.update();
    expect(readUniverse).toHaveBeenCalledTimes(1);
    expect(f.el.querySelectorAll('figure')).toHaveLength(0);
    expect(f.el.textContent).toContain('incomplete');
  } finally {
    await f.close();
  }
});

it('draws the inclusive limit; refuses one more with the actual count', async () => {
  const f = await example(false);
  try {
    const all = await f.source.viewQuery({ viewId: 'dots', table: 't' });
    if (!all.ok) throw Error(all.rejected);
    let n = MAX_FACETS;
    f.replace({
      ...f.source,
      viewQuery: () => {
        const rows = Array.from({ length: n }, (_, i) => ({ id: String(i), cohort: i, dose: i, response: i }));
        return { ...all, rows, count: n, rowIds: rows.map((r) => r.id) };
      },
    });
    await f.update();
    expect(f.el.querySelectorAll('figure')).toHaveLength(16);
    expect(f.el.querySelectorAll('circle.vzf-dot')).toHaveLength(0);
    expect(f.el.textContent).toContain('too short');
    const roomy = { width: 1000, height: 2000 };
    await f.update(null, roomy);
    expect(
      [...f.el.querySelectorAll('figure')].map((cell) => cell.querySelectorAll('circle.vzf-dot').length),
    ).toEqual(Array(16).fill(1));
    n++;
    await f.update(null, roomy);
    expect(f.el.querySelectorAll('circle.vzf-dot')).toHaveLength(0);
    expect(f.el.querySelectorAll('figure')).toHaveLength(0);
    expect(f.el.querySelector('[role=status]')?.textContent).toContain('17 facet groups');
  } finally {
    await f.close();
  }
});

it('drops stale and retired reads, keeps the winning update, handles a rejected read and unmount', async () => {
  const f = await example(false);
  try {
    const all = await f.source.viewQuery({ viewId: 'dots', table: 't' });
    let resolve!: (v: ViewQueryResult) => void;
    const pending = () =>
      new Promise<ViewQueryResult>((r) => {
        resolve = r;
      });
    f.replace({ ...f.source, viewQuery: pending });
    const old = f.update();
    f.replace(f.source);
    await f.update();
    resolve(all);
    await old;
    expect(f.el.querySelectorAll('figure')).toHaveLength(2);
    let entered!: () => void;
    const started = new Promise<void>((done) => {
      entered = done;
    });
    f.replace({
      ...f.source,
      readUniverse: () => {
        entered();
        return pending();
      },
    });
    const retired = f.update();
    await started;
    f.replace(f.source);
    resolve(all);
    await retired;
    expect(f.el.textContent).toContain('permission');
    f.replace({
      ...f.source,
      viewQuery: () => {
        throw Error('private source message');
      },
    });
    await f.update();
    expect(f.el.textContent).toContain('could not be read');
    let reject!: (reason: Error) => void;
    f.replace({
      ...f.source,
      viewQuery: () =>
        new Promise((_r, j) => {
          reject = j;
        }),
    });
    const failed = f.update();
    f.replace(f.source);
    await f.update();
    reject(Error('stale'));
    await failed;
    expect(f.el.querySelectorAll('figure')).toHaveLength(2);
    f.replace({ ...f.source, viewQuery: pending });
    const last = f.update();
    await f.close();
    resolve(all);
    await last;
    await f.update();
    expect(f.el.children).toHaveLength(0);
  } finally {
    if (f.el.isConnected) await f.close();
  }
});

it('refuses unavailable sources, layered or ordinary declarations and missing bindings without a read', async () => {
  const el = document.createElement('div');
  const query = vi.fn();
  const callbacks = { emit: vi.fn(), navigate: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn() };
  const state = {
    size: { width: 320, height: 200 },
    encodings: { x: 'x', y: 'y', facet: 'g' },
    selection: emptySelection('v'),
    hover: null,
    theme: {},
  };
  const view = { viewId: 'v', chartKind: 'point', channels: ['x', 'y'], facet: { field: 'g' } };
  const scope = { cursor: null, version: null, viewQuery: query };
  for (const [decl, source, bindings] of [
    [view, undefined, state.encodings],
    [{ ...view, facet: undefined }, scope, state.encodings],
    [{ ...view, layers: [{ layerId: 'p', table: 't', chartKind: 'point' }] }, scope, state.encodings],
    [{ ...view, chartKind: 'line' }, scope, state.encodings],
    [view, scope, {}],
    [view, scope, { facet: 'g' }],
    [view, scope, { facet: 'g', x: 'x' }],
  ] as const) {
    const grid = mountFacetGrid(el, {
      view: decl as ViewEncodingDecl,
      table: 't',
      callbacks,
      current: () => source,
    });
    await grid.update({ ...state, encodings: bindings as Record<string, string> });
    expect(el.querySelector('[role=status]')?.textContent).toBeTruthy();
    grid.unmount();
  }
  expect(query).not.toHaveBeenCalled();
});

it('echoes a keyed hover into the right cells and emits original keys without a selection act', async () => {
  const f = await example(false);
  try {
    const all = await f.source.viewQuery({ viewId: 'dots', table: 't' });
    if (!all.ok) throw Error(all.rejected);
    f.replace({
      ...f.source,
      viewQuery: () => ({
        ...all,
        key: 'originalKey',
        columns: [...all.columns, 'originalKey'],
        rows: all.rows.map((row) => ({ ...row, originalKey: 'key-' + row.id })),
      }),
    });
    await f.update(['key-a2', 'key-b8']);
    expect(
      [...f.el.querySelectorAll('figure')].map((el) => el.querySelectorAll('circle.vzf-hovered').length),
    ).toEqual([1, 1]);
    const dots = f.el.querySelectorAll('circle.vzf-dot');
    fireEvent.pointerOver(dots[1]!, { pointerType: 'mouse' });
    expect(f.callbacks.hover).toHaveBeenLastCalledWith(['key-a4']);
    expect(f.session.log.records).toHaveLength(0);
  } finally {
    await f.close();
  }
});

it('chooses the square grid when columns are omitted and voices the original positional row id', async () => {
  const f = await example(false, { x: 'independent' }, true);
  try {
    const read = await f.source.viewQuery({ viewId: 'dots', table: 't' });
    if (!read.ok) throw Error(read.rejected);
    expect(read.positional).toBe(true);
    f.replace({
      ...f.source,
      viewQuery: () => ({
        ...read,
        columns: [...read.columns, '$facetRowId'],
        rows: read.rows.map((r) => ({ ...r, $facetRowId: 'real source column' })),
      }),
    });
    await f.update();
    expect(f.el.querySelector<HTMLElement>('.vzf-facet-grid')!.style.gridTemplateColumns).toContain('repeat(2');
    fireEvent.pointerOver(f.el.querySelector('circle.vzf-dot')!, { pointerType: 'mouse' });
    expect(f.callbacks.hover).toHaveBeenLastCalledWith([read.rowIds[1]]);
  } finally {
    await f.close();
  }
});

// The visible A rows and the extra membership read share a cut. Only the issuing session can identify
// which rows came from its permitted table query. Lookalike windows deliberately share column names.
it.each([
  'unfiltered',
  'truncated',
  'filtered',
  'other table',
  'other session',
  'other field',
  'detached',
  'edited membership',
  'edited visible',
  'refused',
  'throws',
  'no grant',
] as const)('checks the membership query before naming an empty group: %s', async (mode) => {
  const f = await example(true);
  const other = await example(true);
  try {
    const select = { rawValue: 'A', encoding: { kind: 'point', field: 'cohort' } } as const;
    expect((await f.store.emit('linked', select)).ok).toBe(true);
    expect((await other.store.emit('linked', select)).ok).toBe(true);
    const scope: FacetSource = {
      ...f.source,
      cursor: f.session.cursor(),
      async viewQuery(q) {
        const result = await f.session.viewQuery(q);
        if (mode === 'edited visible' && result.ok)
          Object.assign(result, { count: 1, rows: result.rows.slice(0, 1), rowIds: result.rowIds.slice(0, 1) });
        return result;
      },
    };
    const readUniverse: NonNullable<FacetSource['readUniverse']> = async (_id, q) => {
      switch (mode) {
        case 'truncated':
          return f.session.viewQuery({ ...q, limit: 1 });
        case 'filtered':
          return f.session.viewQuery({ ...q, viewId: 'dots' });
        case 'other table':
          return f.session.viewQuery({ ...q, table: 'other' });
        case 'other session':
          return other.session.viewQuery(q);
        case 'other field':
          return f.session.viewQuery({ ...q, columns: ['id'] });
        case 'edited membership': {
          const result = await f.session.viewQuery(q);
          if (result.ok) Object.assign(result, { rows: result.rows.map((row) => ({ ...row, cohort: 'A' })) });
          return result;
        }
        case 'refused':
          return { ok: false, reason: 'unknown-view', rejected: 'unavailable' };
        case 'throws':
          throw Error('unavailable');
        case 'detached':
          return structuredClone(await f.session.viewQuery(q));
        default:
          return f.session.viewQuery(q);
      }
    };
    f.replace(mode === 'no grant' ? scope : { ...scope, readUniverse });
    await f.update();
    const titles = [...f.el.querySelectorAll('figcaption')].map((c) => c.textContent);
    if (mode === 'unfiltered') {
      expect(titles).toEqual(['A · 2 rows', 'B · 0 rows']);
      expect(f.el.textContent).not.toContain('membership is incomplete');
    } else if (mode === 'truncated') {
      expect(titles).toEqual([]);
      expect(f.el.textContent).toContain('incomplete');
    } else {
      expect(titles).toEqual([mode === 'edited visible' ? 'A · 1 row' : 'A · 2 rows']);
      expect(f.el.querySelector('[role=status]')?.textContent).toContain('membership is incomplete');
    }
    expect(f.session.log.records).toHaveLength(1);
  } finally {
    await other.close();
    await f.close();
  }
});

it('keeps genuine zero and names the missing position only in its own panel', async () => {
  const grid = await example(true, undefined, false, [
    { id: 'a', cohort: 'A', dose: 0, response: 0 },
    { id: 'absent', cohort: 'A', dose: 2, response: null as unknown as number },
    { id: 'b', cohort: 'B', dose: 3, response: 4 },
  ]);
  try {
    await grid.update();
    const panels = Array.from(grid.el.querySelectorAll('svg.vzf-scatter'));
    expect(panels.map(panel => panel.querySelectorAll('circle.vzf-dot').length)).toEqual([1, 1]);
    expect(panels[0]!.closest('figure')!.textContent).toContain('1 row draws nothing');
    expect(panels[1]!.closest('figure')!.textContent).not.toContain('no value to draw');
  } finally { await grid.close(); }
});
