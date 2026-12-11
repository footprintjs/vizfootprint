/**
 * THE STORY EXAMPLE — built once, then read the way CI, the library and a reader would.
 *
 * | case                                   | today              | after                                                                                                   |
 * |----------------------------------------|--------------------|---------------------------------------------------------------------------------------------------------|
 * | the loans                              | no story example   | `data/loans.csv` is exactly what seed 20261206 generates; the arrow's loan is in it where the note says |
 * | the file                               | —                  | one HTML document: no `src`/`href` to another file, no `@import`, no `url()` but `data:`                 |
 * | absolute URLs in the file              | —                  | only an XML namespace (`http://www.w3.org`) and React's error text (`https://reactjs.org`), never loaded |
 * | its size                               | —                  | at most 10 MB                                                                                            |
 * | the synthetic-data sentence            | —                  | in the head, in the front matter's note, and the first words of beat 1                                    |
 * | the beats                              | —                  | six bookmarks on the author's lineage, in story order, each a section of the post                        |
 * | the citations                          | —                  | each typed mention is a ref; commit and bookmark refs land on a beat; saved refs name a held selection  |
 * | the claims                             | —                  | at every beat, each claim the words make holds at the commit it cites                                    |
 * | phrases about a set of rows            | —                  | cite a saved selection, and the page finds the rows from the ref alone                                   |
 * | the page, opened from its own bytes    | —                  | boots with no network: the front matter, six beats, the four panels drawn                                |
 * | each chart's box                       | —                  | does not flex (a sliver in a real browser); the story lens asks ≥ 240 px; every SVG sized, no mark < 0   |
 * | each beat, scrolled to                 | —                  | the charts show that beat's state: rows kept, bars per category or per category and branch               |
 * | the scatter's notes                    | —                  | the season's label and the arrow's words stand on different lines; that no note covers a loan, and that the page fits a phone, is measured in a real browser (`story.smoke.test.ts`) |
 * | an anchored citation                   | —                  | clicking it seeks to the moment it names and moves the narrative to the beat that tells it              |
 * | explore from here                      | —                  | forks a path of the reader's own and opens the cockpit; the story keeps its six beats                    |
 * | a beat's words                         | plain text         | each cited phrase a control: a saved selection a toggle button, a commit or bookmark a seek button       |
 * | pointing at a saved phrase             | lit nothing        | lights its rows on the bars, the histogram and the points; the picture stays unlit                      |
 * | pointing at a bar                      | marked nothing     | marks the phrases about its rows: `all` when the bar holds every row of one, `some` when part           |
 * | rows the live filter removed           | —                  | said in the phrase's words, per view                                                                     |
 * | pointing at a commit phrase            | lit nothing        | lights the rows the selection in force at that step picks (`rowsAt`); its press still seeks             |
 * | pointing at a bookmark phrase          | lit nothing        | the rows of the moment it names; a moment with no selection in force lights nothing and says so        |
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { buildDashboard } from 'vizfootprint/def';
import type { InteractionSession } from 'vizfootprint/session';
import { bootStory, type StoryBoot, type StoryPageSession } from 'vizfootprint-ui/story/page';
import { decodeStoryPayload, readStoryPayloadText, type StoryPayload } from 'vizfootprint-ui/story/payload';
import { BEATS, SAVED } from './author.mjs';
import { buildStoryPage, PAGE_CEILING_BYTES } from './build.mjs';
import { ARROW_GAP, DECLARED, LONGEST_POINT, SYNTHETIC_SENTENCE, WHEN_NOTES, shortOf, storyDef } from './def.mjs';
import { LONGEST, dayOfYear, generatedCsv } from './loans.mjs';
import { openPage, until, type OpenedPage } from './openPage.fixture.js';
import type { StoryData } from './entry.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CSV = readFileSync(path.join(HERE, 'data', 'loans.csv'), 'utf8');
/** What each beat's bar chart draws, by the story's design: six tools, then three branches, then six tools × three branches. */
const BARS_PER_BEAT = [6, 3, 3, 18, 18, 18];
/** How many mentions each beat's words type (`author.mjs`): every one must arrive as a ref. */
const REFS_PER_BEAT = [1, 1, 2, 2, 2, 3];

