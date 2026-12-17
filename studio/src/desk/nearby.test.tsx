// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { createPointIndex } from 'vizfootprint/interaction';
import { createDashboardHover, useViewInteractions, VizLine } from 'vizfootprint/ui';
import { Desk, DeskFigure, type DeskCharts } from './index.js';
import { BOOKS, openLibrary, stubObservers } from './desk.fixture.js';

stubObservers();
afterEach(cleanup);

const data = BOOKS.map(book => ({ at: book.year, value: book.pages, rowIds: [book.id] }));
const slider = { name: /Select by nearest/ };

function libraryCell() {
  const bind = vi.fn();
  const nearby = { field: 'id', createIndex: createPointIndex, bind };
  let binding!: ReturnType<typeof useViewInteractions>;
  const charts: DeskCharts = desk => {
    binding = useViewInteractions(desk.view, 'years', { nearby, readOnly: desk.readOnly });
    const { chart } = binding;
    return [{ id: 'years', render: size => <VizLine {...size} {...chart}
      encoding={desk.shown.years} data={data} hover={desk.hoverPortOf('years')} /> }];
  };
  return { charts, binding: () => binding, bind };
}

it('previews a shared mean on the desk, records both source IDs in one step and replays that choice', async () => {
  const { session, view } = openLibrary('id');
  const { charts, binding } = libraryCell();
  const hover = createDashboardHover();
  try {
    await view.refresh();
    const app = render(<Desk view={view} charts={charts} hover={hover} />);
    const mark = () => app.container.querySelectorAll('.vzf-line-dot')[1]!;
    const control = await app.findByRole('slider', slider);
    expect(mark().querySelector('title')!.textContent).toContain('1971 · mean pages 248 (2 rows)');
    fireEvent.pointerEnter(mark());
    expect(hover.get()).toEqual({ table: 'books', ids: ['b2', 'b3'] });
    fireEvent.pointerLeave(mark());
    expect(hover.get()).toBeNull();
    fireEvent.focus(control);
    fireEvent.keyDown(control, { key: 'ArrowRight' });
    expect(control.getAttribute('aria-valuetext')).toContain('b2, b3');
    expect(session.log.records).toHaveLength(0);
    await act(async () => { fireEvent.keyDown(control, { key: 'Enter' }); });
    await waitFor(() => expect(binding().own).toMatchObject({ field: 'id', kind: 'match', value: { values: ['b2', 'b3'] } }));
    expect(session.log.records).toHaveLength(1);
    expect(binding().selection.pickOrigin).toMatchObject({ method: 'nearest', marks: 1, tied: false });
    expect(await session.selectedRows('books')).toEqual(BOOKS.slice(1, 3));
    const commit = session.log.records[0]!.id;
    await act(async () => { await view.clear('years'); });
    expect(binding().own).toBeUndefined();
    await act(async () => { await view.seek(commit); });
    expect(await session.selectedRows('books')).toEqual(BOOKS.slice(1, 3));
    expect(binding().selection.pickOrigin?.method).toBe('nearest');
    expect(session.log.records).toHaveLength(2);
    app.unmount();
  } finally {
    view.dispose();
  }
});

it('retires the live command in Present and withholds both chart handlers and dispatch in a pinned figure', async () => {
  const { session, view } = openLibrary('id');
  const { charts, binding, bind } = libraryCell();
  try {
    await view.refresh();
    await view.emit('years', { rawValue: { values: ['b2', 'b3'] }, encoding: { kind: 'match', field: 'id' } });
    session.bookmark('Two books');
    await view.refresh();
    const count = session.log.records.length;
    const app = render(<Desk view={view} charts={charts} />);
    await app.findByRole('slider', slider);
    const choose = bind.mock.calls.at(-1)![0];
    const id = app.container.querySelector('[data-vzf-nearby]')!.getAttribute('data-vzf-nearby');
    await act(async () => { fireEvent.click(app.container.querySelector('[data-vzf="present"]')!); });
    await waitFor(() => expect(app.container.querySelector('[data-vzf="cockpit"]')?.getAttribute('data-readonly')).toBe('true'));
    expect(app.queryByRole('slider', slider)).toBeNull();
    expect(bind).toHaveBeenLastCalledWith(null);
    expect(choose(id)).toBe(false);
    const check = async () => {
      const current = binding();
      expect(current.chart).not.toHaveProperty('nearby');
      expect(current.chart).not.toHaveProperty('onEmit');
      expect(current.own).toMatchObject({ field: 'id', value: { values: ['b2', 'b3'] } });
      expect(await current.clear()).toMatchObject({ ok: false });
      expect(await current.select('id', 'b4')).toMatchObject({ ok: false });
      expect(await current.onEmit({ rawValue: 'b1', encoding: { kind: 'point', field: 'id' } })).toMatchObject({ ok: false });
      expect(session.log.records).toHaveLength(count);
      expect(await session.selectedRows('books')).toEqual(BOOKS.slice(1, 3));
    };
    await check();
    app.unmount();
    const figure = render(<DeskFigure view={view} charts={charts} cellWidth={420} cellHeight={230}
      highlighted={{ viewId: 'years', ids: ['b2', 'b3'] }} />);
    expect(figure.container.querySelectorAll('.vzf-line-dot')[1]!.getAttribute('data-hovered')).toBe('all');
    expect(figure.queryByRole('slider', slider)).toBeNull();
    await check();
    figure.unmount();
  } finally {
    view.dispose();
  }
});
