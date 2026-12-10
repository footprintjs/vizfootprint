// @vitest-environment jsdom
/**
 * THE STORY STRIP'S CITATIONS OF SAVED SELECTIONS, LINKED TO THE STAGE'S CHARTS.
 *
 * A real dashboard (r1–r6; region East = r1 r2 r3), a saved selection `east`,
 * the dashboard's caption citing it, a bookmark at a beat whose live selection
 * is `bars = North`, `toStory` → the stage, and on it a real `VizBar` and a
 * real `VizScatter`, EACH DRAWING ITS OWN VIEW'S WINDOW at that beat (`bars`:
 * every region, its own clause left off; `scatter`: North only), both under the
 * same dashboard hover the strip links through (`usePhraseLinking`, read from
 * the session) on table `d`.
 *
 * | case | before | after |
 * |---|---|---|
 * | the `east` citation, linked | a name only, unfocusable | a TOGGLE BUTTON (`type="button"`, `aria-pressed`), named by its visible number and name, described by its visible tooltip's words then the views' (`aria-description`); pointing lights the East bar; the scatter draws no East row, so none of its dots lights; leaving clears it |
 * | a press (click, Enter / Space, a touch tap) | "1 east, button": pressing did nothing | PINS the lighting: `aria-pressed` true, East stays lit after the pointer leaves; pressing again or Escape lets go |
 * | its words | "3 of 3 rows are filtered out here" while the bars chart drew all three | "lit on 1 of 2 views; on "scatter" all 3 rows are filtered out" — per view, from each view's own window |
 * | keyboard focus, then blur | — | hovers like a pointer; blur clears |
 * | a touch tap | — | never hovers |
 * | the bars chart pointed at East | the scatter (static points) pointed at r1, a row its window does not draw | the citation `all`, "…; all 3 rows of this phrase are pointed at" |
 * | the scatter pointed at its one dot (North) | — | the citation unmarked |
 * | no `linking` | — | the citation is the name it was, to the byte |
 * | a chart mark entered and left while the citation is pinned | the hover went to `null`, `aria-pressed` stayed true with nothing lit | the mark's rows show while it lasts, then East returns; still pressed |
 * | a citation whose rows the session refused | a button that did nothing | the name, no button; its tooltip adds the session's sentence |
 * | hover, or a pin, on the stage | — | no commit (the read-only stage records nothing) |
 */
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import type { JSX } from 'react';
import { buildDashboard } from 'vizfootprint/def';
import { VizBar, VizScatter, createDashboardHover, hoverPortOn, savedRowsWhen, useDashboardHover, usePhraseLinking, useSessionView, createSessionView, sessionSource, type DashboardHover, type SavedRowsSource } from 'vizfootprint-ui';
import { toStory } from 'vizfootprint-ui/story';
import { polyfillPointerEvent } from '../../../ui/src/contract/pointerEvent.coverage.helpers.js';
import { StoryStage } from './StoryStage.js';

polyfillPointerEvent();

(globalThis as Record<string, unknown>)['IntersectionObserver'] = class {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
};
(globalThis as Record<string, unknown>)['ResizeObserver'] = (globalThis as Record<string, unknown>)['IntersectionObserver'];
afterEach(cleanup);

const ROWS = [
  { id: 'r1', region: 'East', t: 0, v: 1 },
  { id: 'r2', region: 'East', t: 1, v: 3 },
  { id: 'r3', region: 'East', t: 2, v: 2 },
  { id: 'r4', region: 'West', t: 3, v: 5 },
  { id: 'r5', region: 'West', t: 6, v: 4 },
  { id: 'r6', region: 'North', t: 4, v: 6 },
];
const cause = { requestedBy: 'user', computedBy: 'user' } as const;

