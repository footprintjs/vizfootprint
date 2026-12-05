import { describe, expect, it } from 'vitest';
import type { ViewQueryResult } from 'vizfootprint/session';
import {
  FRAME_ROW_LIMIT, lineScaleGroup, type LineScaleCut, type LineScaleMember,
} from './index.js';

const group = { id: 'measure', views: ['near', 'far', 'empty'] };
const baseCut: LineScaleCut = {
  cursor: null,
  tableVersions: new Map([['near', 'n1'], ['far', 'f1'], ['empty', 'e1']]),
};
const nextCut: LineScaleCut = {
  cursor: null,
  tableVersions: new Map([['near', 'n1'], ['far', 'f2'], ['empty', 'e1']]),
};
const quantitative = [{ field: 'measure', type: 'number' }];
type Window = Extract<ViewQueryResult, { ok: true }>;

function windowOf(table: string, values: readonly unknown[], cut: LineScaleCut): Window {
  return {
    ok: true, cursor: cut.cursor, version: cut.tableVersions.get(table)!, columns: ['measure'],
    rows: values.map(measure => ({ measure })), count: values.length, start: 0,
    rowIds: values.map((_, index) => String(index)), positional: true, clauses: [],
  };
}

function member(viewId: string, values: readonly unknown[], cut = baseCut): LineScaleMember {
  return {
    cut, view: { viewId, chartKind: 'line' }, table: viewId,
    encodings: { x: 'measure' }, columns: quantitative, window: windowOf(viewId, values, cut),
  };
}

function members(near = member('near', [10, 20]), far = member('far', [20, 80]), empty = member('empty', [])) {
  return new Map([['near', near], ['far', far], ['empty', empty]]);
}

const noFrame = (reason: string) => ({ ok: false, groupId: 'measure', reason, frames: {} });

