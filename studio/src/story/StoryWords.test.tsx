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
 * | "North was picked" (a commit) | words | a click-to-seek button (`data-vzf-seek`): the click seeks the commit; pointing at it lights the row the selection in force at that step picks (r6), and its description says so |
 * | a ref the story dropped | words | words with the sentence why; no control, lights nothing |
 * | no `linking` / rows refused | — | "east" is words, its tooltip naming it (and the session's sentence) |
 * | beat 2, which cites nothing | Markdown | Markdown, unchanged |
 * | the cursor moves with "east" focused (its rows read again) | the button became a span and back: focus dropped to the page, a Tab walk lost its place | the same button stays focused; while its rows are read it is `aria-disabled` and says so; then it is live again |
 * | "east" pinned, the cursor moving within its beat | the pin went with the swapped element | it stays pressed, off the charts while the rows are read, pinned again with the new rows |
 * | "east" pinned, another section becoming the active beat | the pin went (by accident) | the pin is let go (the rule: a pin lasts while its section is the active beat) |
 * | a page whose session reads no saved rows (no source) | toggles stuck "being read", aria-disabled | "east" in the words and its strip citation are words, named in their tooltips; nothing waits |
 * | "east" focused (or pointed at) while the cursor moves | dark after its rows arrived | its rows are lit again once they arrive |
 * | a Tab from beat 1's "east" onto beat 2's, which becomes the active beat | (5865432: every text forgot on every beat change, so it went dark) | beat 2's "east" lit once its rows arrive |
 * | a pointer resting on beat 2's "east" as beat 2 becomes the active beat | (5865432: dark) | lit once its rows arrive |
 * | a strip citation focused as the beat changes and its place changes kind (seek → saved, saved → seek) | (e4c25af: the saved toggle was a component, the seek a bare button: React remounted it and focus dropped to the page) | the same button, still focused |
 * | the strip's "east" clicked, then another section (citing it too) becoming the active beat | — | the same button, still focused; its pin let go and nothing lit (a strip citation is a phrase of its section); a fresh pointer lights it |
 * | "east" clicked (focus stays on it), the mouse moved away, another section becoming the active beat | the held focus re-lit its rows on every later beat, even after the pin was let go | nothing lit when the new beat's rows arrive; a fresh pointer or focus lights it |
 * | hover, a pin, a seek's pointer | — | no commit |
 */
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import type { JSX } from 'react';
import { buildDashboard } from 'vizfootprint/def';
import { VizBar, VizScatter, createDashboardHover, createSessionView, hoverPortOn, savedRowsWhen, sessionSource, useDashboardHover, usePhraseLinking, useSessionView, type DashboardHover, type SavedRowsSource } from 'vizfootprint-ui';
import { toStory, type StoryPost } from 'vizfootprint-ui/story';
import { polyfillPointerEvent } from '../../../ui/src/contract/pointerEvent.coverage.helpers.js';
import { ROWS_BEING_READ as READING } from 'vizfootprint-ui';
import { StoryStage } from './StoryStage.js';

polyfillPointerEvent();

/** The scroll lens's observer, held so a test can make a beat the active one. */
class FakeIO {
  static all: FakeIO[] = [];
  els: Element[] = [];
  constructor(readonly cb: (entries: { isIntersecting: boolean; target: Element }[]) => void) {
    FakeIO.all.push(this);
  }
  observe(el: Element): void {
    this.els.push(el);
  }
  unobserve(): void {}
  disconnect(): void {}
}
(globalThis as Record<string, unknown>)['IntersectionObserver'] = FakeIO;
(globalThis as Record<string, unknown>)['ResizeObserver'] = class {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
};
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
const LATER = 'later, **east** again.';
const SWAPPED = 'North was picked, then **east** again.';
const span = (words: string): [number, number] => [WORDS.indexOf(words), WORDS.indexOf(words) + words.length];

/**
 * `later`: what beat 2's caption cites — nothing (absent); the saved selection too (`'east'`, `LATER`), so a
 * Tab can walk from one beat's phrase to the next's; or the commit, then the saved selection (`'swapped'`,
 * `SWAPPED`), so each place in the strip changes kind between the beats.
 */
async function story(later?: 'east' | 'swapped') {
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
  const at = (text: string, words: string): [number, number] => [text.indexOf(words), text.indexOf(words) + words.length];
  const plain = await view.describe(
    'dashboard',
    'caption',
    later === 'east'
      ? { text: LATER, author: { kind: 'human' }, refs: [{ span: at(LATER, 'east'), saved: east.saved.id, label: 'east' }] }
      : later === 'swapped'
        ? { text: SWAPPED, author: { kind: 'human' }, refs: [{ span: at(SWAPPED, 'North was picked'), commit: picked.commit.id }, { span: at(SWAPPED, 'east'), saved: east.saved.id, label: 'east' }] }
        : { text: 'nothing cited here', author: { kind: 'human' } },
  );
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
  /** Where the rows are read; `null`: the page reads none. Absent: the session. */
  readonly source?: SavedRowsSource | null;
  readonly post?: StoryPost;
  readonly seeks: string[];
}

function Stage({ s, hover, linked, source, post, seeks }: StageProps): JSX.Element {
  const state = useSessionView(s.view);
  const linking = usePhraseLinking(hover, source === null ? undefined : (source ?? (s.session as SavedRowsSource)), [s.id], savedRowsWhen(state));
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

async function staged(options: { readonly linked?: boolean; readonly source?: SavedRowsSource | null | ((s: Story) => SavedRowsSource); readonly post?: (s: Story) => StoryPost; readonly later?: 'east' | 'swapped' } = {}) {
  const s = await story(options.later);
  const hover = createDashboardHover();
  const seeks: string[] = [];
  const source = typeof options.source === 'function' ? options.source(s) : options.source;
  render(<Stage s={s} hover={hover} linked={options.linked ?? true} seeks={seeks} {...(source === undefined ? {} : { source })} {...(options.post === undefined ? {} : { post: options.post(s) })} />);
  await settle();
  await settle();
  return { s, hover, seeks };
}

/** The session's own rows, held back while `hold()` is on, so the moment they are read again can be looked at. */
function gate() {
  let held: (() => void)[] | null = null;
  return {
    source: (s: Story): SavedRowsSource => ({
      savedRows: async (id) => {
        if (held !== null) await new Promise<void>((r) => held!.push(r));
        return (s.session as SavedRowsSource).savedRows(id);
      },
    }),
    hold: (): void => {
      held = [];
    },
    release: async (): Promise<void> => {
      const waiting = held!;
      held = null;
      for (const r of waiting) r();
      await settle();
      await settle();
    },
  };
}

/** Make the second beat (the second section) the active one, as scrolling there does. */
const toBeat = async (i: number): Promise<void> => {
  const io = FakeIO.all[FakeIO.all.length - 1]!;
  await act(async () => io.cb([{ isIntersecting: true, target: io.els[i]! }]));
  await settle();
};
const toSecondBeat = (): Promise<void> => toBeat(1);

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

  it('"North was picked" is a click-to-seek button: it seeks its commit, and pointing lights the row its step picked', async () => {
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
    expect(hover.get()).toEqual({ table: 'd', ids: ['r6'] });
    expect(north.getAttribute('aria-description')).toBe(`go to where "${s.picked}" stands in this story; its one row is pointed at`);
    fireEvent.pointerLeave(north);
    expect(hover.get()).toBeNull();
    seeks.length = 0;
    await act(async () => fireEvent.click(north));
    expect(seeks).toEqual([s.picked]);
  });

  it('a ref the story dropped is a broken link: its words with the sentence why drawn beside them — no control, and it lights nothing', async () => {
    const { hover } = await staged({
      post: (s) => ({ ...s.post, sections: s.post.sections.map((section, i) => (i === 0 ? { ...section, refs: section.refs!.slice(0, 1), dropped: [{ slot: 'caption', span: span('North was picked'), commit: 'gone', label: 'North', reason: 'not-held' }] } : section)) }),
    });
    const dropped = phrases()[1]!;
    expect(dropped.outerHTML).toBe('<span class="vzf-phrase vzf-phrase-plain vzf-story-phrase" data-vzf-link="broken" data-ref-commit="gone"><span>North was picked</span><span class="vzf-phrase-status"> (cited and not shown — this session no longer holds "North" (gone))</span></span>');
    fireEvent.pointerEnter(dropped);
    expect(hover.get()).toBeNull();
  });

  it('no linking: "east" is words, named in its tooltip; rows the session refused: words, the tooltip adding why', async () => {
    await staged({ linked: false });
    expect(east().outerHTML).toBe('<span class="vzf-phrase vzf-phrase-plain vzf-story-phrase" data-vzf-link="words" data-ref-saved="p1" title="the saved selection &quot;east&quot;"><strong>east</strong></span>');
    cleanup();
    const refusing: SavedRowsSource = { savedRows: async (savedId) => ({ ok: false, savedId, reason: 'not-held', rejected: 'no saved selection "east" is held' }) };
    await staged({ source: refusing });
    expect([east().tagName, east().getAttribute('title')]).toEqual(['SPAN', 'the saved selection "east"; pointing lights nothing: no saved selection "east" is held']);
  });

  it('the cursor moving with "east" focused keeps the same button focused; while its rows are read it is aria-disabled and says so', async () => {
    const rows = gate();
    await staged({ source: rows.source });
    const el = east();
    el.focus();
    rows.hold();
    await toSecondBeat();
    expect([east() === el, el.isConnected, document.activeElement === el, el.tagName, el.getAttribute('aria-disabled'), el.getAttribute('title'), el.getAttribute('aria-description')]).toEqual([true, true, true, 'BUTTON', 'true', `${ABOUT}; ${READING}`, `${ABOUT}; ${READING}`]);
    fireEvent.pointerEnter(el);
    expect(barLooks()).toEqual(['-', '-', '-']); // nothing lit while the rows are read: the old ones are not this moment's
    fireEvent.pointerLeave(el);
    await rows.release();
    expect([east() === el, document.activeElement === el, el.getAttribute('aria-disabled')]).toEqual([true, true, null]);
  });

  it('a pin stays while the cursor moves within its beat — off the charts while the rows are read — and is let go when another section becomes the active beat', async () => {
    const rows = gate();
    const { s, hover } = await staged({ source: rows.source });
    const el = east();
    fireEvent.click(el);
    rows.hold();
    await act(async () => void (await s.view.seek(s.picked))); // the cursor moves; the active beat stays
    expect([east() === el, el.getAttribute('aria-pressed'), el.getAttribute('aria-disabled'), hover.get()]).toEqual([true, 'true', 'true', null]);
    await rows.release();
    expect([east() === el, el.getAttribute('aria-pressed'), hover.get()]).toEqual([true, 'true', EAST]);
    await toSecondBeat();
    expect([east() === el, el.getAttribute('aria-pressed'), hover.get()]).toEqual([true, 'false', null]);
  });

  it('a page that reads no saved rows: "east" in the words and in the strip is words, named in its tooltip — never a toggle waiting for rows', async () => {
    await staged({ source: null });
    await toSecondBeat();
    const firstBeat = async (): Promise<void> => {
      const io = FakeIO.all[FakeIO.all.length - 1]!;
      await act(async () => io.cb([{ isIntersecting: true, target: io.els[0]! }]));
      await settle();
    };
    await firstBeat();
    expect(east().outerHTML).toBe('<span class="vzf-phrase vzf-phrase-plain vzf-story-phrase" data-vzf-link="words" data-ref-saved="p1" title="the saved selection &quot;east&quot;"><strong>east</strong></span>');
    expect(document.querySelector('.vzf-story-cite-nowhere')!.outerHTML).toBe('<span class="vzf-story-cite vzf-story-cite-nowhere" data-vzf-link="words" data-ref-saved="p1" title="cited, and it stands at no moment on this spine — a saved picture is logic, not a step"><span class="vzf-story-cite-n">1</span>east</span>');
    expect(document.querySelectorAll('[aria-disabled]')).toHaveLength(0);
  });

  it('"east" focused while the cursor moves: dark while its rows are read, lit again once they arrive', async () => {
    const rows = gate();
    const { s, hover } = await staged({ source: rows.source });
    const el = east();
    el.focus();
    fireEvent.focus(el);
    expect(hover.get()).toEqual(EAST);
    rows.hold();
    await act(async () => void (await s.view.seek(s.picked)));
    expect(hover.get()).toBeNull();
    await rows.release();
    expect([document.activeElement === el, hover.get(), barLooks()]).toEqual([true, EAST, ['all', '-', '-']]);
  });

  it('"east" clicked, the mouse moved away, another section becoming the active beat: its rows light nothing when they arrive; a fresh pointer does', async () => {
    const rows = gate();
    const { hover } = await staged({ source: rows.source });
    const el = east();
    // a mouse click: the pointer enters, the press focuses and pins, the pointer moves away — focus stays on the button
    fireEvent.pointerEnter(el, { pointerType: 'mouse' });
    fireEvent.pointerDown(el, { pointerType: 'mouse' });
    el.focus();
    fireEvent.click(el);
    fireEvent.pointerLeave(el, { pointerType: 'mouse' });
    expect([hover.get(), el.getAttribute('aria-pressed')]).toEqual([EAST, 'true']);
    rows.hold();
    await toSecondBeat();
    await rows.release();
    expect([document.activeElement === el, el.getAttribute('aria-pressed'), hover.get(), barLooks()]).toEqual([true, 'false', null, ['-', '-', '-']]);
    fireEvent.pointerEnter(el, { pointerType: 'mouse' });
    expect(hover.get()).toEqual(EAST);
    fireEvent.pointerLeave(el, { pointerType: 'mouse' });
    expect(hover.get()).toBeNull();
  });

  it('a Tab from beat 1’s "east" onto beat 2’s, which becomes the active beat: beat 2’s rows are lit once they arrive', async () => {
    const { hover } = await staged({ later: 'east' });
    const [first, second] = [...flow().querySelectorAll<HTMLElement>('button[data-ref-saved]')];
    fireEvent.keyDown(first!, { key: 'Tab' });
    first!.focus();
    fireEvent.focus(first!);
    expect(hover.get()).toEqual(EAST);
    // Tab: the keydown lands on beat 1's phrase, focus moves to beat 2's, and scrolling there makes it the active beat
    fireEvent.keyDown(first!, { key: 'Tab' });
    fireEvent.blur(first!);
    second!.focus();
    fireEvent.focus(second!);
    await toSecondBeat();
    expect([document.activeElement === second, hover.get(), barLooks()]).toEqual([true, EAST, ['all', '-', '-']]);
  });

  it('the strip: its "east" clicked in beat 1, the mouse moved away, beat 2 (citing "east" too) becoming active — the same button stays focused, its pin let go, nothing lit; a fresh pointer lights it', async () => {
    const { hover } = await staged({ later: 'east' });
    const strip = (): HTMLElement => document.querySelector<HTMLElement>('.vzf-story-cites button.vzf-story-cite-nowhere')!;
    const el = strip();
    fireEvent.pointerEnter(el, { pointerType: 'mouse' });
    fireEvent.pointerDown(el, { pointerType: 'mouse' });
    el.focus();
    fireEvent.focus(el);
    fireEvent.click(el);
    fireEvent.pointerLeave(el, { pointerType: 'mouse' });
    expect([hover.get(), el.getAttribute('aria-pressed')]).toEqual([EAST, 'true']);
    await toSecondBeat();
    expect([strip() === el, document.activeElement === el, el.getAttribute('aria-pressed'), hover.get(), barLooks()]).toEqual([true, true, 'false', null, ['-', '-', '-']]);
    fireEvent.pointerEnter(el, { pointerType: 'mouse' });
    expect(hover.get()).toEqual(EAST);
  });

  it('the strip: a citation whose kind changes at the next beat stays the same focused button — a seek becoming a saved selection, and back', async () => {
    await staged({ later: 'swapped' });
    const second = (): HTMLButtonElement => document.querySelectorAll<HTMLButtonElement>('.vzf-story-cites button')[1]!;
    const el = second();
    expect(el.hasAttribute('data-vzf-seek')).toBe(true); // beat 1: east, then the commit
    el.focus();
    await toSecondBeat();
    // beat 2: the commit, then east — the same element, now the saved selection's toggle, still focused
    expect([second() === el, document.activeElement === el, el.hasAttribute('data-vzf-seek'), el.className]).toEqual([true, true, false, 'vzf-story-cite vzf-story-cite-nowhere']);
    await toBeat(0);
    expect([second() === el, document.activeElement === el, el.hasAttribute('data-vzf-seek'), el.className]).toEqual([true, true, true, 'vzf-story-cite vzf-story-anchor']);
  });

  it('a pointer resting on beat 2’s "east" as beat 2 becomes the active beat: lit once its rows arrive', async () => {
    const { hover } = await staged({ later: 'east' });
    const second = [...flow().querySelectorAll<HTMLElement>('button[data-ref-saved]')][1]!;
    fireEvent.pointerEnter(second, { pointerType: 'mouse' });
    await toSecondBeat();
    expect([hover.get(), barLooks()]).toEqual([EAST, ['all', '-', '-']]);
  });

  it('"east" pointed at while the cursor moves: lit again once its rows arrive', async () => {
    const rows = gate();
    const { s, hover } = await staged({ source: rows.source });
    fireEvent.pointerEnter(east());
    rows.hold();
    await act(async () => void (await s.view.seek(s.picked)));
    expect(hover.get()).toBeNull();
    await rows.release();
    expect(hover.get()).toEqual(EAST);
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
