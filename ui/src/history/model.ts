/**
 * THE TIME-TRAVEL MODEL — everything the time-travel bar shows, derived once.
 *
 * Data logic only: no React, no styling, no words. `timeTravelModel` reads the
 * commits, the cursor, the head and the bookmarks, and answers every question
 * the bar asks: which bars are on the rail, which one is the cursor, where a
 * step lands, which bookmark is current. A component draws the answer and
 * derives nothing. A consumer who wants a different bar keeps this file and
 * replaces the component.
 *
 * The step rules and the bookmark rules are not restated here. They live in
 * `vizfootprint/session` and `presentBookmark.ts`; this file composes them.
 */
import { visibleSteps } from './visibleSteps.js';
import type { Actor, BookmarkView, CommitView, SessionViewState } from '../adapter/types.js';
import { branchPathOf as pathToRoot, stepBackTarget, stepForwardTarget } from 'vizfootprint/session';
import { bookmarkTarget, currentBookmarkIndex, orderedBookmarks } from './presentBookmark.js';

/** What the model is derived from. All of it is on `SessionViewState`. */
export interface TimeTravelInput {
  readonly commits: readonly CommitView[];
  /** Hide rail steps only, without rewriting the path, cursor, or named bookmark tour. */
  readonly skip?: (commit: CommitView) => boolean;
  readonly cursor: string | null;
  readonly head: string | null;
  readonly bookmarks?: readonly BookmarkView[];
  /** How many named paths the story has. */
  readonly pathCount?: number;
  /** The name of the HEAD's path, when the host knows it. Never shown over another lane's bars. */
  readonly pathName?: string;
}

/**
 * Who wrote a step, as far as the record says. `person` is a `user` cause,
 * `agent` an agent's, `system` the system's. `unknown` is any other value the
 * record carries (a wire that sent none, or a word this version does not
 * know): it is never drawn or said as a person.
 */
export type StepWriter = 'person' | 'agent' | 'system' | 'unknown';

/** The writer a commit's actor names: one rule, read by the rail and anything that draws a step. */
export function stepWriter(actor: unknown): StepWriter {
  return actor === 'user' ? 'person' : actor === 'agent' ? 'agent' : actor === 'system' ? 'system' : 'unknown';
}

/** One commit on the rail. */
export interface RailBar {
  readonly id: string;
  /**
   * Where going to this step lands when that is not the step itself: the last note, caption or bookmark written at it
   * that the rail leaves out. They stay with the step, also when the next act starts a new path. Absent: `id`.
   */
  readonly target?: string;
  readonly label: string;
  readonly actor: Actor;
  /** Who wrote this step ({@link stepWriter} of `actor`). */
  readonly writer: StepWriter;
  readonly intent?: string;
  /** The cursor stands here. */
  readonly cursor: boolean;
  /** This is the tip of the head's lineage: "now". */
  readonly head: boolean;
  /** After the cursor on this lineage: the future one is looking back from. */
  readonly ahead: boolean;
  /** A bookmark's commit. */
  readonly bookmarked: boolean;
  /** The names of the bookmarks on this commit, in the order they were given; empty when none. */
  readonly bookmarkNames: readonly string[];
  /** Where this bar stands on the rail, counted from 1. */
  readonly position: number;
  /** How many bars the rail draws. */
  readonly of: number;
}

/** What the rail is showing — the inputs of the sentence beside the bars (`railScope`). */
export interface RailCoverage {
  /** Bars on the rail: the lineage it drew. */
  readonly shown: number;
  /** Steps in the whole story, every path counted. */
  readonly total: number;
  readonly pathCount: number;
  /** Present only when it names THESE bars. */
  readonly pathName?: string;
  /** The rail is drawing a lane the head is not on: "now" is elsewhere. */
  readonly offLane: boolean;
  /**
   * The cursor names a commit that is not in the log the model was given, so
   * no bar can carry it. The rail then draws the head's lineage and says so.
   */
  readonly cursorMissing: boolean;
  /** Omitted on a full rail. Count of hidden steps on this path. */
  readonly hidden?: number;
}