async function story() {
  const session = buildDashboard({
    meta: { title: 'regions' },
    data: { d: { rows: ROWS, key: 'id' } },
    defaultTable: 'd',
    actors: { bars: { actor: 'user' }, scatter: { actor: 'user' } },
  }).createSession();
  const view = createSessionView(sessionSource(session), { as: 'user' });
  const east = session.saveSelection('east', { conditions: [{ viewId: 'bars', kind: 'point', field: 'region', value: 'East' }] });
  if (!east.ok) throw new Error(east.rejected);
  await session.dispatch({ verb: 'select', viewId: 'bars', field: 'region', value: 'North', cause });
  const said = await view.describe('dashboard', 'caption', { text: 'the east leads', author: { kind: 'human' }, refs: [{ span: [4, 8], saved: east.saved.id, label: 'east' }] });
  if (!said.ok) throw new Error(said.sentence);
  session.bookmark('Start');
  await view.refresh();
  // what each view draws at this beat — its own window, the way a host binds its charts
  const bars = await session.viewQuery({ viewId: 'bars', columns: ['region'] });
  const scatter = await session.viewQuery({ viewId: 'scatter', columns: ['t', 'v'] });
  if (!bars.ok || !scatter.ok) throw new Error('no window');
  const regions = ['East', 'West', 'North'].map((region) => {
    const rowIds = bars.rowIds.filter((_, i) => bars.rows[i]!['region'] === region);
    return { category: region, count: rowIds.length, rowIds };
  });
  const points = scatter.rows.map((r, i) => ({ id: scatter.rowIds[i]!, x: r['t'] as number, y: r['v'] as number, rowIds: [scatter.rowIds[i]!] }));
  return { session, view, post: toStory(view.getState()), id: east.saved.id, regions, points };
}

function Stage({ s, hover, linked, source }: { readonly s: Awaited<ReturnType<typeof story>>; readonly hover: DashboardHover; readonly linked: boolean; readonly source?: SavedRowsSource }): JSX.Element {
  const state = useSessionView(s.view);
  const linking = usePhraseLinking(hover, source ?? (s.session as SavedRowsSource), [s.id], savedRowsWhen(state));
  const keys = useDashboardHover(hover);
  return (
    <StoryStage post={s.post} session={s.view} dwellMs={0} {...(linked ? { linking } : {})}>
      <VizBar field="region" data={s.regions} hover={hoverPortOn(keys, 'd', hover.set)} />
      <VizScatter data={s.points} xField="t" yField="v" hover={hoverPortOn(keys, 'd', hover.set)} />
    </StoryStage>
  );
}

const settle = () => act(async () => new Promise((r) => setTimeout(r, 0)));
const cite = (): HTMLElement => document.querySelector<HTMLElement>('.vzf-story-cite-nowhere')!;
const dots = (): string[] => [...document.querySelectorAll('circle.vzf-dot')].map((c) => c.getAttribute('data-hovered') ?? '-');
const barLooks = (): string[] => [...document.querySelectorAll('.vzf-barrect')].map((b) => b.getAttribute('data-hovered') ?? '-');
const EAST = { table: 'd', ids: ['r1', 'r2', 'r3'] };
const WORDS = 'lit on 1 of 2 views; on "scatter" all 3 rows are filtered out';
const TITLE = 'cited, and it stands at no moment on this spine — a saved picture is logic, not a step; press to keep its rows lit, press again or Escape to let go';
const SAID = `${TITLE}; ${WORDS}`;

async function staged(linked = true, source?: SavedRowsSource) {
  const s = await story();
  const hover = createDashboardHover();
  render(<Stage s={s} hover={hover} linked={linked} {...(source === undefined ? {} : { source })} />);
  await settle();
  await settle();
  return { s, hover };
}

