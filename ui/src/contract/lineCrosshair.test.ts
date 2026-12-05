// @vitest-environment jsdom
// case | ordinary | enabled
// pointer / keyboard | independent chart controls | the same x and evidence on both panels
// real zero / null / mixed / missing row | local marker means | four distinct answers
// stale cut / missing column | local frames | whole group cleared
import { expect, it, vi } from 'vitest';
import { act } from 'react';
import { buildDashboard } from 'vizfootprint/def';
import { createSessionView, sessionSource } from '../adapter/sessionView.js';
import { createLineCrosshair } from '../adapter/lineCrosshair/controller.js';
import type { LineScaleMember } from '../adapter/lineScaleGroup.js';
import { lineRenderer } from './renderers.js';
import { emptySelection } from './selection.js';
import { RENDERER_PROTOCOL_VERSION, type RenderState } from './types.js';

it.each([true, false])(
  'inspects the bound stock lines and clears both after invalidation (typed=%s)',
  async (typed) => {
    const ids = ['near', 'far'];
    const encodings = { x: 'x', y: 'y', color: 'team' };
    const decl = ids.map((viewId) => ({
      viewId,
      table: viewId,
      chartKind: 'line' as const,
      channels: Object.keys(encodings),
      initial: encodings,
    }));
    const columns = {
      x: { type: 'number' as const },
      y: { type: 'number' as const },
      team: { type: 'string' as const },
    };
    const data = Object.fromEntries(
      ids.map((id, i) => [
        id,
        {
          ...(typed ? { columns } : {}),
          rows: (i
            ? [
                [2, 0],
                [4, null],
                [5, null],
                [5, 9],
              ]
            : [
                [1, 3],
                [2, 4],
                [2, 8],
                [3, 9],
              ]
          ).map(([x, y]) => ({ x, y, team: 'Rate' })),
        },
      ]),
    );
    const dashboard = buildDashboard({
      defaultTable: 'near',
      data,
      actors: Object.fromEntries(ids.map((id) => [id, { actor: 'user' }])),
      encodings: decl,
    });
    const session = dashboard.createSession({ as: 'user' });
    const store = createSessionView(sessionSource(session), { as: 'user' });
    const model = createLineCrosshair({ id: 'x', views: ids }, [{ source: 'near', target: 'far' }]);
    const cut = { cursor: session.cursor(), tableVersions: new Map<string, string | null>() };
    const emit = vi.fn();
    const hosts = ids.map((id) => {
      const el = document.body.appendChild(document.createElement('section'));
      const mount = lineRenderer({ selectSeries: true }, { crosshair: model }).mount(el, {
        viewId: id,
        protocolVersion: RENDERER_PROTOCOL_VERSION,
        callbacks: { emit, hover: vi.fn(), reencodeRequest: vi.fn(), navigate: vi.fn() },
      });
      return { el, mount };
    });
    try {
      await store.refresh();
      const members = new Map<string, LineScaleMember>();
      for (const view of decl) {
        const window = await session.viewQuery({ viewId: view.viewId, table: view.table, limit: 20 });
        if (!window.ok) throw new Error('fixture query');
        cut.tableVersions.set(view.table, window.version);
        members.set(view.viewId, {
          view,
          table: view.table,
          encodings,
          cut,
          window,
          ...(typed ? { unit: 'km' } : {}),
          columns: store.getState().columns[view.table]!,
        });
      }
      const frames = model.update(cut, members);
      expect(frames.ok).toBe(true);
      for (const [i, { mount }] of hosts.entries()) {
        const id = ids[i]!,
          member = members.get(id)!;
        if (!member.window.ok) throw new Error('fixture');
        const state: RenderState = {
          rows: member.window.rows,
          encodings,
          selection: emptySelection(id),
          frame: frames.frames[id],
          theme: {},
          hover: null,
          size: { width: i ? 350 : 630, height: 300 },
        };
        mount.update(state);
      }
      const near = hosts[0]!.el,
        far = hosts[1]!.el;
      const control = near.querySelector<HTMLElement>('button[aria-keyshortcuts]')!;
      expect(far.querySelector('[aria-keyshortcuts]')).toBeNull();
      const key = (key: string) =>
        act(() => {
          control.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
        });
      const svg = near.querySelector('svg.vzf-line')!;
      const move = (x: number, y: number, primary = true, buttons = 0, kind = 'mouse') =>
        act(() => {
          const event = new MouseEvent('pointermove', { clientX: x, clientY: y, buttons, bubbles: true });
          Object.defineProperties(event, { isPrimary: { value: primary }, pointerType: { value: kind } });
          svg.dispatchEvent(event);
        });
      Object.defineProperty(svg, 'getScreenCTM', { configurable: true, value: () => null });
      move(150, 110);
      Object.defineProperty(svg, 'getScreenCTM', { value: () => ({ inverse: () => ({}) }) });
      Object.defineProperty(svg, 'createSVGPoint', {
        value: () => ({
          x: 0,
          y: 0,
          matrixTransform() {
            return this;
          },
        }),
      });
      const spot = Number(near.querySelectorAll('.vzf-line-dot')[1]!.getAttribute('cx'));
      move(spot, 110, false);
      move(spot, 110, true, 1);
      move(spot, 110, true, 0, 'touch');
      expect(near.querySelector('.vzf-line-crosshair-values')).toBeNull();
      for (const [x, y] of [
        [-1, 100],
        [999, 100],
        [100, -1],
        [100, 500],
      ] as const) {
        move(spot, 110);
        expect(near.querySelector('.vzf-line-crosshair-values')?.getAttribute('aria-live')).toBe('off');
        move(x, y);
        expect(near.querySelector('.vzf-line-crosshair-values')).toBeNull();
      }
      act(() => {
        control.focus();
      });
      key('Tab');
      key('Home');
      key('ArrowRight');
      const text = () => near.querySelector('.vzf-line-crosshair-values')?.textContent;
      expect(text()).toContain('near / Rate · y · 6 (2 rows)');
      expect(text()).toContain('far / Rate · y · 0 (1 row)');
      expect(near.querySelector('.vzf-line-crosshair')?.getAttribute('x1')).not.toBe(
        far.querySelector('.vzf-line-crosshair')?.getAttribute('x1'),
      );
      key('ArrowRight');
      expect(text()).toContain('far / Rate · y · no observation at this x');
      key('ArrowRight');
      expect(text()).toContain('far / Rate · y · value missing');
      key('ArrowRight');
      expect(text()).toContain('far / Rate · y · incomplete');
      act(() => {
        control.blur();
      });
      expect(text()).toBeUndefined();
      act(() => {
        control.focus();
      });
      key('Escape');
      expect(text()).toBeUndefined();
      act(() => {
        control.click();
      });
      key('Home');
      expect(text()).toContain(typed ? 'x = 1 km' : 'x = 1');
      expect(emit).not.toHaveBeenCalled();
      act(() => {
        if (typed) hosts.pop()!.mount.unmount();
        else model.update({ ...cut }, members);
      });
      far.remove();
      for (const h of hosts)
        expect(
          h.el.querySelector('.vzf-line-crosshair-values,.vzf-line-crosshair,[aria-keyshortcuts]'),
        ).toBeNull();
    } finally {
      for (const h of hosts) {
        h.mount.unmount();
        h.el.remove();
      }
      store.dispose();
      await dashboard.close();
    }
  },
);