/** Explore mode: every commit of one lineage. */
export interface ExploreModel {
  /** The lineage the CURSOR stands on, root first. The head's lineage when the cursor is on it or there is no cursor. */
  readonly bars: readonly RailBar[];
  /** Number of visible steps before a hidden cursor no bar owns: a step that changed something, or words before the first bar. */
  readonly cursorGap?: number;
  /**
   * The cursor is on a bar and before words written at that step (a link or a bookmark can name the step itself): the
   * charts show the step, and an act here would leave the words on the old path. Going to the bar's `target` lands after them.
   */
  readonly wordsAhead?: true;
  /**
   * The ONE bar the keyboard enters the rail on: the cursor's when it is on the
   * rail, else the head's, else the last bar; null for an empty rail. A rail is
   * one stop in the tab order, however many bars it draws.
   */
  readonly stop: string | null;
  /** The cursor's place on the rail, counted from 1; null when the cursor is on no bar. */
  readonly at: number | null;
  /**
   * How many steps the cursor stands behind now (the head) on this rail: 0 at
   * now, also when the rail leaves that step out. Null when it cannot be counted
   * here: the cursor or the head is on no bar of this rail (another lane, a
   * cursor not in the log, no head), or only words are between them (`wordsAhead`).
   */
  readonly behind: number | null;
  /** Where a step back lands, or null when there is nowhere to go. */
  readonly back: string | null;
  /** Where a step forward lands, or null. */
  readonly forward: string | null;
  readonly coverage: RailCoverage;
}

/** One bookmark in present mode. */
export interface PresentStop {
  /** The commit a seek to this bookmark lands on (`bookmarkTarget`). */
  readonly target: string;
  /** The bookmark's own commit: a stable key, and what the bar prints. */
  readonly commitId: string | null;
  readonly label: string;
  readonly current: boolean;
  /** Where this bookmark stands in the tour, counted from 1. */
  readonly position: number;
  /** How many bookmarks the tour has. */
  readonly of: number;
}

/** Present mode: the bookmarks of the presented lineage, in story order. */
export interface PresentModel {
  readonly stops: readonly PresentStop[];
  /** The current stop's index, or -1 when there are no stops. */
  readonly index: number;
  /**
   * False when the cursor stands on no bookmark and has none behind it (or
   * there is no cursor). The FIRST stop is then the current one — it is not
   * computed to be the nearest — and the bar marks the reading as not exact.
   */
  readonly exact: boolean;
  readonly previous: string | null;
  readonly next: string | null;
  /**
   * Bookmarks that name a commit but are not on the presented lineage: they
   * belong to another path's tour. With no stops, this says whether to name a
   * bookmark first or to switch paths.
   */
  readonly elsewhere: number;
}

export interface TimeTravelModel {
  readonly cursor: string | null;
  /** The label of the step in view; absent when there is no cursor or the commit is not in the log the model was given. */
  readonly cursorLabel?: string;
  readonly explore: ExploreModel;
  readonly present: PresentModel;
  /** A name to offer for the next bookmark. */
  readonly suggestedBookmarkName: string;
}