describe('a host-owned set of independent line scales', () => {
  it('returns one detached projection for all members, including the successfully empty view', () => {
    const near = { ...member('near', ['10', 20, '', null, Infinity]), view: {
      viewId: 'near', chartKind: 'line', frame: { x: { mode: 'shared', zeroGuide: true } },
    } } as const;
    const empty = { ...member('empty', []), window: { ...windowOf('empty', [], baseCut), columns: ['id'] } };
    const result = lineScaleGroup(group, baseCut, members(near, undefined, empty));
    expect(result).toMatchObject({ ok: true, groupId: 'measure', frames: {
      near: { x: { domain: [10, 80], scale: 'quantitative', guide: 'per-layer', basis: 'rows', zeroGuide: true } },
      far: { x: { domain: [10, 80] } }, empty: { x: { domain: [10, 80] } },
    } });
    expect(result.frames.far?.x.zeroGuide).toBeUndefined();
    expect(result.frames.near?.x.domain).toBe(result.frames.empty?.x.domain);
    expect(Object.isFrozen(result.frames)).toBe(true);
    expect(Object.isFrozen(result.frames.near?.x.domain)).toBe(true);
  });

  it('uses the released frame absence rules and a common zero policy', () => {
    const withZero = (viewId: string, values: readonly number[]) => ({
      ...member(viewId, values), view: { viewId, chartKind: 'line',
        frame: { x: { mode: 'shared' as const, zero: true, zeroGuide: false } },
      },
    });
    const far = withZero('far', [20, 80, 400]);
    const farWindow = windowOf('far', [], baseCut);
    const silence = {
      ...far,
      absence: { field: 'state', states: ['present', 'unavailable'], governs: ['measure'] },
      window: {
        ...farWindow, count: 3, columns: ['measure', 'state'], rowIds: ['1', '2', '3'],
        rows: [{ measure: 20, state: 'present' }, { measure: 80, state: 'present' }, { measure: 400, state: 'unavailable' }],
      },
    };
    const result = lineScaleGroup(group, baseCut, members(withZero('near', [10]), silence, withZero('empty', [])));
    expect(result.frames.far?.x).toMatchObject({ domain: [0, 80], zeroGuide: false });
    const bare = { ...silence, absence: undefined, columns: [...quantitative, { field: 'state', type: 'string', absence: ['present', 'unavailable'] }] };
    expect(lineScaleGroup(group, baseCut, members(withZero('near', [10]), bare, withZero('empty', []))).frames.far?.x.domain).toEqual([0, 80]);
  });

  it('requires the governing state column before a nonempty window can influence the span', () => {
    const far = member('far', [20, 140]);
    const columns = [...quantitative, { field: 'quality', type: 'string', absence: ['present', 'unknown'] }];
    const absence = { field: 'quality', states: ['present', 'unknown'], governs: ['measure'] };
    const base = windowOf('far', [20, 140], baseCut);
    const complete = {
      ...base, columns: ['measure', 'quality'],
      rows: [{ measure: 20, quality: 'present' }, { measure: 140, quality: 'present' }],
    };
    for (const governed of [{ ...far, absence }, { ...far, columns }]) {
      const accepted = lineScaleGroup(group, baseCut, members(undefined, { ...governed, window: complete }));
      expect(accepted.frames.far?.x.domain).toEqual([10, 140]);
      const withdrawal = lineScaleGroup(group, baseCut, members(undefined, { ...governed, window: base }));
      expect(withdrawal).toMatchObject({ ...noFrame('incomplete-window'), viewId: 'far' });
    }
    const unrelated = { ...far, absence: { ...absence, governs: ['score'] } };
    expect(lineScaleGroup(group, baseCut, members(undefined, unrelated)).frames.far?.x.domain).toEqual([10, 140]);
    const empty = { ...member('empty', []), absence,
      window: { ...windowOf('empty', [], baseCut), columns: ['id'] },
    };
    expect(lineScaleGroup(group, baseCut, members(undefined, undefined, empty)).frames.empty?.x.domain).toEqual([10, 80]);
  });

  it('replaces the complete map on a valid refresh and removes it for a refused or stale update', () => {
    let published = lineScaleGroup(group, baseCut, members()).frames;
    expect(published.near?.x.domain).toEqual([10, 80]);
    const near = member('near', [10, 20], nextCut);
    const far = member('far', [20, 140], nextCut);
    const empty = member('empty', [], nextCut);
    published = lineScaleGroup(group, nextCut, members(near, far, empty)).frames;
    expect(Object.values(published).map(frame => frame?.x.domain)).toEqual([[10, 140], [10, 140], [10, 140]]);
    const stale = lineScaleGroup(group, nextCut, members(near, member('far', [20, 80]), empty));
    expect(stale).toMatchObject(noFrame('stale-member'));
    const oldCutWithSameStamps = { ...nextCut };
    const sameStampsWrongCut = { ...far, cut: oldCutWithSameStamps };
    expect(lineScaleGroup(group, nextCut, members(near, sameStampsWrongCut, empty))).toMatchObject(noFrame('stale-member'));
    const refused = lineScaleGroup(group, nextCut, members(near, {
      ...far, window: { ok: false, reason: 'engine', rejected: 'fixture unavailable' },
    }, empty));
    expect(refused).toMatchObject(noFrame('refused-window'));
    published = refused.frames;
    expect(published).toEqual({});

    const sameTokenWrongTableVersion = { ...far, window: { ...windowOf('far', [20, 80], nextCut), version: 'f1' } };
    expect(lineScaleGroup(group, nextCut, members(near, sameTokenWrongTableVersion, empty))).toMatchObject(noFrame('stale-member'));
    const wrongCursor = { ...far, window: { ...windowOf('far', [20, 140], nextCut), cursor: 'old-commit' } };
    expect(lineScaleGroup(group, nextCut, members(near, wrongCursor, empty))).toMatchObject(noFrame('stale-member'));
    const absentStamp = { cursor: null, tableVersions: new Map<string, string | null>() };
    expect(lineScaleGroup(group, absentStamp, members({ ...near, cut: absentStamp }, far, empty))).toMatchObject(noFrame('stale-member'));
  });

  it('distinguishes a complete empty group, an incomplete window and unjudged historical data', () => {
    expect(lineScaleGroup(group, baseCut, members(member('near', []), member('far', [])))).toMatchObject(noFrame('no-span'));
    const far = member('far', [20, 80]);
    const full = windowOf('far', [20, 80], baseCut);
    for (const window of [
      { ...full, count: 3 }, { ...full, start: 1 }, { ...full, columns: [] },
      { ...full, notJudged: [{ table: 'far', reason: 'data-replaced' as const }] },
    ]) {
      expect(lineScaleGroup(group, baseCut, members(undefined, { ...far, window }))).toMatchObject(noFrame('incomplete-window'));
    }
    expect(lineScaleGroup(group, baseCut, new Map())).toMatchObject(noFrame('missing-member'));
  });

  it('accepts a stamped inline table and declines a window under an unbound stamp', () => {
    const cut = { cursor: null, tableVersions: new Map([['near', null], ['far', 'f1'], ['empty', 'e1']]) };
    const near = member('near', [10, 20], cut);
    const far = member('far', [20, 80], cut);
    const empty = member('empty', [], cut);
    expect(lineScaleGroup(group, cut, members(near, far, empty)).frames.near?.x.domain).toEqual([10, 80]);
    cut.tableVersions.delete('near');
    expect(lineScaleGroup(group, cut, members(near, far, empty))).toMatchObject(noFrame('stale-member'));
  });

  it('checks the whole row budget before inspecting any member cell', () => {
    const poison = { get measure() { throw new Error('examined a cell before admission'); } };
    const near = { ...member('near', []), window: {
      ...windowOf('near', [], baseCut), count: FRAME_ROW_LIMIT, rows: Array(FRAME_ROW_LIMIT).fill(poison),
    } };
    expect(lineScaleGroup(group, baseCut, members(near))).toMatchObject(noFrame('row-limit'));
    expect(lineScaleGroup(group, baseCut, members({ ...near, window: { ...near.window, count: 1, rows: [poison] } },
      { ...member('far', []), hostDomain: [0, 100] }))).toMatchObject(noFrame('explicit-domain'));
  });

  it('refuses even identical explicit bounds, including a host override, without changing local inputs', () => {
    const near = member('near', [10, 20]);
    const far = member('far', [20, 80]);
    const bounds = [0, 100] as const;
    const a = { ...near, view: { ...near.view, frame: { x: { mode: 'shared', bounds } } } } as const;
    const b = { ...far, view: { ...far.view, frame: { x: { mode: 'shared', bounds } } } } as const;
    expect(lineScaleGroup(group, baseCut, members(a, b))).toMatchObject(noFrame('explicit-domain'));
    expect(lineScaleGroup(group, baseCut, members({ ...near, hostDomain: bounds }, { ...far, hostDomain: bounds }))).toMatchObject(noFrame('explicit-domain'));
    expect(a.view.frame.x.bounds).toEqual([0, 100]);
  });

  it('refuses wrong members, axes, kinds, units and group declarations', () => {
    const far = member('far', [20, 80]);
    for (const view of [
      { ...far.view, viewId: 'near' }, { ...far.view, chartKind: 'scatter' },
      { ...far.view, layers: [{ layerId: 'layer', table: 'far', chartKind: 'line', channels: ['x'] }] },
    ]) expect(lineScaleGroup(group, baseCut, members(undefined, { ...far, view }))).toMatchObject(noFrame('unsupported-view'));

    for (const x of [{ mode: 'independent' }, { mode: 'shared', transform: 'log' }, { mode: 'shared', zero: true }] as const) {
      expect(lineScaleGroup(group, baseCut, members(undefined, { ...far, view: { ...far.view, frame: { x } } }))).toMatchObject(noFrame('incompatible-axis'));
    }
    const patches: readonly Partial<LineScaleMember>[] = [
      { encodings: {} }, { encodings: { x: '' } },
      { columns: [{ field: 'measure', type: 'string' }] }, { columns: [{ field: 'other', type: 'number' }] },
    ];
    for (const patch of patches) expect(lineScaleGroup(group, baseCut, members(undefined, { ...far, ...patch }))).toMatchObject(noFrame('incompatible-axis'));
    expect(lineScaleGroup(group, baseCut, members({ ...member('near', [10]), unit: 'ms' }, { ...far, unit: 's' }))).toMatchObject(noFrame('incompatible-axis'));
    for (const views of [['near'], ['near', 'near'], ['near', '']]) {
      expect(lineScaleGroup({ ...group, views }, baseCut, members())).toMatchObject(noFrame('invalid-group'));
    }
    expect(lineScaleGroup({ ...group, id: '' }, baseCut, members())).toMatchObject({ ok: false, reason: 'invalid-group' });
  });
});
