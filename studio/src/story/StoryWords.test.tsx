// @vitest-environment jsdom
/**
 * A BEAT'S WORDS IN THE FLOW, THEIR CITATIONS DRAWN AS CONTROLS AND LINKED TO THE STAGE'S CHARTS.
 *
 * A real dashboard (r1–r6; region East = r1 r2 r3), a saved selection `east`,
 * and two beats. Beat 1's caption cites the saved selection inside a pair of
 * asterisks and the commit that picked North; beat 2's caption cites nothing.
 * On the stage a real `VizBar` (its own window: every region) and a real
 * `VizScatter` (North only), both under the dashboard hover the page links
 * through (`usePhraseLinking`, read from the session) on table `d`.
 *
 * | case | before | after |
 * |---|---|---|
 * | beat 1's words in the flow | Markdown text: no phrase was a control, nothing lit | drawn by the stage, once — the steps stay Markdown beneath them |
 * | "east" (a saved selection), linked | words | a toggle button: pointing or focus lights the East bar on every chart that draws it; leaving clears; its tooltip and description say the scatter's three rows are filtered out |
 * | a chart pointed at East, then at one East row | — | "east" marked `all`, then `some` (one of its three rows) — never `all` for a part |
 * | a press | — | pins the rows past the pointer leaving; pressing again lets go |
 * | "North was picked" (a commit) | words | a click-to-seek button (`data-vzf-seek`): the click seeks the commit; pointing at it lights nothing |
 * | a ref the story dropped | words | words with the sentence why; no control, lights nothing |
 * | no `linking` / rows refused | — | "east" is words, its tooltip naming it (and the session's sentence) |
 * | beat 2, which cites nothing | Markdown | Markdown, unchanged |
 * | hover, a pin, a seek's pointer | — | no commit |
 */
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import type { JSX } from 'react';
import { buildDashboard } from 'vizfootprint/def';
import { VizBar, VizScatter, createDashboardHover, createSessionView, hoverPortOn, savedRowsWhen, sessionSource, useDashboardHover, usePhraseLinking, useSessionView, type DashboardHover, type SavedRowsSource } from 'vizfootprint-ui';
import { toStory, type StoryPost } from 'vizfootprint-ui/story';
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
const WORDS = 'the **east** leads; North was picked `first`.';
const span = (words: string): [number, number] => [WORDS.indexOf(words), WORDS.indexOf(words) + words.length];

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
  const picked = await session.dispatch({ verb: 'select', viewId: 'bars', field: 'region', value: 'North', cause });
  if (!picked.ok || picked.commit === undefined) throw new Error('no pick');
  const said = await view.describe('dashboard', 'caption', {
    text: WORDS,
    author: { kind: 'human' },
    refs: [
      { span: span('east'), saved: east.saved.id, label: 'east' },
      { span: span('North was picked'), commit: picked.commit.id },
    ],
  });
  if (!said.ok) throw new Error(said.sentence);
  session.bookmark('Start');
  const plain = await view.describe('dashboard', 'caption', { text: 'nothing cited here', author: { kind: 'human' } });
  if (!plain.ok) throw new Error(plain.sentence);
  session.bookmark('Later');
  await view.refresh();
  await view.seek(picked.commit.id);
  // what each view draws at the first beat — its own window, the way a host binds its charts
  const bars = await session.viewQuery({ viewId: 'bars', columns: ['region'] });
  const scatter = await session.viewQuery({ viewId: 'scatter', columns: ['t', 'v'] });
  if (!bars.ok || !scatter.ok) throw new Error('no window');
  const regions = ['East', 'West', 'North'].map((region) => {
    const rowIds = bars.rowIds.filter((_, i) => bars.rows[i]!['region'] === region);
    return { category: region, count: rowIds.length, rowIds };
  });
  const points = scatter.rows.map((r, i) => ({ id: scatter.rowIds[i]!, x: r['t'] as number, y: r['v'] as number, rowIds: [scatter.rowIds[i]!] }));
  return { session, view, post: toStory(view.getState()), id: east.saved.id, picked: picked.commit.id, regions, points };
}

type Story = Awaited<ReturnType<typeof story>>;

interface StageProps {
  readonly s: Story;
  readonly hover: DashboardHover;
  readonly linked: boolean;
  readonly source?: SavedRowsSource;
  readonly post?: StoryPost;
  readonly seeks: string[];
}

