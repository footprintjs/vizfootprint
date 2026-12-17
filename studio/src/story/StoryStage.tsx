/**
 * THE STAGE — a story's bookmarks as a scroll lens over ONE live session.
 *
 * `toStory` hands you a post whose figures are HTML strings; StoryDeck puts
 * those in a scaled canvas and the reader looks at a picture. This mounts the
 * REAL dashboard there instead — one session, the host's own charts bound to
 * it — and moves the session as the reader scrolls. A beat is a position on the
 * spine; when the active beat changes the stage seeks there.
 *
 * It is the JOIN, and the only place the two meet. StoryDeck (the scroll lens)
 * and vizfootprint (the session) never import each other: they meet through
 * StoryDeck's framework-neutral `StoryFigure`. The session
 * side is `sessionAsStoryFigure` (`./sessionAsStoryFigure.ts`) — the stage's
 * clock, its laws written there: `seek` is the only door, the session judges
 * and the figure carries the answer, only the latest move speaks. This file
 * adds what is React: the charts, drawn ONCE into the element the lens mounts
 * the figure into (a portal, so they keep the host's context), the strip
 * under them, and — for a beat whose words cite anything — those words in the
 * flow, each cited phrase a control (`./StoryWords.tsx`), drawn into an element
 * its section's body carries, through a portal too. The notes told at a beat are
 * drawn the same way when any of them cites anything (`./StoryNotes.tsx`), into
 * an element after the section's steps, where the Markdown would print them.
 *
 * **The stage is read-only.** A reader's gesture on the figure must land no
 * commit. Every pointer and activation event is swallowed in the CAPTURE
 * phase, before the chart under it ever sees one, so the guarantee is in the
 * code rather than in a stylesheet a host can override. The cockpit's present
 * mode does NOT give this — it is CSS `pointer-events` plus a click/key pause,
 * which a pointer-driven brush can outrun — so this guard may not be
 * "simplified" away in favour of it. Hover is left alone on purpose: the
 * library does not record transient state, so a crosshair costs the trace
 * nothing. So is a press on a control the library marks as a disclosure
 * (`data-vzf-disclosure`, a chart's warning badge): it shows or hides words
 * the page already holds and records nothing.
 */
import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { JSX, KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ScrollyView, assemblePost } from '#viz-storydeck';
import type { Section } from 'storydeck';
import { useLinkedPhrases, type PhraseLinking } from 'vizfootprint/ui';
import { firstBeatIndexes, sectionIndexOf, storyBody, storyDroppedNote } from 'vizfootprint/ui/story';
import type { StoryBookmark, StoryPost, StoryRef, StoryRefAt, StorySection } from 'vizfootprint/ui/story';
import { useIsomorphicLayoutEffect } from '../useIsomorphicLayoutEffect.js';
import { StoryCite } from './cite.js';
import { StoryWords } from './StoryWords.js';
import { StoryNotes, notesCite } from './StoryNotes.js';
import { sessionAsStoryFigure } from './sessionAsStoryFigure.js';
import type { StoryStageSession } from './sessionAsStoryFigure.js';
import type { StoryFigureBeat } from 'storydeck';

/** Enter and Space are the only keys that ACT; Tab, the arrows and Escape must keep working or the stage is a keyboard trap. */
const ACTIVATION_KEYS = new Set([' ', 'Enter']);

/**
 * A control the library marks as a DISCLOSURE (`data-vzf-disclosure`: a chart's warning badge) only
 * shows or hides words the page already holds — it records nothing, like a hover — so the read-only
 * guard lets a press on it through. What it passes is what a control DOES, as the library marks it,
 * never a class name.
 */
const DISCLOSURE = '[data-vzf-disclosure]';
const disclosure = (target: EventTarget): boolean => target instanceof Element && target.closest(DISCLOSURE) !== null;

/** How long each intermediate commit is held while a forward step replays. */
const DEFAULT_DWELL_MS = 420;

export type { StoryStageSession };

