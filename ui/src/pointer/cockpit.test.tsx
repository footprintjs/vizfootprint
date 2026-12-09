// @vitest-environment jsdom
/**
 * `viz.open` ON THE REAL COCKPIT. The tool's layout notes are placed by
 * `placementOf` on the cockpit's own controls, and pressing them there makes
 * the same change the notes record. This holds only while each cockpit cell's
 * `CockpitChart.id` is the view id the session knows; a cell named otherwise
 * has no thumbnail the focus note can find.
 *
 * | note                | placed on                                        | pressed, the cockpit asks for |
 * |---------------------|--------------------------------------------------|-------------------------------|
 * | `preset = focus`    | the arrangement switch's Focus option            | `{ preset: 'focus' }`         |
 * | `focus = <viewId>`  | that view's thumbnail, once the preset is focus  | `{ focusId: <viewId> }`       |
 * | `focus = <viewId>`, cells named otherwise | nothing on the page        | —                             |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { buildDashboard, vizAsTools, type DashboardDef, type VizShowing } from 'vizfootprint/agent';
import { VizCockpit, type CockpitChart } from '../layout/VizCockpit.js';
import type { LayoutView } from '../adapter/types.js';
import { placementOf } from './index.js';

afterEach(cleanup);

const ROWS = Array.from({ length: 6 }, (_, i) => ({ id: `d${i}`, category: ['A', 'B'][i % 2]!, price: 10 + i, rating: i }));
const DEF: DashboardDef = {
  meta: { title: 'shop' },
  data: { data: { rows: ROWS } },
  actors: { scatter: { actor: 'user', label: 'Price × rating' }, bar: { actor: 'user', label: 'Category' } },
  encodings: [
    { viewId: 'scatter', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'price', y: 'rating' } },
    { viewId: 'bar', chartKind: 'bar', channels: ['x'], initial: { x: 'category' } },
  ],
};

const cell = (id: string): CockpitChart => ({ id, render: () => <svg className="vzf-chart" /> });
const layout = (over: Partial<LayoutView>): LayoutView => ({ preset: 'flow', order: [], focusId: null, ...over });

/** The notes `viz.open` shows for a view, read from a real port. */
async function notesFor(viewId: string): Promise<readonly VizShowing[]> {
  const prepared = await vizAsTools(buildDashboard(DEF).createSession(), { gestures: ['open'] }).prepare('viz.open', { viewId });
  if (prepared.status !== 'ready' || prepared.shows === undefined) throw new Error('expected notes to show');
  return prepared.shows;
}

/** The element a shown note is placed on, in the page. */
function placedOn(container: HTMLElement, item: VizShowing): Element | null {
  if (item.kind !== 'act') throw new Error('expected an act');
  const answer = placementOf(item.act, () => undefined);
  if (!answer.placed || answer.placement.target.on !== 'element') throw new Error('expected a control');
  return container.querySelector(answer.placement.target.selector);
}

describe('viz.open on the cockpit', () => {
  it('each note is placed on the control that makes it, and pressing it asks for the change the note records', async () => {
    const [preset, focus] = await notesFor('bar');
    const note = (item: VizShowing | undefined): unknown => (item?.kind === 'act' ? (({ verb, viewId, field, value }) => [verb, viewId, field, value])(item.act as unknown as Record<string, unknown>) : null);
    expect([preset, focus].map(note)).toEqual([
      ['navigate', 'layout:dashboard', 'preset', 'focus'],
      ['navigate', 'layout:dashboard', 'focus', 'bar'],
    ]);
    const onChange = vi.fn();
    const charts = [cell('scatter'), cell('bar')];
    const before = render(<VizCockpit charts={charts} layout={layout({})} onLayoutChange={onChange} />);
    fireEvent.click(placedOn(before.container, preset!)!);
    expect(onChange).toHaveBeenLastCalledWith({ preset: 'focus' });
    // before the preset lands there is no thumbnail to press
    expect(placedOn(before.container, focus!)).toBeNull();
    cleanup();

    const after = render(<VizCockpit charts={charts} layout={layout({ preset: 'focus' })} onLayoutChange={onChange} />);
    fireEvent.click(placedOn(after.container, focus!)!);
    expect(onChange).toHaveBeenLastCalledWith({ focusId: 'bar' });
  });

  it('a cockpit whose cells are not named by their view ids has no place for the focus note', async () => {
    const [, focus] = await notesFor('bar');
    const { container } = render(<VizCockpit charts={[cell('one'), cell('two')]} layout={layout({ preset: 'focus' })} onLayoutChange={vi.fn()} />);
    expect(container.querySelectorAll('[data-vzf="focus-thumb"]')).toHaveLength(1);
    expect(placedOn(container, focus!)).toBeNull();
  });
});