function Stage({ s, hover, linked, source, post, seeks }: StageProps): JSX.Element {
  const state = useSessionView(s.view);
  const linking = usePhraseLinking(hover, source ?? (s.session as SavedRowsSource), [s.id], savedRowsWhen(state));
  const keys = useDashboardHover(hover);
  const session = { getState: () => s.view.getState(), seek: (id: string) => (seeks.push(id), s.view.seek(id)) };
  return (
    <StoryStage post={post ?? s.post} session={session} dwellMs={0} {...(linked ? { linking } : {})}>
      <VizBar field="region" data={s.regions} hover={hoverPortOn(keys, 'd', hover.set)} />
      <VizScatter data={s.points} xField="t" yField="v" hover={hoverPortOn(keys, 'd', hover.set)} />
    </StoryStage>
  );
}

const settle = () => act(async () => new Promise((r) => setTimeout(r, 0)));
const flow = (): HTMLElement => document.querySelector<HTMLElement>('.scrolly-flow')!;
const phrases = (): HTMLElement[] => [...flow().querySelectorAll<HTMLElement>('.vzf-story-phrase')];
const east = (): HTMLElement => flow().querySelector<HTMLElement>('[data-ref-saved]')!;
const barLooks = (): string[] => [...document.querySelectorAll('.vzf-barrect')].map((b) => b.getAttribute('data-hovered') ?? '-');
const EAST = { table: 'd', ids: ['r1', 'r2', 'r3'] };
const ABOUT = 'the saved selection "east": pointing lights its rows on the charts; press to keep its rows lit, press again or Escape to let go';
const DRAWN = 'lit on 1 of 2 views; on "scatter" all 3 rows are filtered out';

async function staged(options: { readonly linked?: boolean; readonly source?: SavedRowsSource; readonly post?: (s: Story) => StoryPost } = {}) {
  const s = await story();
  const hover = createDashboardHover();
  const seeks: string[] = [];
  render(<Stage s={s} hover={hover} linked={options.linked ?? true} seeks={seeks} {...(options.source === undefined ? {} : { source: options.source })} {...(options.post === undefined ? {} : { post: options.post(s) })} />);
  await settle();
  await settle();
  return { s, hover, seeks };
}