let html = '';
let payload: StoryPayload<StoryData>;
let boot: Extract<StoryBoot, { ok: true }>;
let session: InteractionSession;

beforeAll(async () => {
  html = (await buildStoryPage({ builtAt: '2026-12-06' })).html;
  const text = readStoryPayloadText(new JSDOM(html).window.document);
  if (text === null) throw new Error('the built page carries no payload block');
  const decoded = await decodeStoryPayload<StoryData>(text);
  if (!decoded.ok) throw new Error(decoded.sentence);
  payload = decoded.payload;
  // the page's own boot, run here in Node over the payload the file carries
  const booted = await bootStory<StoryData>(
    payload,
    (p) => {
      session = buildDashboard(storyDef(p.data!.csv, p.data!.sketch)).createSession({ as: 'user' });
      return session as unknown as StoryPageSession;
    },
    { story: { declared: DECLARED }, payloadBytes: text.length },
  );
  if (!booted.ok) throw new Error(booted.sentence);
  boot = booted;
}, 120_000);

describe('the data is example data, generated', () => {
  it('the committed CSV is exactly what the seed generates', () => {
    expect(CSV).toBe(generatedCsv());
  });

  it('the loan the arrow points at is in the data, where the note says; the arrow stops short of it, on the line to it', () => {
    const arrow = WHEN_NOTES.find((n) => n.kind === 'arrow');
    if (arrow?.kind !== 'arrow') throw new Error('no arrow');
    expect(LONGEST_POINT).toEqual({ x: LONGEST.day, y: LONGEST.days });
    const [fx, fy, tx, ty] = [arrow.from.x, arrow.from.y, arrow.to.x, arrow.to.y].map(Number) as [number, number, number, number];
    expect({ x: tx, y: ty }).toEqual(shortOf({ x: fx, y: fy }, LONGEST_POINT, ARROW_GAP));
    // the tail, the head and the loan stand on one line, the head between the two
    const [ux, uy, vx, vy] = [tx - fx, ty - fy, LONGEST_POINT.x - fx, LONGEST_POINT.y - fy];
    expect(Math.abs(ux * vy - uy * vx)).toBeLessThan(1e-9);
    expect(Math.hypot(ux, uy) / Math.hypot(vx, vy)).toBeCloseTo(1 - ARROW_GAP, 9);
    expect(dayOfYear(LONGEST.out)).toBe(LONGEST.day);
    expect(CSV).toContain(`${LONGEST.id},${LONGEST.tool},${LONGEST.branch},${LONGEST.out},${String(LONGEST.day)},${String(LONGEST.days)}\n`);
  });

  it('the synthetic-data sentence is in the head, the front matter note and the first words of beat 1', () => {
    const head = html.slice(0, html.indexOf('<body>'));
    expect(head).toContain(SYNTHETIC_SENTENCE);
    expect(payload.meta.notes).toEqual([SYNTHETIC_SENTENCE]);
    expect(boot.front.notes).toEqual([SYNTHETIC_SENTENCE]);
    expect(boot.post.bookmarks[0]!.words.caption!.startsWith(SYNTHETIC_SENTENCE)).toBe(true);
  });
});