function exploreModel(input: TimeTravelInput, bookmarks: readonly BookmarkView[]): ExploreModel {
  const { commits, cursor, head } = input;
  const headLineage = pathToRoot(commits, head);
  // The rail draws the lineage the CURSOR stands on. Normally that is the head's;
  // when the cursor has travelled onto another lane, following it keeps the
  // cursor's bar on the rail, and `coverage.offLane` says "now" is elsewhere.
  // A cursor that names no commit in this log has no lineage to follow. The
  // rail used to draw NO bars for it and say "no commits yet" over a log that
  // had some; it draws the head's lineage now and `cursorMissing` says why no
  // bar is marked.
  // an empty id is no cursor, as the step rules and the bookmark rules already read it
  const cursorMissing = cursor !== null && cursor !== '' && !commits.some((c) => c.id === cursor);
  const onHeadLineage = cursor === null || cursor === '' || cursorMissing || headLineage.some((c) => c.id === cursor);
  const path = onHeadLineage ? headLineage : pathToRoot(commits, cursor);
  const rail = visibleSteps(path, cursor, input.skip);
  const { steps, gap } = rail;
  // the bar a step is told on, or -1 when it is on none
  const placeOf = (id: string | null): number => (id === null ? -1 : rail.barOf.get(id) ?? -1);
  const cursorAt = placeOf(cursor);
  // a flag stands on the moment its bookmark NAMES (`bookmarkTarget`), the one resolver every bookmark anchor uses
  const flags = new Map<number, string[]>();
  for (const b of bookmarks) {
    const at = placeOf(bookmarkTarget(b));
    if (at >= 0) flags.set(at, [...(flags.get(at) ?? []), b.label]);
  }
  const headAt = placeOf(head);
  const onlyWordsBehind = rail.wordsAhead && cursorAt === headAt;
  return {
    ...(gap !== undefined && { cursorGap: gap }),
    ...(rail.wordsAhead && { wordsAhead: true as const }),
    bars: steps.map(({ step: c, target }, i) => ({
      id: c.id,
      ...(target !== c.id && { target }),
      label: c.label,
      actor: c.actor,
      writer: stepWriter(c.actor),
      ...(c.intent !== undefined && c.intent !== '' ? { intent: c.intent } : {}),
      cursor: i === cursorAt,
      head: i === headAt,
      // -1 = the cursor is on no bar of this lineage, so nothing here is ahead of it
      ahead: gap !== undefined ? i >= gap : cursorAt >= 0 && i > cursorAt,
      bookmarked: flags.has(i),
      bookmarkNames: flags.get(i) ?? [],
      position: i + 1,
      of: steps.length,
    })),
    stop: steps.at(cursorAt >= 0 ? cursorAt : headAt)?.step.id ?? null, // with neither on a bar, the last one
    at: cursorAt >= 0 ? cursorAt + 1 : null,
    // a hidden step that is now itself has nothing behind it: no bar is needed to count that
    behind: cursorAt >= 0 && headAt >= cursorAt && !onlyWordsBehind ? headAt - cursorAt : gap !== undefined && cursor === head ? 0 : null,
    back: input.skip ? rail.back : stepBackTarget(commits, cursor),
    forward: input.skip ? rail.forward : stepForwardTarget(commits, cursor, head),
    coverage: {
      shown: steps.length,
      ...(input.skip && { hidden: rail.hidden }),
      total: commits.length,
      pathCount: input.pathCount ?? 0,
      ...(onHeadLineage && input.pathName !== undefined ? { pathName: input.pathName } : {}),
      offLane: !onHeadLineage,
      cursorMissing,
    },
  };
}

function presentModel(input: TimeTravelInput, bookmarks: readonly BookmarkView[]): PresentModel {
  const { commits, cursor, head } = input;
  // the presented lineage ends at the HEAD: bookmarks ahead of the cursor are what "next" walks to
  const tip = head ?? cursor;
  const ordered = orderedBookmarks(bookmarks, commits, tip);
  // a bookmark that names a commit and is not in this tour is on another path's
  const named = bookmarks.filter((b) => commits.some((c) => c.id === bookmarkTarget(b))).length;
  const elsewhere = Math.max(0, named - ordered.length);
  if (ordered.length === 0) return { stops: [], index: -1, exact: false, previous: null, next: null, elsewhere };
  const found = currentBookmarkIndex(bookmarks, commits, cursor, tip);
  const index = found < 0 ? 0 : found;
  // `orderedBookmarks` keeps only bookmarks that name a commit, so a target is always a string here
  const stops = ordered.map((b, i) => ({ target: bookmarkTarget(b) as string, commitId: b.commitId, label: b.label, current: i === index, position: i + 1, of: ordered.length }));
  return {
    stops,
    index,
    exact: found >= 0,
    previous: index > 0 ? stops[index - 1]!.target : null,
    next: index < stops.length - 1 ? stops[index + 1]!.target : null,
    elsewhere,
  };
}

/** Derive everything the time-travel bar shows. Pure: the same input gives an equal model. */
export function timeTravelModel(input: TimeTravelInput): TimeTravelModel {
  const bookmarks = input.bookmarks ?? [];
  const explore = exploreModel(input, bookmarks);
  const cursorLabel = (explore.at === null ? input.commits.find((c) => c.id === input.cursor) : explore.bars[explore.at - 1])?.label;
  return {
    cursor: input.cursor,
    ...(cursorLabel !== undefined ? { cursorLabel } : {}),
    explore,
    present: presentModel(input, bookmarks),
    suggestedBookmarkName: `bookmark-${bookmarks.length + 1}`,
  };
}

/** The model of one session state. Pure; `useTimeTravel` is this plus the actions. */
export function timeTravelOf(state: SessionViewState, { skip }: Pick<TimeTravelInput, 'skip'> = {}): TimeTravelModel {
  return timeTravelModel({
    commits: state.commits, skip,
    cursor: state.cursor,
    head: state.head,
    bookmarks: state.bookmarks,
    pathCount: state.branches.length,
    // the name belongs to the path the story is ON; detached (null) has none to print
    ...(state.paths.current !== null ? { pathName: state.paths.current } : {}),
  });
}