describe('a beat’s words in the flow: their citations are controls, linked to the stage’s charts', () => {
  it('the words that cite are drawn by the stage, once, with the bold kept; the steps stay Markdown; a beat that cites nothing stays Markdown', async () => {
    await staged();
    const [first, second] = [...flow().querySelectorAll<HTMLElement>('.prose')];
    expect(first!.querySelector('[data-vzf="story-words"]')?.textContent).toBe('the east leads; North was picked first.');
    expect([first!.querySelector('strong')?.textContent, first!.querySelector('code')?.textContent]).toEqual(['east', 'first']); // the span counts inside the asterisks, and they leave the screen
    expect(first!.textContent!.split('the east leads')).toHaveLength(2); // printed once
    expect(first!.querySelector('ul')?.textContent).toContain('describe dashboard.caption'); // the steps since the root, as before
    expect(second!.querySelector('[data-vzf="story-words"]')).toBeNull();
    expect(second!.querySelector('p')?.textContent).toBe('nothing cited here');
    expect(phrases().map((p) => [p.tagName, p.textContent])).toEqual([
      ['BUTTON', 'east'],
      ['BUTTON', 'North was picked'],
    ]);
  });

  it('pointing at "east" lights the East bar, and no scatter dot (the scatter draws no East row); its words say so; leaving clears', async () => {
    const { hover } = await staged();
    expect([east().getAttribute('aria-pressed'), east().getAttribute('title'), east().getAttribute('aria-description')]).toEqual(['false', `${ABOUT}; ${DRAWN}`, `${ABOUT}; ${DRAWN}`]);
    fireEvent.pointerEnter(east());
    expect([hover.get(), barLooks()]).toEqual([EAST, ['all', '-', '-']]);
    expect(document.querySelector('circle.vzf-dot')!.getAttribute('data-hovered')).toBeNull();
    fireEvent.pointerLeave(east());
    expect([hover.get(), barLooks()]).toEqual([null, ['-', '-', '-']]);
    fireEvent.focus(east());
    expect(hover.get()).toEqual(EAST);
    fireEvent.blur(east());
    expect(hover.get()).toBeNull();
  });

  it('a chart pointed at all of East marks "east" all; pointed at one East row, some — never all for a part', async () => {
    const { hover } = await staged();
    fireEvent.pointerEnter(document.querySelector('.vzf-barrect')!);
    expect([east().getAttribute('data-hovered'), east().getAttribute('aria-description')]).toEqual(['all', `${ABOUT}; ${DRAWN}; all 3 rows of this phrase are pointed at`]);
    fireEvent.pointerLeave(document.querySelector('.vzf-barrect')!);
    act(() => hover.set({ table: 'd', ids: ['r2'] }));
    expect([east().getAttribute('data-hovered'), east().getAttribute('aria-description')]).toEqual(['some', `${ABOUT}; ${DRAWN}; 1 of 3 rows of this phrase are pointed at`]);
    act(() => hover.set({ table: 'other', ids: ['r1', 'r2', 'r3'] })); // the same ids on another table are other rows
    expect(east().getAttribute('data-hovered')).toBeNull();
  });

  it('a press pins the rows past the pointer leaving; pressing again lets go', async () => {
    const { hover } = await staged();
    fireEvent.pointerEnter(east());
    fireEvent.click(east());
    fireEvent.pointerLeave(east());
    expect([hover.get(), barLooks(), east().getAttribute('aria-pressed')]).toEqual([EAST, ['all', '-', '-'], 'true']);
    fireEvent.click(east());
    expect([hover.get(), east().getAttribute('aria-pressed')]).toEqual([null, 'false']);
  });

  it('"North was picked" is a click-to-seek button: it seeks its commit and lights nothing', async () => {
    const { s, hover, seeks } = await staged();
    const north = phrases()[1]!;
    expect([north.hasAttribute('data-vzf-seek'), north.getAttribute('data-ref-commit'), north.getAttribute('title'), north.getAttribute('aria-description'), north.getAttribute('aria-pressed')]).toEqual([
      true,
      s.picked,
      `go to where "${s.picked}" stands in this story`,
      `go to where "${s.picked}" stands in this story`,
      null,
    ]);
    fireEvent.pointerEnter(north);
    expect(hover.get()).toBeNull();
    seeks.length = 0;
    await act(async () => fireEvent.click(north));
    expect(seeks).toEqual([s.picked]);
  });

  it('a ref the story dropped is words with the sentence why — no control, and it lights nothing', async () => {
    const { hover } = await staged({
      post: (s) => ({ ...s.post, sections: s.post.sections.map((section, i) => (i === 0 ? { ...section, refs: section.refs!.slice(0, 1), dropped: [{ slot: 'caption', span: span('North was picked'), commit: 'gone', label: 'North', reason: 'not-held' }] } : section)) }),
    });
    const dropped = phrases()[1]!;
    expect(dropped.outerHTML).toBe('<span class="vzf-phrase vzf-phrase-plain vzf-story-phrase" data-ref-commit="gone" title="cited and not shown — this session no longer holds &quot;North&quot; (gone)"><span>North was picked</span></span>');
    fireEvent.pointerEnter(dropped);
    expect(hover.get()).toBeNull();
  });

  it('no linking: "east" is words, named in its tooltip; rows the session refused: words, the tooltip adding why', async () => {
    await staged({ linked: false });
    expect(east().outerHTML).toBe('<span class="vzf-phrase vzf-phrase-plain vzf-story-phrase" data-ref-saved="p1" title="the saved selection &quot;east&quot;"><strong>east</strong></span>');
    cleanup();
    const refusing: SavedRowsSource = { savedRows: async (savedId) => ({ ok: false, savedId, reason: 'not-held', rejected: 'no saved selection "east" is held' }) };
    await staged({ source: refusing });
    expect([east().tagName, east().getAttribute('title')]).toEqual(['SPAN', 'the saved selection "east"; pointing lights nothing: no saved selection "east" is held']);
  });

  it('hovering, pinning and pointing at a seek on the stage land no commit', async () => {
    const { s } = await staged();
    const before = s.session.commits('anywhere').length;
    fireEvent.pointerEnter(east());
    fireEvent.click(east());
    fireEvent.click(east());
    fireEvent.pointerLeave(east());
    fireEvent.pointerEnter(phrases()[1]!);
    await settle();
    expect(s.session.commits('anywhere').length).toBe(before);
  });

  it('a post whose section key needs escaping still finds its words', async () => {
    await staged({
      post: (s) => {
        const key = 'bookmark-1-"quoted"';
        const rename = <T extends { readonly key: string }>(x: T): T => (x.key === s.post.sections[0]!.key ? { ...x, key } : x);
        return { ...s.post, sections: s.post.sections.map((x) => ({ ...rename(x), slides: x.slides.map((l) => (l === s.post.sections[0]!.key ? key : l)) })), bookmarks: s.post.bookmarks.map(rename), deckSlides: s.post.deckSlides.map((d) => (d.label === s.post.sections[0]!.key ? { ...d, label: key } : d)) };
      },
    });
    expect(document.querySelector('[data-vzf="story-words"]')?.getAttribute('data-section')).toBe('bookmark-1-"quoted"');
  });
});