describe('the story strip links a saved selection\'s citation to the stage\'s charts', () => {
  it('the citation is a button with its words; pointing lights the East bar — and no scatter dot, since the scatter draws no East row; leaving clears it', async () => {
    const { hover } = await staged();
    expect([cite().tagName, cite().getAttribute('type'), cite().getAttribute('aria-pressed'), cite().textContent, cite().getAttribute('title'), cite().getAttribute('aria-description')]).toEqual(['BUTTON', 'button', 'false', '1east', TITLE, SAID]);
    expect(dots()).toEqual(['-']);
    fireEvent.pointerEnter(cite());
    expect(hover.get()).toEqual(EAST);
    expect({ bars: barLooks(), dots: dots() }).toEqual({ bars: ['all', '-', '-'], dots: ['-'] });
    fireEvent.pointerLeave(cite());
    expect(barLooks()).toEqual(['-', '-', '-']);
  });

  it('keyboard focus hovers like a pointer, blur clears; a touch tap never hovers', async () => {
    const { hover } = await staged();
    fireEvent.focus(cite());
    expect(hover.get()).toEqual(EAST);
    fireEvent.blur(cite());
    expect(hover.get()).toBeNull();
    fireEvent.pointerEnter(cite(), { pointerType: 'touch' });
    fireEvent.pointerDown(cite(), { pointerType: 'touch' });
    fireEvent.focus(cite());
    expect(hover.get()).toBeNull();
  });

  it('the bars chart pointed at East marks the citation, in the look and in words; the scatter’s one dot (North) marks nothing', async () => {
    await staged();
    fireEvent.pointerEnter(document.querySelector('.vzf-barrect')!);
    expect([cite().getAttribute('data-hovered'), cite().getAttribute('aria-description')]).toEqual(['all', `${SAID}; all 3 rows of this phrase are pointed at`]);
    fireEvent.pointerLeave(document.querySelector('.vzf-barrect')!);
    fireEvent.pointerEnter(document.querySelector('circle.vzf-dot')!);
    expect([cite().getAttribute('data-hovered'), cite().getAttribute('aria-description')]).toEqual([null, SAID]);
  });

  it('a press pins the lighting past the pointer leaving; pressing again lets go; a touch tap pins; Escape lets go', async () => {
    const { hover } = await staged();
    fireEvent.pointerEnter(cite());
    fireEvent.click(cite());
    fireEvent.pointerLeave(cite());
    expect([hover.get(), barLooks(), cite().getAttribute('aria-pressed')]).toEqual([EAST, ['all', '-', '-'], 'true']);
    fireEvent.click(cite());
    expect([hover.get(), barLooks(), cite().getAttribute('aria-pressed')]).toEqual([null, ['-', '-', '-'], 'false']);
    fireEvent.pointerDown(cite(), { pointerType: 'touch' });
    fireEvent.focus(cite());
    fireEvent.click(cite());
    expect([hover.get(), cite().getAttribute('aria-pressed')]).toEqual([EAST, 'true']);
    fireEvent.keyDown(cite(), { key: 'Escape' });
    expect([hover.get(), cite().getAttribute('aria-pressed')]).toEqual([null, 'false']);
  });

  it('no linking: the citation is the name it was, unfocusable', async () => {
    await staged(false);
    expect(cite().outerHTML).toBe('<span class="vzf-story-cite vzf-story-cite-nowhere" data-vzf-link="words" data-ref-saved="p1" title="cited, and it stands at no moment on this spine — a saved picture is logic, not a step"><span class="vzf-story-cite-n">1</span>east</span>');
  });

  it('a chart mark entered and left over the pin shows its own rows, then East returns, still pressed', async () => {
    const { hover } = await staged();
    fireEvent.click(cite());
    const west = document.querySelectorAll('.vzf-barrect')[1]!;
    fireEvent.pointerEnter(west);
    expect([hover.get(), barLooks()]).toEqual([{ table: 'd', ids: ['r4', 'r5'] }, ['-', 'all', '-']]);
    fireEvent.pointerLeave(west);
    expect([hover.get(), barLooks(), cite().getAttribute('aria-pressed')]).toEqual([EAST, ['all', '-', '-'], 'true']);
  });

  it('a citation whose rows the session refused is no button: the name, its tooltip adding why', async () => {
    const refusing: SavedRowsSource = { savedRows: async (savedId) => ({ ok: false, savedId, reason: 'not-held', rejected: 'no saved selection "east" is held' }) };
    await staged(true, refusing);
    expect(cite().outerHTML).toBe('<span class="vzf-story-cite vzf-story-cite-nowhere" data-vzf-link="words" data-ref-saved="p1" title="cited, and it stands at no moment on this spine — a saved picture is logic, not a step; pointing lights nothing: no saved selection &quot;east&quot; is held"><span class="vzf-story-cite-n">1</span>east</span>');
  });

  it('hovering, or pinning, on the stage lands no commit', async () => {
    const { s } = await staged();
    const before = s.session.commits('anywhere').length;
    fireEvent.pointerEnter(cite());
    fireEvent.pointerLeave(cite());
    fireEvent.click(cite());
    fireEvent.click(cite());
    await settle();
    expect(s.session.commits('anywhere').length).toBe(before);
  });
});