it('labels a single ungrouped series with its ordinary value field', () => {
  const ids = ['a', 'b'];
  const cut = { cursor: null, tableVersions: new Map([['t', null]]) };
  const encodings = { x: 'x' };
  const columns = [
    { field: 'x', type: 'number' },
    { field: 'value', type: 'number' },
  ];
  const rows = [{ x: 4, value: 0 }];
  const window = {
    ok: true as const,
    cursor: null,
    version: null,
    columns: ['x', 'value'],
    rows,
    count: 1,
    start: 0,
    positional: true,
    rowIds: ['0'],
    clauses: [],
  };
  const model = createLineCrosshair({ id: 'g', views: ids }, [{ source: 'a', target: 'b' }]);
  const shared = model.update(
    cut,
    new Map(
      ids.map((id) => [
        id,
        { cut, encodings, columns, view: { viewId: id, chartKind: 'line' }, table: 't', window },
      ]),
    ),
  );
  const el = document.body.appendChild(document.createElement('section'));
  const mount = lineRenderer({}, { crosshair: model }).mount(el, {
    viewId: 'a',
    protocolVersion: RENDERER_PROTOCOL_VERSION,
    callbacks: { hover: vi.fn(), emit: vi.fn(), reencodeRequest: vi.fn(), navigate: vi.fn() },
  });
  try {
    mount.update({
      rows,
      encodings,
      frame: shared.frames.a,
      theme: {},
      hover: null,
      size: { width: 480, height: 300 },
      selection: emptySelection('a'),
    });
    act(() => {
      el.querySelector<HTMLElement>('button[aria-keyshortcuts]')!.focus();
    });
    expect(el.querySelector('li')?.textContent).toBe('a · value · 0 (1 row)');
  } finally {
    mount.unmount();
    el.remove();
  }
});
