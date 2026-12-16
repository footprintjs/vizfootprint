// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { WorkspaceStory, pinCitation, type WorkspaceFigure, type WorkspaceSlide } from './index.js';

afterEach(cleanup);
const saved = (id: string) => pinCitation({
  sheetId: id, revision: 'r', sourceVersion: 'd', commitId: 'c', chartId: 'same-chart',
});
function figure(name: string, value: number, signal?: AbortSignal): WorkspaceFigure {
  return {
    citation: saved(name), label: name, phrase: name + ' finding', filters: 'Places', period: 'Q1',
    measure: 'Items', unit: 'boxes', value, signal,
    render: vi.fn(lit => <span data-testid={name}>{lit ? 'on' : 'off'}</span>),
  };
}

const west = figure('west', 6);
const east = figure('east', 10);
const paired: WorkspaceSlide = { id: 'both', text: 'Combined finding.', citations: [west.citation, east.citation] };
const props = {
  slides: [paired, { id: 'one', text: 'One finding.', citations: [west.citation] }],
  onIndexChange: vi.fn(), index: 0,
  resolve: ({ sheetId }: typeof east.citation) => sheetId === 'west' ? west : east,
};
const states = () => ['west', 'east'].map(key => screen.getByTestId(key).textContent);

describe('WorkspaceStory', () => {
  it('loads only the current slide, shares keyboard navigation and keeps temporary emphasis local', async () => {
    const read = vi.fn(props.resolve);
    const view = render(<WorkspaceStory {...props} resolve={read} />);
    await screen.findByText('Slide 1 of 2');
    expect(read).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Combined finding.')).toBeTruthy();
    expect(screen.getByText('Second minus first = 4 boxes')).toBeTruthy();
    expect(screen.getByText('Items · 6 boxes')).toBeTruthy();
    expect(screen.getAllByText('Q1 · Places')).toHaveLength(2);
    expect(states()).toEqual(['off', 'off']);
    const first = screen.getByRole('button', { name: 'west finding' });
    const second = screen.getByRole('button', { name: 'east finding' });
    fireEvent.click(first);
    expect(document.activeElement).toBe(first);
    // The lazy slide can receive focus before React subscribes to the emphasis store.
    // Wait for that first paint without sending a second click.
    await waitFor(() => expect(states()).toEqual(['on', 'off']));
    expect(document.activeElement).toBe(first);
    fireEvent.pointerEnter(second);
    expect(states()).toEqual(['off', 'on']);
    fireEvent.pointerLeave(second);
    expect(states()).toEqual(['on', 'off']);
    fireEvent.keyDown(first, { key: 'End' });
    expect(props.onIndexChange).not.toHaveBeenCalled();
    fireEvent.keyDown(first, { key: 'Escape' });
    expect(states()).toEqual(['off', 'off']);
    fireEvent.pointerEnter(second);
    fireEvent.pointerCancel(second);
    expect(states()).toEqual(['off', 'off']);
    fireEvent.keyDown(screen.getByRole('region', { name: 'Story slide' }), { key: 'ArrowRight' });
    expect(props.onIndexChange).toHaveBeenCalledWith(1);
    expect(screen.getByText('Slide 1 of 2')).toBeTruthy();
    view.rerender(<WorkspaceStory {...props} index={1} resolve={() => ({ ...west, filters: '' })} />);
    expect(screen.getByText('Slide 2 of 2')).toBeTruthy();
    expect(screen.getByText('Q1 · Filters not recorded')).toBeTruthy();
    expect(screen.queryByText(/Second minus/)).toBeNull();
    view.rerender(<WorkspaceStory {...props} slides={[]} />);
    expect(screen.getByText('No saved findings yet.')).toBeTruthy();
  });

  it.each(['filters', 'callback'])('isolates malformed %s on the client and server', async kind => {
    const broken = kind === 'filters'
      ? { ...east, filters: { internal: true } as unknown as string }
      : { ...east, render() { throw Error('private chart detail'); } };
    const slide = <WorkspaceStory {...props} resolve={pin => pin.sheetId === 'east' ? broken : west} />;
    const view = render(slide);
    await screen.findByText('Saved figure 2 is unavailable.');
    const first = screen.getByTestId('west');
    fireEvent.focus(screen.getByText('west finding'));
    expect(screen.getByTestId('west')).toBe(first);
    expect(first.textContent).toBe('on');
    const html = renderToStaticMarkup(slide);
    for (const markup of [view.container.innerHTML, html]) {
      expect(markup).toContain('Saved figure 2 is unavailable.');
      expect(markup).toContain('west finding');
      expect(markup).not.toMatch(/east|Combined finding|Second minus|private chart detail/);
    }
  });

  it('retires a failed child component without remounting the other chart during emphasis', async () => {
    const error = Error('private renderer failure');
    const Broken = (): never => { throw error; };
    const failing = { ...east, render: (lit: boolean) => lit ? <Broken /> : <span>Healthy</span> };
    const view = render(<WorkspaceStory {...props} resolve={pin => pin.sheetId === 'east' ? failing : west} />);
    await screen.findByText('Combined finding.');
    const first = screen.getByTestId('west');
    // React logs caught errors in development. Suppress only the intentional failure.
    const quiet = (event: ErrorEvent) => { if (event.error === error) event.preventDefault(); };
    window.addEventListener('error', quiet);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      fireEvent.focus(screen.getByText('east finding'));
    } finally {
      log.mockRestore();
      window.removeEventListener('error', quiet);
    }
    expect(screen.getByText('Saved figure 2 is unavailable.')).toBeTruthy();
    expect(view.container.innerHTML).not.toMatch(/east|Combined finding|Second minus|private renderer failure/);
    fireEvent.focus(screen.getByText('west finding'));
    expect(screen.getByTestId('west')).toBe(first);
    expect(first.textContent).toBe('on');
    expect(screen.getByText('Saved figure 2 is unavailable.')).toBeTruthy();
    view.rerender(<WorkspaceStory {...props} index={1} />);
    view.rerender(<WorkspaceStory {...props} />);
    expect(screen.getByText('Combined finding.')).toBeTruthy();
  });

  it('retires a single figure, its words and the aggregate immediately on abort', async () => {
    const grant = new AbortController();
    const privateFigure = figure('east', 10, grant.signal);
    const view = render(<WorkspaceStory {...props} resolve={pin => pin.sheetId === 'east' ? privateFigure : west} />);
    fireEvent.focus(await screen.findByText('east finding'));
    expect(states()).toEqual(['off', 'on']);
    act(() => grant.abort());
    expect(screen.getByText('Saved figure 2 is unavailable.')).toBeTruthy();
    expect(screen.getByTestId('west').textContent).toBe('off');
    expect(view.container.innerHTML).not.toMatch(/east|Combined finding|Second minus|10 boxes|same-chart/);
    view.rerender(<WorkspaceStory {...props} />);
    expect(states()).toEqual(['off', 'off']);
    view.rerender(<WorkspaceStory {...props} resolve={pin => pin.sheetId === 'east' ? east : undefined} />);
    expect(screen.queryByText('west finding')).toBeNull();
    expect(screen.getByText('east finding')).toBeTruthy();
  });

  it('checks the current grant on interaction and never lights another figure after a reorder', async () => {
    let allowed = true;
    const view = render(<WorkspaceStory {...props} resolve={pin =>
      pin.sheetId === 'east' ? (allowed ? east : undefined) : west} />);
    const eastButton = await screen.findByText('east finding');
    allowed = false;
    fireEvent.pointerEnter(eastButton);
    expect(screen.getByText('Saved figure 2 is unavailable.')).toBeTruthy();
    expect(screen.queryByText('Combined finding.')).toBeNull();
    view.rerender(<WorkspaceStory {...props} />);
    fireEvent.focus(screen.getByText('west finding'));
    expect(states()).toEqual(['on', 'off']);
    const reversed = { ...paired, citations: [...paired.citations].reverse() };
    view.rerender(<WorkspaceStory {...props} slides={[reversed]} />);
    expect(states()).toEqual(['off', 'off']);
    expect(screen.getByText('Second minus first = -4 boxes')).toBeTruthy();
  });

  it('checks retirement during a later lookup and shows no narrative for empty evidence', async () => {
    const grant = new AbortController();
    const hidden = figure('west', 6, grant.signal);
    const view = render(<WorkspaceStory {...props} resolve={pin => {
      if (pin.sheetId === 'west') return hidden;
      grant.abort();
      return east;
    }} />);
    expect(await screen.findByText('Saved figure 1 is unavailable.')).toBeTruthy();
    expect(hidden.render).not.toHaveBeenCalled();
    view.rerender(<WorkspaceStory {...props} slides={[{ ...paired, citations: [] }]} />);
    expect(screen.getByText('The complete finding is unavailable.')).toBeTruthy();
    expect(screen.queryByText('Combined finding.')).toBeNull();
  });

  it('replays saved commits from two sessions without moving either live cursor', async () => {
    async function open(name: string, count: number) {
      const dashboard = buildDashboard({
        meta: { title: 'Inventory' }, actors: { same: { actor: 'user' } },
        data: { items: { key: 'id', rows: [{ id: 'k1', place: name, count }] } }, defaultTable: 'items',
      });
      const session = dashboard.createSession();
      const result = await session.dispatch({ verb: 'select', viewId: 'same', field: 'place', value: name,
        cause: { requestedBy: 'user', computedBy: 'user' } });
      if (!result.ok || !result.commit) throw Error(JSON.stringify(result));
      const citation = pinCitation({ ...saved(name), commitId: result.commit.id, chartId: 'same' });
      await session.dispatch({ verb: 'select', viewId: 'same', field: 'place', value: null,
        cause: { requestedBy: 'user', computedBy: 'user' } });
      return { session, frame: { ...figure(name, count), citation } };
    }
    const pairs = await Promise.all([open('west', 6), open('east', 10)]);
    const before = () => pairs.map(({ session }) => [session.cursor(), session.commits('anywhere').map(c => c.id)]);
    const live = before();
    const serialized = JSON.stringify([{ ...paired, citations: pairs.map(pair => pair.frame.citation) }]);
    render(<WorkspaceStory {...props} slides={JSON.parse(serialized)}
      resolve={pin => pairs.find(pair => pair.frame.citation.sheetId === pin.sheetId)?.frame} />);
    fireEvent.focus(await screen.findByText('east finding'));
    expect(states()).toEqual(['off', 'on']);
    expect(before()).toEqual(live);
  });
});