/** A section's key as an attribute value (escaped: a post is data). */
const attr = (key: string): string => key.replace(/[&<>"']/g, (ch) => `&#${String(ch.charCodeAt(0))};`);
/** The element a drawn section's words go into, ahead of its steps, named by the section's key. */
const wordsSlot = (key: string): string => `<div class="vzf-story-words" data-vzf="story-words" data-section="${attr(key)}"></div>`;
/** The element a section's drawn notes go into, after its steps, named by the section's key. */
const notesSlot = (key: string): string => `<div class="vzf-story-notes" data-vzf="story-notes" data-section="${attr(key)}"></div>`;

export interface StoryStageProps {
  /** The story to tell — `toStory(state)`'s answer, plain data. */
  readonly post: StoryPost;
  /** The session it is told over. */
  readonly session: StoryStageSession;
  /**
   * The dashboard's real charts, bound to that session. Rendered ONCE and left
   * mounted for the whole scroll — the beats move the session under them, and a
   * chart that remounted every beat would lose its scales and flash.
   */
  readonly children: ReactNode;
  /** The dwell between the intermediate commits of a forward step, in ms (default 420). `0` lands on the beat with no replay. */
  readonly dwellMs?: number;
  /**
   * A DOOR on every beat — the host's own way out of the story at that moment
   * ("explore from here"), drawn in the strip under the figure.
   *
   * It sits OUTSIDE the read-only guard on purpose, and the two are not in
   * tension: the guard swallows gestures on the CHARTS, because a brush there
   * would author the story a reader came to read. A door is not a gesture on
   * the charts — it is the reader saying they would like to stop reading, and
   * where that leads is the host's to decide. A beat whose bookmark this story
   * does not carry gets no door rather than a broken one.
   */
  readonly beatDoor?: (bookmark: StoryBookmark) => ReactNode;
  /** What the stage says when a story has no beats yet: no bookmark and no note on its lineage. */
  readonly emptyNote?: ReactNode;
  /**
   * Link the citations — in the beat's words and in the strip — to the
   * charts, both ways (`vizfootprint/ui` · `usePhraseLinking`, over the same
   * dashboard hover the charts are drawn under): pointing at or focusing one
   * lights its rows (a saved selection's, or the rows the selection in force at
   * a cited step picks), and one is marked when the charts point at any of its
   * rows. Hover is not a gesture the read-only guard swallows — it records
   * nothing. Absent = they are names, words and seeks only.
   */
  readonly linking?: PhraseLinking;
  readonly className?: string;
}

export function StoryStage({ post, session, children, dwellMs = DEFAULT_DWELL_MS, beatDoor, emptyNote, linking, className }: StoryStageProps): JSX.Element {
  // The sections whose words cite anything: the stage draws those words itself, each cited phrase the
  // control its ref is (`./StoryWords.tsx`), so they are left out of the Markdown the lens prints.
  const drawn = useMemo(() => new Set(post.sections.filter((s) => s.refs !== undefined || s.dropped !== undefined).map((s) => s.key)), [post]);
  // the same for the notes a section tells: when any of them cites anything, the stage draws them all, in order
  const notesDrawn = useMemo(() => new Set(post.bookmarks.filter((b) => notesCite(b.notes)).map((b) => b.key)), [post]);
  // The assembled post: StoryDeck turns the body Markdown into per-section prose and joins the
  // slides by key. Rebuilt only when the post itself changes — a 1 Hz poll re-renders the host,
  // and re-rendering Markdown every second would be a new story every second.
  const assembled = useMemo(
    () => assemblePost({ meta: post.meta, sections: post.sections, bodyMd: drawn.size + notesDrawn.size === 0 ? post.bodyMd : storyBody(post.bookmarks, drawn, notesDrawn), deckSlides: post.deckSlides }),
    [post, drawn, notesDrawn],
  );
  const firstBeats = useMemo(() => firstBeatIndexes(assembled.sections.map((s) => s.steps.length)), [assembled]);
  const root = useRef<HTMLDivElement | null>(null);
  /** The element the lens mounted the figure into — where the charts are drawn, once. */
  const [host, setHost] = useState<HTMLElement | null>(null);
  // ONE figure for the stage's life: a re-render retells it (the latest post and dwell) and it reads
  // the LATEST session through `current`, so a host that hands over a new session object (a poll that
  // rebuilds its view) moves the same figure rather than remounting the charts and losing the replay.
  const current = useRef(session);
  current.current = session;
  const figure = useMemo(
    () =>
      sessionAsStoryFigure(
        { getState: () => current.current.getState(), seek: (commitId) => current.current.seek(commitId) },
        (el) => {
          setHost(el);
          return () => setHost(null);
        },
        { post, firstBeats, dwellMs },
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the telling is retold below on every render
    [],
  );
  figure.retell({ post, firstBeats, dwellMs });
  // The figure stays on its initial beat-free snapshot until the lens mounts.
  const now = useSyncExternalStore(figure.subscribe, figure.now, figure.now);

  /** Put the reader's narrative on a beat, so the words follow the figure the citation just moved. */
  const scrollToBeat = useCallback((beatIndex: number): void => {
    const el = root.current?.querySelector(`.scrolly-beat[data-beat="${beatIndex}"]`);
    /* v8 ignore next -- the stage is mounted (the click came from inside it) and the beat exists (it was landed); this is the arm neither can produce */
    if (el === null || el === undefined) return;
    // jsdom has no scroller, and neither has a page that has not laid out yet — the seek still happened
    if (typeof el.scrollIntoView === 'function') el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, []);

  /** A citation was clicked: go to the moment it names, and take the narrative with you. */
  const goToRef = useCallback(
    (ref: StoryRef, at: StoryRefAt): void => {
      const beat = figure.goToRef(ref, at);
      if (beat !== undefined) scrollToBeat(beat);
    },
    [figure, scrollToBeat],
  );

  // every section carries the SAME figure, so the lens mounts it once for the whole scroll; a section whose
  // words the stage draws carries, ahead of its steps, the element they are drawn into — and one whose notes
  // it draws, after them, the element those go into
  const sections: Section[] = useMemo(
    () =>
      assembled.sections.map((section) => {
        const words = drawn.has(section.key);
        const notes = notesDrawn.has(section.key);
        return { ...section, figure, ...(words || notes ? { body: (words ? wordsSlot(section.key) : '') + section.body + (notes ? notesSlot(section.key) : '') } : {}) };
      }),
    [assembled, figure, drawn, notesDrawn],
  );
  // where each drawn section's words and notes go: found once the lens has put the sections on the page
  const [wordHosts, setWordHosts] = useState<ReadonlyMap<string, HTMLElement>>(() => new Map());
  const [noteHosts, setNoteHosts] = useState<ReadonlyMap<string, HTMLElement>>(() => new Map());
  useIsomorphicLayoutEffect(() => {
    const hosts = (kind: string): Map<string, HTMLElement> => new Map([...root.current!.querySelectorAll<HTMLElement>(`[data-vzf="${kind}"]`)].map((el) => [el.dataset['section']!, el])); // both arms render the root
    const same = (found: ReadonlyMap<string, HTMLElement>) => (was: ReadonlyMap<string, HTMLElement>) => (was.size === found.size && [...found].every(([key, el]) => was.get(key) === el) ? was : found);
    setWordHosts(same(hosts('story-words')));
    setNoteHosts(same(hosts('story-notes')));
  }, [sections]);

  if (sections.length === 0) {
    return (
      <div className={`vzf vzf-story-stage${className ? ' ' + className : ''}`} data-vzf="story-stage" ref={root}>
        <p className="vzf-story-empty" role="status">
          {emptyNote ?? 'No bookmarks or notes on this lineage yet — a story is the moments a person named or noted, so there is nothing to scroll through.'}
        </p>
      </div>
    );
  }
  const index = now.beat === null ? -1 : sectionIndexOf(post, now.beat.sectionKey);
  const bookmark = post.bookmarks[index];
  return (
    <div className={`vzf vzf-story-stage${className ? ' ' + className : ''}`} data-vzf="story-stage" ref={root}>
      <ScrollyView sections={sections} />
      {[...wordHosts].map(([key, el]) => {
        const at = sectionIndexOf(post, key);
        const words = post.bookmarks[at];
        const told = post.sections[at];
        /* v8 ignore next -- a host exists only for a section this post tells, with the bookmark it was built from */
        if (words === undefined || told === undefined) return null;
        return createPortal(<StoryWords bookmark={words} section={told} onGoToRef={goToRef} linking={linking} active={now.beat?.sectionKey === key} />, el, key);
      })}
      {[...noteHosts].map(([key, el]) => {
        const notes = post.bookmarks[sectionIndexOf(post, key)]?.notes;
        /* v8 ignore next -- a host exists only for a section this post tells, with the notes it was built with */
        if (notes === undefined) return null;
        return createPortal(<StoryNotes notes={notes} onGoToRef={goToRef} linking={linking} active={now.beat?.sectionKey === key} />, el, `notes:${key}`);
      })}
      {host === null
        ? null
        : createPortal(
            <StageBeat
              beat={now.beat}
              section={post.sections[index]}
              door={beatDoor === undefined || bookmark === undefined ? null : beatDoor(bookmark)}
              said={now.said}
              onGoToRef={goToRef}
              linking={linking}
            >
              {children}
            </StageBeat>,
            host,
          )}
    </div>
  );
}

interface StageBeatProps {
  /** The beat the lens last asked the figure for — null in the moment between the mount and the first seek. */
  readonly beat: StoryFigureBeat | null;
  /** That beat's section, or undefined when there is no beat yet (or the post does not tell it). */
  readonly section: StorySection | undefined;
  /** The host's way out of the story at this beat, already drawn — `null` when there is none. */
  readonly door: ReactNode;
  /** The figure's answer to the latest citation the reader clicked — `null` when it landed or none was clicked. */
  readonly said: string | null;
  readonly onGoToRef: (ref: StoryRef, at: StoryRefAt) => void;
  readonly linking: PhraseLinking | undefined;
  readonly children: ReactNode;
}

/**
 * What the lens's element holds: the charts, inside the read-only guard, and
 * the strip under them. Drawn into ONE element for the whole scroll, so the
 * charts stay mounted while the beat changes under them.
 *
 * Under the charts goes the CITATION STRIP, and never the words themselves.
 * The scroll lens's own logic is that the prose lives in the flow and the
 * figure stays pinned, so the sentence belongs in the flow, once. What belongs
 * under the figure is what that sentence RESTS ON: each citation numbered and
 * named, each one an anchor that moves the story — and, in the same strip, what
 * the words cited and this story could not show. That is the honesty made
 * visible, and it costs the reader no repetition. A beat that cites nothing
 * shows nothing. (What a BEAT's seek answered is the lens's to print, under
 * all of this: the figure hands it back as the seek's answer.)
 */
function StageBeat({ beat, section, door, said, onGoToRef, linking, children }: StageBeatProps): JSX.Element {
  // the strip is one text, drawn for the life of the stage: one hover voice for its citations. It shows the
  // active beat's section, so each citation is known as a phrase OF THAT SECTION (`<section>:<n>`): when
  // another section becomes the active beat its phrases are no longer drawn, which lets a pin on one go and
  // forgets the pointer and focus the voice held for it (the hover owner's undraw rule) — while the button
  // element stays (React's key is the place), so focus does not drop to the page
  const linked = useLinkedPhrases(linking);
  const sectionKey = beat?.sectionKey;
  const pause = (e: ReactPointerEvent | ReactMouseEvent): void => {
    if (disclosure(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
  };
  const pauseKey = (e: ReactKeyboardEvent): void => {
    if (!ACTIVATION_KEYS.has(e.key)) return; // Tab / Shift+Tab / Escape / the arrows are never an act
    if (disclosure(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
  };
  const cites = section?.refs ?? [];
  const dropped = storyDroppedNote(section?.dropped);
  const strip = [cites.length > 0, dropped !== undefined, said !== null, door !== null].some(Boolean);
  return (
    <figure className="vzf-story-figure" data-vzf="story-figure" data-beat={beat?.index}>
      <div
        className="vzf-story-charts"
        data-vzf="story-charts"
        data-readonly="true"
        onPointerDownCapture={pause}
        onMouseDownCapture={pause}
        onClickCapture={pause}
        onKeyDownCapture={pauseKey}
      >
        {children}
      </div>
      {strip ? (
        <figcaption className="vzf-story-caption" data-vzf="story-caption">
          {cites.length > 0 ? (
            <span className="vzf-story-cites" data-vzf="story-cites">
              <span className="vzf-story-cites-lead">this beat cites:</span>
              {cites.map((cite, i) => (
                <StoryCite key={i} n={i + 1} cite={cite} onGoToRef={onGoToRef} linked={linked(`${String(sectionKey)}:${String(i)}`, cite)} />
              ))}
            </span>
          ) : null}
          {dropped === undefined ? null : (
            <span className="vzf-story-dropped" title="citations these words made that this story could not show — carried on the post, never faked">
              {dropped}
            </span>
          )}
          {said === null ? null : (
            <span className="vzf-story-refusal" role="status">
              {said}
            </span>
          )}
          {door === null ? null : (
            <span className="vzf-story-door" data-vzf="story-door">
              {door}
            </span>
          )}
        </figcaption>
      ) : null}
    </figure>
  );
}
