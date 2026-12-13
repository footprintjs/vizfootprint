// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { vizAsTools } from 'vizfootprint/agent';
import { buildDashboard } from 'vizfootprint/def';
import { createDashboardHover } from 'vizfootprint-ui';
import { DeskFigure } from '../desk/figure.js';
import { openLibrary } from '../desk/desk.fixture.js';
import { renderStaticReport, reportFromNotes, ReportReader, type InlineChart } from './index.js';

const cause = { requestedBy: 'user', computedBy: 'user' } as const;
async function published() {
  const dashboard = buildDashboard({
    meta: { title: 'Inventory' }, actors: { groups: { actor: 'user' } },
    data: { items: { key: 'id', rows: [{ id: 'a', group: 'S' }, { id: 'b', group: 'S' }, { id: 'c', group: 'L' }] } },
    defaultTable: 'items',
  });
  const session = dashboard.createSession({ recordNoteGroups: true });
  const other = dashboard.createSession();
  await session.dispatch({ verb: 'select', viewId: 'groups', field: 'group', value: 'S', cause });
  session.saveSelection('Small', { live: 'all' });
  const tools = vizAsTools(session, { notes: true });
  const call = await tools.call('viz.note', { text: 'Two small items <blue>', refs: [{ saved: 'p1', span: [4, 9] }] });
  if (!call.ok) throw Error(JSON.stringify(call));
  const grant = { session, reader: 'user' as const, revision: 'r1', allowGroups: true, allows: () => true, allowsRows: () => true };
  const access = { as: 'user' as const, currentGrant: () => grant };
  const chart: InlineChart = {
    table: 'items', rowIds: ['a', 'b', 'c'], label: 'Sizes',
    render: ({ highlighted }) => <span data-testid="keys">{highlighted.join(',')}</span>,
  };
  const charts = new Map([['groups', chart]]);
  const paragraphs = reportFromNotes(session, access);
  return { props: { session, access, charts, paragraphs, agentName: 'Guide' }, other, grant, chart };
}
afterEach(cleanup);

