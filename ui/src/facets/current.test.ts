// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { buildDashboard, type ViewEncodingDecl } from 'vizfootprint/def';
import { emptySelection, mountFacetGrid, type FacetSource } from '../index.js';

// Lookup during update       | Retired scope            | Uninterrupted scope
// Before the first read      | No visible or group read | Both reads can proceed
// After the visible read     | No group read            | Both reads can proceed
// After the membership read  | Unavailable, zero marks  | Two panels and two marks
it.each(['before reads', 'after visible', 'after membership', 'uninterrupted'] as const)(
  'keeps the newest update when the host reports its scope: %s',
  async (interruptAt) => {
    const view: ViewEncodingDecl = {
      viewId: 'dots',
      chartKind: 'point',
      channels: ['x', 'y'],
      initial: { x: 'x', y: 'y' },
      facet: { field: 'g' },
    };
    const board = buildDashboard({
      defaultTable: 't',
      encodings: [view],
      actors: { dots: { actor: 'user' } },
      data: {
        t: {
          key: 'id',
          rows: [
            { id: 'a', g: 'A', x: 1, y: 2 },
            { id: 'b', g: 'B', x: 4, y: 5 },
          ],
        },
      },
    });
    const session = board.createSession({ as: 'user' });
    const visible = vi.fn<FacetSource['viewQuery']>((q) => session.viewQuery(q));
    const membership = vi.fn<NonNullable<FacetSource['readUniverse']>>((_id, q) => session.viewQuery(q));
    let scope: FacetSource | undefined = {
      cursor: session.cursor(),
      version: null,
      viewQuery: visible,
      readUniverse: membership,
    };
    const state = {
      encodings: session.viewEncodings('dots'),
      size: { width: 640, height: 400 },
      selection: emptySelection('dots'),
      hover: null,
      theme: {},
    };
    const root = document.body.appendChild(document.createElement('div'));
    const captions = () => [...root.querySelectorAll('figcaption')].map((c) => c.textContent);
    const marks = () => root.querySelectorAll('circle.vzf-dot').length;
    let armed = false;
    let newer: Promise<void> | undefined;
    let newerStatus: Element | null = null;
    const grid = mountFacetGrid(root, {
      view,
      table: 't',
      callbacks: { emit: vi.fn(), hover: vi.fn(), navigate: vi.fn(), reencodeRequest: vi.fn() },
      current() {
        const captured = scope;
        const point = membership.mock.calls.length
          ? 'after membership'
          : visible.mock.calls.length
          ? 'after visible'
          : 'before reads';
        if (armed && interruptAt === point) {
          armed = false;
          scope = undefined;
          newer = grid.update(state);
          newerStatus = root.querySelector('[role=status]');
        }
        return captured;
      },
    });
    try {
      // Begin with a populated grid, so retirement must remove an existing paint.
      await grid.update(state);
      expect(captions()).toEqual(['A · 1 row', 'B · 1 row']);
      expect(marks()).toBe(2);
      visible.mockClear();
      membership.mockClear();
      armed = true;
      await grid.update(state);
      await newer;
      if (interruptAt === 'uninterrupted') {
        expect(newer).toBeUndefined();
        expect(captions()).toEqual(['A · 1 row', 'B · 1 row']);
        expect(marks()).toBe(2);
        expect(root.querySelector('[role=status]')).toBeNull();
      } else {
        expect(root.querySelector('[role=status]')?.textContent).toContain('unavailable');
        expect(root.querySelector('[role=status]')).toBe(newerStatus);
        expect(captions()).toEqual([]);
        expect(marks()).toBe(0);
      }
      expect(visible).toHaveBeenCalledTimes(interruptAt === 'before reads' ? 0 : 1);
      expect(membership).toHaveBeenCalledTimes(
        interruptAt === 'after membership' || interruptAt === 'uninterrupted' ? 1 : 0,
      );
      expect(session.log.records).toHaveLength(0);
    } finally {
      grid.unmount();
      root.remove();
      await board.close();
    }
  },
);
