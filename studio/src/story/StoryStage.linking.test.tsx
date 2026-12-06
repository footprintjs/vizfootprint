// @vitest-environment jsdom
/**
 * THE STORY STRIP'S CITATIONS OF SAVED SELECTIONS, LINKED TO THE STAGE'S CHARTS.
 *
 * A real dashboard (r1–r6; region East = r1 r2 r3), a saved selection `east`,
 * the dashboard's caption citing it, a bookmark, `toStory` → the stage, and a
 * real `VizScatter` on the stage drawn under the same dashboard hover the strip
 * links through (`usePhraseLinking`, read from the session).
 *
 * | case | before | after |
 * |---|---|---|
 * | the `east` citation, linked | a name only, unfocusable | focusable; pointing lights r1 r2 r3 on the scatter; leaving clears it |
 * | keyboard focus, then blur | — | hovers like a pointer; blur clears |
 * | a touch tap | — | never hovers |
 * | the scatter pointed at r1, at a beat whose live selection (North) removes East | the citation unmarked | `some`, "3 of 3 rows are filtered out here; 1 of 3 rows of this phrase are pointed at" |
 * | no `linking` | — | the citation is the name it was, to the byte |
 * | hover on the stage | — | no commit (the read-only stage records nothing) |
 */
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import type { JSX } from 'react';
import { buildDashboard } from 'vizfootprint/def';
import { VizScatter, createDashboardHover, hoverPort, savedRowsWhen, useDashboardHover, usePhraseLinking, useSessionView, createSessionView, sessionSource, type DashboardHover, type SavedRowsSource } from 'vizfootprint-ui';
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
const POINTS = ROWS.map((r) => ({ id: r.id, x: r.t, y: r.v, rowIds: [r.id] }));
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
  return { session, view, post: toStory(view.getState()), id: east.saved.id };
}

function Stage({ s, hover, linked }: { readonly s: Awaited<ReturnType<typeof story>>; readonly hover: DashboardHover; readonly linked: boolean }): JSX.Element {
  const state = useSessionView(s.view);
  const linking = usePhraseLinking(hover, s.session as SavedRowsSource, [s.id], savedRowsWhen(state));
  const keys = useDashboardHover(hover);
  return (
    <StoryStage post={s.post} session={s.view} dwellMs={0} {...(linked ? { linking } : {})}>
      <VizScatter data={POINTS} xField="t" yField="v" hover={hoverPort(keys, hover.set)} />
    </StoryStage>
  );
}

const settle = () => act(async () => new Promise((r) => setTimeout(r, 0)));
const cite = (): HTMLElement => document.querySelector<HTMLElement>('.vzf-story-cite-nowhere')!;
const dots = (): string[] => [...document.querySelectorAll('circle.vzf-dot')].map((c) => c.getAttribute('data-hovered') ?? '-');

async function staged(linked = true) {
  const s = await story();
  const hover = createDashboardHover();
  render(<Stage s={s} hover={hover} linked={linked} />);
  await settle();
  await settle();
  return { s, hover };
}

describe('the story strip links a saved selection\'s citation to the stage\'s charts', () => {
  it('pointing at the citation lights its rows on the stage; leaving clears it', async () => {
    const { hover } = await staged();
    expect(cite().tabIndex).toBe(0);
    fireEvent.pointerEnter(cite());
    expect(hover.get()).toEqual(['r1', 'r2', 'r3']);
    expect(dots()).toEqual(['all', 'all', 'all', '-', '-', '-']);
    fireEvent.pointerLeave(cite());
    expect(dots()).toEqual(['-', '-', '-', '-', '-', '-']);
  });

  it('keyboard focus hovers like a pointer, blur clears; a touch tap never hovers', async () => {
    const { hover } = await staged();
    fireEvent.focus(cite());
    expect(hover.get()).toEqual(['r1', 'r2', 'r3']);
    fireEvent.blur(cite());
    expect(hover.get()).toBeNull();
    fireEvent.pointerEnter(cite(), { pointerType: 'touch' });
    fireEvent.pointerDown(cite(), { pointerType: 'touch' });
    fireEvent.focus(cite());
    expect(hover.get()).toBeNull();
  });

  it('the stage\'s chart pointing at r1 marks the citation as partly pointed at, in words — beside the rows the beat\'s own filter removed', async () => {
    await staged();
    fireEvent.pointerEnter(document.querySelector('circle.vzf-dot')!);
    expect([cite().getAttribute('data-hovered'), cite().getAttribute('aria-description')]).toEqual(['some', '3 of 3 rows are filtered out here; 1 of 3 rows of this phrase are pointed at']);
  });

  it('no linking: the citation is the name it was, unfocusable', async () => {
    await staged(false);
    expect(cite().outerHTML).toBe('<span class="vzf-story-cite vzf-story-cite-nowhere" title="cited, and it stands at no moment on this spine — a saved picture is logic, not a step"><span class="vzf-story-cite-n">1</span>east</span>');
  });

  it('hovering on the stage lands no commit', async () => {
    const { s } = await staged();
    const before = s.session.commits('anywhere').length;
    fireEvent.pointerEnter(cite());
    fireEvent.pointerLeave(cite());
    await settle();
    expect(s.session.commits('anywhere').length).toBe(before);
  });
});