describe('using saved groups in a report', () => {
  it('reads the named agent and slide label, lights both marks, then retires both when another session forgets', async () => {
    const { props, other } = await published();
    const before = props.session.cursor();
    render(<ReportReader {...props} mode="slides" index={0} onIndexChange={() => {}} stepLabel="Finding" />);
    expect(await screen.findByText('Finding 1 of 1')).toBeTruthy();
    expect(await screen.findByText('— by Guide')).toBeTruthy();
    const button = await screen.findByRole('button', { name: 'small' });
    fireEvent.focus(button);
    expect(screen.getByTestId('keys').textContent).toBe('a,b');
    act(() => { other.forgetSaved('Small'); });
    expect(await screen.findByText(/original chart source/i)).toBeTruthy();
    expect(screen.queryByTestId('keys')).toBeNull();
    expect(props.session.cursor()).toBe(before);
  });

  it.each(['deny', 'abort'])('retiring a report cannot be undone by stale paragraph options (%s)', async policy => {
    const { props } = await published();
    const stale = { ...props.paragraphs[0]!, access: props.access, signal: new AbortController().signal };
    const current = { ...props, paragraphs: [stale] };
    const reader = render(<ReportReader {...current} mode="read" />);
    const button = await screen.findByRole('button', { name: 'small' });
    fireEvent.focus(button);
    expect(screen.getByTestId('keys').textContent).toBe('a,b');
    const change = policy === 'deny' ? { access: { as: 'user' as const, currentGrant: () => undefined } }
      : { signal: AbortSignal.abort() };
    reader.rerender(<ReportReader {...current} {...change} mode="read" />);
    expect(screen.queryByTestId('keys')).toBeNull();
    expect(screen.queryByRole('button', { name: 'small' })).toBeNull();
    expect(screen.getByRole('status').textContent).toMatch(/unavailable/);
    reader.rerender(<ReportReader {...current} mode="read" />);
    await screen.findByRole('button', { name: 'small' });
    expect(screen.getByTestId('keys').textContent).toBe('');
  });

  it('publishes a printable, inert figure for each verified phrase and leaves unavailable evidence unlit', async () => {
    const { props, chart } = await published();
    const before = props.session.log.records.length;
    props.session.saveSelection('Unrelated', { live: 'all' });
    const html = await renderStaticReport(props, node => {
      props.session.forgetSaved('Unrelated');
      return renderToStaticMarkup(node);
    });
    expect(html).toContain('a,b');
    expect(html).toContain('&lt;blue&gt;');
    expect(html).toContain('— by Guide');
    expect(html).toContain('[1] Sizes');
    expect(html).not.toContain('<button');
    expect(props.session.log.records).toHaveLength(before);
    const charts = new Map([['groups', { ...chart, rowIds: ['a'] }]]);
    const missing = await renderStaticReport({ ...props, charts }, renderToStaticMarkup);
    expect(missing).toContain('no matching individual marks');
    expect(missing).not.toContain('<figure');
    const gone = await renderStaticReport({ ...props, paragraphs: [{ noteCommitId: 'not-held' }] }, renderToStaticMarkup);
    expect(gone).toContain('unavailable');
  });

  it('never invokes a chart from an expired or retained static render, even with the same grant', async () => {
    const { props, chart, grant } = await published();
    const calls: string[] = [];
    const charts = new Map([['groups', { ...chart, render: frame => calls.push(frame.highlighted.join(',')) } as InlineChart]]);
    const config = { ...props, charts };
    await expect(renderStaticReport(config, node => {
      grant.revision = 'r2';
      return renderToStaticMarkup(node);
    })).rejects.toThrow(/changed/);
    expect(calls).toEqual([]);
    let retained: Parameters<typeof renderToStaticMarkup>[0];
    await renderStaticReport(config, node => {
      retained = node;
      return renderToStaticMarkup(node);
    });
    expect(calls).toEqual(['a,b']);
    expect(() => renderToStaticMarkup(retained)).toThrow(/changed/);
    expect(calls).toEqual(['a,b']);
  });

  it('checks each disclosure independently if the first chart changes the grant', async () => {
    const { props, chart, grant } = await published();
    let calls = 0;
    const charts = new Map([['groups', { ...chart, render: () => {
      calls++;
      grant.revision = 'updated';
      return null;
    } }]]);
    const note = await vizAsTools(props.session, { notes: true }).call('viz.note', {
      text: 'First then second', refs: [{ saved: 'p1', span: [0, 5] }, { saved: 'p1', span: [11, 17] }],
    });
    expect(note.ok).toBe(true);
    const config = { ...props, charts, paragraphs: [{ noteCommitId: props.session.head! }] };
    await expect(renderStaticReport(config, renderToStaticMarkup)).rejects.toThrow(/changed/);
    expect(calls).toBe(1);
  });

  it('does not rediscover deleted notes or a deleted slot when another slot survives', async () => {
    const { props } = await published();
    const session = props.session;
    const change = async (slot: 'title' | 'caption', text?: string) => {
      const result = await session.dispatch({ verb: 'describe', viewId: 'note:human', slot, cause,
        record: text ? { text, author: { kind: 'human' } } : null });
      if (!result.ok || !result.commit) throw Error(JSON.stringify(result));
      return result.commit.id;
    };
    await change('title', 'Heading');
    await change('caption', 'Removed');
    const latest = await change('caption');
    const paragraphs = reportFromNotes(session, props.access);
    expect(paragraphs).toEqual([...props.paragraphs, { noteCommitId: latest }]);
    const html = await renderStaticReport({ ...props, paragraphs }, renderToStaticMarkup);
    expect(html).toContain('Heading');
    expect(html).not.toContain('Removed');
    await change('title');
    expect(reportFromNotes(session, props.access)).toEqual(props.paragraphs);
  });

  it('discards exports when the grant, cursor, signal or cited source changes', async () => {
    const { props, grant, other } = await published();
    const denied = { ...props.access, currentGrant: () => undefined };
    expect(() => reportFromNotes(props.session, denied)).toThrow(/unavailable/);
    await expect(renderStaticReport({ ...props, access: denied }, renderToStaticMarkup)).rejects.toThrow(/unavailable/);
    await expect(renderStaticReport({ ...props, signal: AbortSignal.abort() }, renderToStaticMarkup)).rejects.toThrow(/changed/);
    const pending = renderStaticReport(props, renderToStaticMarkup);
    grant.revision = 'r2';
    await expect(pending).rejects.toThrow(/changed/);
    const changed = renderStaticReport(props, renderToStaticMarkup);
    props.session.seek('s1');
    await expect(changed).rejects.toThrow(/changed/);
    const removed = renderStaticReport(props, renderToStaticMarkup);
    other.forgetSaved('Small');
    await expect(removed).rejects.toThrow(/changed/);
    await expect(renderStaticReport(props, node => { grant.revision = 'r3'; return renderToStaticMarkup(node); })).rejects.toThrow(/changed/);
  });

  it('a controlled DeskFigure keeps the report light at the exact address and leaves host hover alone', async () => {
    const { view } = openLibrary();
    await view.refresh();
    const hover = createDashboardHover();
    hover.set({ table: 'books', ids: ['b3'] });
    const draw = (viewId: string) => <DeskFigure view={view} hover={hover} columns={1} cellHeight={165}
      highlighted={{ viewId, ids: ['b1', 'b2'] }}
      charts={desk => {
        desk.setHover(null);
        expect(desk.hoverPortOf('shelves').hovered).toEqual(viewId === 'shelves' ? new Set(['b1', 'b2']) : null);
        expect(desk.hoverPortOf('years').hovered).toBeNull();
        expect(desk.hoverPortOf('missing').hovered).toBeNull();
        return [];
      }} />;
    const { rerender } = render(draw('shelves'));
    rerender(draw('missing'));
    expect(hover.get()).toEqual({ table: 'books', ids: ['b3'] });
  });
});