describe('the page is one file', () => {
  it('loads nothing from another file: no src or href, no @import, no url() but data:', () => {
    const doc = new JSDOM(html).window.document;
    expect([...doc.querySelectorAll('[src], [href], link')].map((el) => el.outerHTML.slice(0, 80))).toEqual([]);
    expect(doc.querySelectorAll('script').length).toBe(2); // the payload block and the page's one script
    expect(html).not.toMatch(/@import/);
    expect([...html.matchAll(/url\(\s*['"]?([^'")\s]*)/g)].map((m) => m[1]).filter((u) => !u!.startsWith('data:'))).toEqual([]);
  });

  it('every absolute URL in it is text a browser never fetches: an XML namespace, and React error wording', () => {
    const origins = new Set([...html.matchAll(/(?:https?:)?\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi)].map((m) => m[0].toLowerCase()));
    expect([...origins].sort()).toEqual(['http://www.w3.org', 'https://reactjs.org']);
  });

  it(`is at most ${String(PAGE_CEILING_BYTES)} bytes`, () => {
    expect(Buffer.byteLength(html, 'utf8')).toBeLessThanOrEqual(PAGE_CEILING_BYTES);
  });
});

describe('the story the file tells', () => {
  it('has the six beats, in order, each a bookmark on the author’s lineage', () => {
    expect(boot.post.sections.map((s) => s.heading)).toEqual([...BEATS]);
    expect(boot.front).toMatchObject({ bookmarks: BEATS.length, refused: [] });
    expect(boot.post.bookmarks.map((b) => b.at)).toEqual(payload.bookmarks.map((b) => b.commitId));
  });

  it.each(BEATS.map((name, i) => [i, name] as const))('beat %i (%s): every citation resolves and none is dropped', (i) => {
    const section = boot.post.sections[i]!;
    const held = new Set(session.saved().map((s) => s.id));
    expect(section.dropped).toBeUndefined();
    expect(section.refs?.length ?? 0).toBe(REFS_PER_BEAT[i]);
    for (const ref of section.refs ?? []) {
      if (ref.saved !== undefined) expect(held.has(ref.saved), `saved ${ref.saved}`).toBe(true);
      else expect(ref.at, `${ref.commit ?? ref.bookmark ?? '?'} lands on a beat`).toBeDefined();
    }
  });

  it.each(BEATS.map((name, i) => [i, name] as const))('beat %i (%s): each claim its words make holds at the commit it cites', async (i) => {
    const bookmark = payload.bookmarks[i]!;
    expect(await boot.view.seek(bookmark.commitId)).toEqual({ ok: true });
    const caption = (await session.overview()).dashboard.prose.find((p) => p.slot === 'caption')!;
    for (const ref of caption.refs ?? []) expect(['holds', 'cites']).toContain(ref.check?.status ?? 'cites');
    expect(caption.refs?.filter((r) => r.claim !== undefined).every((r) => r.check?.status === 'holds')).toBe(true);
  });

  it('phrases about a set of rows cite saved selections, by the names the story saved', () => {
    const cited = new Set(boot.post.sections.flatMap((s) => (s.refs ?? []).flatMap((r) => (r.saved === undefined ? [] : [r.label]))));
    expect([...cited].sort()).toEqual(Object.values(SAVED).sort());
  });
});

describe('the page, opened from its own bytes with no network', () => {
  let page: OpenedPage;
  /** How many rows every filter keeps at each beat — read from the Node boot, never written here. */
  const keptAt: number[] = [];

  beforeAll(async () => {
    for (const bookmark of payload.bookmarks) {
      await boot.view.seek(bookmark.commitId);
      keptAt.push((await session.selectedRows()).length);
    }
    page = openPage(html);
    await until('the front matter', () => page.document.querySelector('[data-vzf="story-front"]') ?? page.document.querySelector('[data-vzf="story-page-refused"]')?.textContent ?? undefined);
  }, 120_000);
  afterAll(() => page.close());

  const charts = (): Element => page.document.querySelector('[data-vzf="story-charts"]')!;
  const kept = (): string => charts().querySelector('.story-charts-count')?.textContent ?? '';
  /** A cited saved selection whose rows are still being read for the moment the cursor moved to (`aria-disabled` while it is). */
  const reading = (): Element | null => page.document.querySelector('.vzf-story-phrase[aria-disabled], .vzf-story-cite[aria-disabled]');
  /**
   * Scroll to beat `i` and wait until it has landed: the charts show its state AND every cited selection's rows are read for it.
   * The rows are asked of the session only AFTER the render that moves the charts (`useSavedRows`), so for a few tasks after
   * the count changes every saved phrase still says it is being read — a look in that window reads the wrong words.
   */
  const goBeat = async (i: number): Promise<void> => {
    const observer = await until('the beats to be observed', () => (page.observer().els.length >= BEATS.length ? page.observer() : undefined));
    observer.cb([{ isIntersecting: true, target: observer.els[i]! }]);
    await until(`beat ${String(i)} to land`, () => (page.document.querySelector('[data-vzf="story-figure"]')?.getAttribute('data-beat') === String(i) && kept().startsWith(`${String(keptAt[i])} of`) ? true : undefined));
    await until(`the cited rows of beat ${String(i)} to be read`, () => (reading() === null ? true : undefined));
  };

  it('boots: the title, the measured front matter with the synthetic note, and six beats', () => {
    const front = page.document.querySelector('[data-vzf="story-front"]')!;
    expect(front.querySelector('h1')!.textContent).toBe(DECLARED.title);
    expect(front.querySelector('[data-vzf="story-front-data"]')!.textContent).toMatch(/^This page carries its data — example data, generated: 801 loans from seed 20261206/);
    expect(front.querySelector('.vzf-story-front-note')!.textContent).toBe(SYNTHETIC_SENTENCE);
    expect([...page.document.querySelectorAll('.scrolly-beat h2')].map((h) => h.textContent)).toEqual([...BEATS]);
    expect(page.errors).toEqual([]);
  });

  it('draws the four panels: a histogram, bars, points with the three notes, and the picture with its alt and source', async () => {
    await goBeat(0);
    const box = charts();
    expect(box.querySelectorAll('[data-vzf-viewid="days"] rect, .vzf-histogram rect').length).toBeGreaterThan(0);
    expect(box.querySelectorAll('rect.vzf-barrect').length).toBe(BARS_PER_BEAT[0]);
    expect(box.querySelectorAll('circle.vzf-dot').length).toBe(801);
    expect(box.querySelectorAll('[data-layer="notes"] g.vzf-chart-note-region, [data-layer="notes"] g.vzf-chart-note-arrow, [data-layer="notes"] g.vzf-chart-note-text').length).toBe(WHEN_NOTES.length);
    const img = box.querySelector('figure img')!;
    expect(img.getAttribute('src')!.startsWith('data:image/svg+xml;base64,')).toBe(true);
    expect(img.getAttribute('alt')).toBe(storyDef(CSV, '').pictures![0]!.alt);
    expect(box.querySelector('figure figcaption')!.textContent).toContain(storyDef(CSV, '').pictures![0]!.source);
  });

  it('gives each chart a box of its own height: the boxes do not flex, and the story lens asks at least 240 px', async () => {
    await goBeat(0);
    const boxes = [...charts().querySelectorAll('.story-panel-box')];
    expect(boxes).toHaveLength(4);
    // the library's chart frame is `flex: 1` (a share of a parent's height); a panel has no height to share, so a box that flexes collapses
    for (const b of boxes) expect([page.window.getComputedStyle(b).flexGrow, page.window.getComputedStyle(b).flexBasis]).toEqual(['0', 'auto']);
    // jsdom lays nothing out and cannot evaluate clamp(), so the asked minimum is read from the page's own stylesheet
    const asked = /\.story-panel \.story-panel-box\{[^}]*height:\s*clamp\((\d+)px/.exec(page.document.querySelector('style')!.textContent ?? '');
    expect(Number(asked?.[1])).toBeGreaterThanOrEqual(240);
  });

  it('sets the region\'s label and the arrow\'s words apart: the arrow\'s words start well below the label (at the fixture\'s box)', async () => {
    await goBeat(0);
    const top = (words: string): number => Number([...charts().querySelectorAll('[data-layer="notes"] text')].find((t) => t.textContent === words)?.getAttribute('y'));
    const label = WHEN_NOTES.find((n) => n.kind === 'region' && n.x !== undefined)!; // the season's band
    const arrow = WHEN_NOTES.find((n) => n.kind === 'arrow')!;
    // both hang from their y; more than one line and a half apart, they cannot share a line whatever their width
    expect(top('text' in arrow ? arrow.text : '') - top('label' in label ? label.label : '')).toBeGreaterThan(24);
  });

  it.each(BEATS.map((name, i) => [i, name] as const))('beat %i (%s), scrolled to, shows its state on the charts', async (i) => {
    await goBeat(i);
    expect(kept()).toBe(`${String(keptAt[i])} of 801 loans kept by every filter`);
    expect(charts().querySelectorAll('rect.vzf-barrect').length).toBe(BARS_PER_BEAT[i]);
    expect(page.document.querySelector('.vzf-story-refusal')).toBeNull();
    // each chart's SVG has a positive size (its viewBox) and no mark a negative one (at the fixture's box: jsdom measures nothing itself)
    const svgs = [...charts().querySelectorAll('.story-panel-box')].map((b) => b.querySelector('svg')).filter((svg) => svg !== null);
    expect(svgs).toHaveLength(3);
    for (const svg of svgs) {
      const [, , w, h] = (svg.getAttribute('viewBox') ?? '').split(' ').map(Number); // a chart's viewBox is its CSS box, 1:1
      expect([w! > 0, h! > 0]).toEqual([true, true]);
    }
    expect([...charts().querySelectorAll('rect')].filter((r) => Number(r.getAttribute('height')) < 0)).toEqual([]);
  });

  it('a cited bookmark seeks: from the finding, “It is not volume” goes back to the first look and its narrative', async () => {
    await goBeat(5);
    const anchor = [...page.document.querySelectorAll('.vzf-story-anchor')].find((a) => a.textContent?.includes(BEATS[1]))!;
    page.scrolledTo.length = 0;
    (anchor as HTMLElement).click();
    await until('the seek to the first look', () => (kept().startsWith(`${String(keptAt[1])} of`) ? true : undefined));
    expect(page.scrolledTo.map((el) => el.getAttribute('data-beat'))).toContain('1');
  });

  /** The beat words' phrase whose words are these, in the flow beside the charts. */
  const phrase = (words: string): HTMLElement => [...page.document.querySelectorAll<HTMLElement>('.scrolly-flow .vzf-story-phrase')].find((p) => p.textContent === words)!;
  /** Point at an element and leave it, the way a mouse does (React reads enter and leave from `pointerover` / `pointerout`). */
  const point = (el: Element, type: 'pointerover' | 'pointerout'): void => void el.dispatchEvent(new page.window.MouseEvent(type, { bubbles: true }));
  const hovered = (selector: string): string[] => [...charts().querySelectorAll(selector)].flatMap((el) => (el.hasAttribute('data-hovered') ? [el.getAttribute('data-hovered')!] : []));
  const harborRows = async (): Promise<readonly string[]> => {
    const rows = await session.savedRows(session.saved().find((s) => s.name === SAVED.harbor)!.id);
    if (!rows.ok) throw new Error(rows.rejected);
    return rows.rowIds;
  };

  it('a beat’s words draw each cited phrase as a control: a saved selection a toggle button, a commit or a bookmark a seek button', async () => {
    await goBeat(2);
    const phrases = [...page.document.querySelectorAll<HTMLElement>('.scrolly-flow .vzf-story-phrase')];
    expect(phrases.map((p) => (p.hasAttribute('data-vzf-seek') ? 'seek' : p.hasAttribute('aria-pressed') ? 'saved' : 'words'))).toEqual(['saved', 'seek', 'seek', 'saved', 'saved', 'seek', 'seek', 'saved', 'seek', 'saved', 'seek']);
    expect(phrases.length).toBe(REFS_PER_BEAT.reduce((a, b) => a + b, 0)); // every typed mention, and nothing else
  });

  it('pointing at “39 of them went out from Harbor” lights its rows on the bars, the histogram and the points — never the picture; leaving clears', async () => {
    await goBeat(2);
    const harbor = phrase('39 of them went out from Harbor');
    const held = (await harborRows()).length;
    point(harbor, 'pointerover');
    await until('the rows to light', () => (hovered('circle.vzf-dot').length > 0 ? true : undefined));
    // the bars count loans per branch here: the Harbor bar holds exactly the late Harbor loans, every one of them
    expect([...charts().querySelectorAll('rect.vzf-barrect')].map((b) => b.getAttribute('aria-label'))).toEqual([`select Harbor (${String(held)}) — all ${String(held)} rows hovered`, 'select Hill (9)', 'select North (5)']);
    expect([...charts().querySelectorAll('rect.vzf-barrect')].map((b) => b.getAttribute('data-hovered') ?? '-')).toEqual(['all', '-', '-']);
    expect(hovered('circle.vzf-dot')).toHaveLength(held);
    expect(hovered('.vzf-histbar').length).toBeGreaterThan(0);
    expect(charts().querySelectorAll('[data-vzf="picture"][data-hovered], [data-vzf="picture"] [data-hovered]')).toHaveLength(0); // the picture holds no rows
    expect(harbor.getAttribute('data-hovered')).toBe('all');
    point(harbor, 'pointerout');
    await until('the rows to go dark', () => (hovered('circle.vzf-dot').length === 0 ? true : undefined));
    expect(hovered('rect.vzf-barrect')).toEqual([]);
  });

  it('pointing at the Harbor bar marks the phrases about its rows: `all` for the Harbor loans, `some` for all the late loans', async () => {
    await goBeat(2);
    const bar = [...charts().querySelectorAll('rect.vzf-barrect')].find((b) => b.getAttribute('aria-label')!.startsWith('select Harbor'))!;
    point(bar, 'pointerover');
    await until('the phrases to be marked', () => (phrase('39 of them went out from Harbor').hasAttribute('data-hovered') ? true : undefined));
    expect(phrase('39 of them went out from Harbor').getAttribute('data-hovered')).toBe('all');
    expect(phrase('some are kept past the 14-day limit').getAttribute('data-hovered')).toBe('some');
    expect(phrase('some are kept past the 14-day limit').getAttribute('aria-description')).toMatch(/; 39 of 53 rows of this phrase are pointed at$/);
    point(bar, 'pointerout');
    await until('the marks to go', () => (phrase('39 of them went out from Harbor').hasAttribute('data-hovered') ? undefined : true));
  });

  it('a phrase says, per view, the rows the live filter removed', async () => {
    await goBeat(5);
    const harbor = phrase('the late loans at Harbor');
    const held = (await harborRows()).length;
    expect(harbor.getAttribute('aria-description')).toMatch(new RegExp(`lit on 3 of 3 views; on "Days each loan was kept" and "Every loan, by the day it went out" \\d+ of ${String(held)} rows are filtered out`));
    expect(harbor.getAttribute('title')).toBe(harbor.getAttribute('aria-description')); // the tooltip says it to a sighted reader too
  });

  it('a commit phrase lights the rows its step selected; a bookmark phrase whose moment selected nothing lights nothing and says so', async () => {
    await goBeat(5);
    const ladders = [...page.document.querySelectorAll<HTMLElement>('.scrolly-flow .vzf-story-phrase[data-ref-commit]')].find((p) => /^the \d+ late ladders$/.test(p.textContent!))!;
    expect(ladders.hasAttribute('data-vzf-seek')).toBe(true);
    const step = await session.rowsAt(ladders.getAttribute('data-ref-commit')!);
    if (!step.ok) throw new Error(step.rejected);
    expect(step.rowIds.length).toBe(Number(/\d+/.exec(ladders.textContent!)![0])); // the step's rows are the ones its words count
    point(ladders, 'pointerover');
    await until('the step’s rows to light', () => (hovered('circle.vzf-dot').length > 0 ? true : undefined));
    expect(hovered('circle.vzf-dot')).toHaveLength(step.rowIds.length);
    point(ladders, 'pointerout');
    await until('the rows to go dark', () => (hovered('circle.vzf-dot').length === 0 ? true : undefined));
    const bookmark = phrase('It is not volume');
    expect(bookmark.hasAttribute('data-vzf-seek')).toBe(true);
    const moment = await session.rowsAt(session.bookmarks().find((b) => b.name === BEATS[1])!.commitId);
    expect(moment).toMatchObject({ ok: false, reason: 'no-selection' });
    expect(bookmark.getAttribute('aria-description')).toMatch(/pointing lights nothing: no selection was in force at this step$/);
    point(bookmark, 'pointerover');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(hovered('circle.vzf-dot')).toEqual([]);
    point(bookmark, 'pointerout');
  });

  it('explore from here forks a path of the reader’s own, and the story keeps its six beats', async () => {
    await goBeat(2);
    (page.document.querySelector('[data-vzf="story-explore"]') as HTMLElement).click();
    await until('the cockpit', () => page.document.querySelector('[data-vzf="story-page-explore"]') ?? undefined);
    expect(page.document.querySelector('[data-vzf="story-front-path"]')!.textContent).toMatch(/^Your acts land on the path .+, never on the author’s\.$/);
    expect(page.document.querySelectorAll('[data-lens="explore"] rect.vzf-barrect').length).toBe(BARS_PER_BEAT[2]);
    (page.document.querySelector('[data-vzf="story-lens-story"]') as HTMLElement).click();
    await until('the story again', () => page.document.querySelector('[data-vzf="story-stage"]') ?? undefined);
    expect([...page.document.querySelectorAll('.scrolly-beat h2')].map((h) => h.textContent)).toEqual([...BEATS]);
  });
});
