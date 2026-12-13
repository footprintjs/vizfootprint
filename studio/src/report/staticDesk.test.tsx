// @vitest-environment node
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { vizAsTools } from 'vizfootprint/agent';
import { DeskFigure, type DeskCharts } from '../desk/index.js';
import { openDesk } from '../make/open.js';
import { renderStaticReport, reportFromNotes, type InlineChart } from './index.js';

const rows = [{ id: 'a', group: 'S' }, { id: 'b', group: 'S' }, { id: 'c', group: 'L' }];
const cause = { requestedBy: 'user', computedBy: 'user' } as const;

async function inventory() {
  const result = openDesk({
    meta: { title: 'Inventory' }, actors: { groups: { actor: 'user' } },
    data: { items: { key: 'id', rows } }, defaultTable: 'items',
  }, { session: { recordNoteGroups: true } });
  if (!result.ok) throw Error(result.refusals.join(' '));
  const { session, view } = result.desk;
  await session.dispatch({ verb: 'select', viewId: 'groups', field: 'group', value: 'S', cause });
  session.saveSelection('Small', { live: 'all' });
  const note = await vizAsTools(session, { notes: true }).call('viz.note', {
    text: 'Two small items', refs: [{ saved: 'p1', span: [4, 9] }],
  });
  if (!note.ok) throw Error(JSON.stringify(note));
  const finding = session.head;
  for (const slot of ['title', 'caption'] as const) {
    await session.dispatch({ verb: 'describe', viewId: 'note:internal', slot, cause,
      record: { text: 'Private metadata', author: { kind: 'human' } } });
  }
  await view.refresh();
  const grant = { session, reader: 'user' as const, revision: 'r1', allowGroups: true, allows: () => true, allowsRows: () => true };
  const access = { as: 'user' as const, currentGrant: () => grant };
  return { session, view, access, grant, finding, id: note.note };
}

const cells: DeskCharts = desk => [{
  id: 'groups',
  render: ({ width, height }) => (
    <svg width={width} height={height}>
      {rows.map(({ id }, i) => <circle key={id} cx={10 * i + 5} cy={20} r={4}
        fill={desk.hoverPortOf('groups').hovered?.has(id) ? 'orange' : 'grey'} />)}
    </svg>
  ),
}];

describe('server-side desk figures', () => {
  it('exports one kept note with its saved group lit in a fixed-size SVG', async () => {
    const { session, view, access, id, finding } = await inventory();
    const before = session.cursor();
    const seen: string[] = [];
    const paragraphs = reportFromNotes(session, access, { include(noteId) {
      seen.push(noteId);
      return noteId !== 'internal';
    } });
    expect(seen).toEqual([id, 'internal']);
    expect(paragraphs).toEqual([{ noteCommitId: finding }]);
    expect(reportFromNotes(session, access)).toEqual([...paragraphs, { noteCommitId: session.head }]);
    const chart: InlineChart = {
      table: 'items', rowIds: rows.map(row => row.id), label: 'Groups',
      render: ({ citation, highlighted }) => (
        <DeskFigure view={view} charts={cells} cellWidth={360} cellHeight={160} columns={1}
          highlighted={{ viewId: citation.viewId, ids: highlighted }} />
      ),
    };
    const html = await renderStaticReport({ session, access, paragraphs, charts: new Map([['groups', chart]]) }, renderToStaticMarkup);
    expect(html).toContain('<svg width="360" height="160">');
    expect(html.match(/fill="orange"/g)).toHaveLength(2);
    expect(html.match(/fill="grey"/g)).toHaveLength(1);
    expect(html).not.toContain('Private metadata');
    expect(session.cursor()).toBe(before);
    view.dispose();
  });

  it('keeps responsive layout on omission and refuses bad fixed sizes', async () => {
    const { view } = await inventory();
    const draw = (size: { cellWidth?: number; cellHeight?: number }) =>
      renderToStaticMarkup(<DeskFigure view={view} charts={cells} {...size} />);
    expect(draw({})).not.toContain('<svg');
    expect(draw({ cellWidth: 400 })).toContain('<svg width="400" height="190">');
    for (const value of [0, -1, NaN, Infinity]) {
      expect(() => draw({ cellWidth: value })).toThrow(/positive/);
      expect(() => draw({ cellWidth: 100, cellHeight: value })).toThrow(/positive/);
    }
    view.dispose();
  });

  it.each(['grant', 'reader', 'revision', 'head'])('stops a filter after a change in %s', async mode => {
    const { session, view, access, grant } = await inventory();
    let calls = 0;
    expect(() => reportFromNotes(session, access, { include() {
      calls++;
      if (mode === 'grant') access.currentGrant = () => ({ ...grant });
      if (mode === 'reader') {
        Object.assign(grant, { reader: 'agent' });
        Object.assign(access, { as: 'agent' });
      }
      if (mode === 'revision') grant.revision = 'r2';
      if (mode === 'head') session.seek('s1');
      return true;
    } })).toThrow(/changed/);
    expect(calls).toBe(1);
    view.dispose();
  });
});
