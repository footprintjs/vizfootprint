/**
 * THE DRAW OF ONE CHART'S MARKS. A chart hands it the plan for its marks
 * (`SlicePlan`) and the picture those marks belong to; it answers how many
 * slices are in the picture now. A plan in one pass is whole from its first
 * render. A sliced plan starts with its first batch of slices and adds the
 * rest a batch or two a frame, as a `draw` job on the frame scheduler, each
 * batch its own commit (`SlicePlan.batches`).
 *
 * ITS LAWS (`useMarkDraw.test.tsx`, one case per row of its table):
 *   - a new picture (other data, encoding or size) starts a new draw in the
 *     very render that brings it, so no mark of the old picture is drawn
 *     under the new one; the old draw's job is cancelled through its owner
 *     signal;
 *   - it is `whole` only in the commit that holds its last batch, never
 *     before;
 *   - a draw that fails, or is cancelled by anyone but its own chart, stops
 *     where it is and says so (`DrawEnd`), and the sentence stays until a
 *     draw of this chart finishes. Nothing is retried and nothing falls back
 *     to one pass;
 *   - with no browser (a server render, and the first render over server
 *     markup) there are no frames to spread a draw over, so the marks are
 *     drawn whole.
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { thrownWords } from '../../contract/layers/failure.js';
import { announce } from '../../primitives/announce.js';
import { sharedScheduler, type DrawScheduler } from './drawScheduler.js';
import { marksIn, nextBatch, type SlicePlan, type SliceRule } from './slices.js';
import { finishedWords, startedWords, stoppedWords, type DrawStop, type MarkNoun } from './words.js';

/** How a chart's marks are drawn when there are many (`VizScatterProps.draw`, `VizLineProps.draw`). Every part has a default. */
export interface MarkDrawOptions {
  /** How the marks are cut into slices, and from how many. Default: `evenSlices()`. */
  readonly slices?: SliceRule;
  /** The scheduler the slices run on. Default: the page's one frame scheduler, loaded on first need (`sharedScheduler`). */
  readonly scheduler?: () => DrawScheduler | Promise<DrawScheduler>;
  /** The clock the scheduler's deadlines are read on. Default: `performance.now`, the frame scheduler's own. */
  readonly now?: () => number;
}

/** `whole`: every mark is in the picture. `drawing`: more slices are coming. `failed` / `cancelled`: the draw stopped short and no more are coming. */
export type DrawStatus = 'whole' | 'drawing' | DrawStop;

export interface MarkDraw {
  /** The plan's slices in the picture, counted from its first. */
  readonly slices: number;
  /** The marks those slices hold. */
  readonly marks: number;
  /** Every mark of the plan. */
  readonly total: number;
  readonly status: DrawStatus;
}

/** The sentence of a draw that stopped short, kept by the chart from before its layout (the sentence takes room like any warning). */
export interface DrawEnd {
  readonly words: string | undefined;
  readonly say: (words: string | undefined) => void;
}

/** Call it before the chart decides its notes; hand it to `useMarkDraw` once the picture is known. */
export function useDrawEnd(): DrawEnd {
  const [words, say] = useState<string | undefined>(undefined);
  return useMemo(() => ({ words, say }), [words]);
}

interface State {
  readonly picture: unknown;
  readonly plan: SlicePlan | null;
  readonly slices: number;
  readonly status: DrawStatus;
}

/** Charts that have drawn in slices on this page, counted so each one's jobs carry its own name in the scheduler's log. */
let charts = 0;

const subscribe = (): (() => void) => () => {};
const inBrowser = (): boolean => true;
const onServer = (): boolean => false;

/** Where a draw of this picture starts: whole in one pass or with no browser, else with its first batch of slices. */
function begin(picture: unknown, plan: SlicePlan | null, browser: boolean): State {
  if (plan === null) return { picture, plan, slices: 0, status: 'whole' };
  const slices = plan.sliced && browser ? nextBatch(plan, 0) : plan.slices.length;
  return { picture, plan, slices, status: slices >= plan.slices.length ? 'whole' : 'drawing' };
}

export interface MarkDrawSetting extends MarkDrawOptions {
  /** What the marks are called in the draw's sentences. Default: points. */
  readonly noun?: MarkNoun;
  /** The chart's own element: a chart inside an inert picture (a thumbnail) says its progress in the picture only. */
  readonly scope?: RefObject<Element | null>;
}

/**
 * @param plan    the marks' slices, or `null` when the chart draws no marks (it refused its size)
 * @param picture what the marks belong to: a value that changes exactly when the marks must be drawn again
 */
export function useMarkDraw(plan: SlicePlan | null, picture: unknown, end: DrawEnd, setting: MarkDrawSetting = {}): MarkDraw {
  const browser = useSyncExternalStore(subscribe, inBrowser, onServer);
  // this chart's name for its draw jobs (not `useId`: an id taken here would renumber every id the chart's children take)
  const name = useRef<string | undefined>(undefined);
  const [held, setHeld] = useState<State>(() => begin(picture, plan, browser));
  let state = held;
  if (state.picture !== picture || state.plan !== plan) {
    // a new picture: its draw starts in this render, so the old picture's later slices are never drawn under it
    state = begin(picture, plan, browser);
    setHeld(state);
  }
  // a whole picture has nothing left to confess: the sentence of an earlier draw that stopped short goes with it
  if (plan !== null && state.status === 'whole' && end.words !== undefined) end.say(undefined);
  const live = useRef(state);
  live.current = state;
  const set = useRef(setting);
  set.current = setting;
  const said = useRef(end);
  said.current = end;

  useEffect(() => {
    const start = live.current;
    if (start.status !== 'drawing') return;
    // `drawing` is only ever a state of a plan
    const drawn = start.plan!;
    const total = drawn.slices.length;
    const owner = new AbortController();
    const key = (name.current ??= `marks of chart ${String(++charts)}`);
    const now = set.current.now ?? ((): number => performance.now());
    const mine = (s: State): boolean => s.picture === picture && s.plan === drawn && s.status === 'drawing';
    const stop = (how: DrawStop, why: string): void => {
      // a draw its own chart ended (a newer picture, an unmount) has nobody left to tell
      if (owner.signal.aborted || !mine(live.current)) return;
      said.current.say(stoppedWords(how, marksIn(drawn, live.current.slices), drawn.marks, why, set.current.noun));
      setHeld({ ...live.current, status: how });
    };
    /** One step of the job: batches of slices, each its own commit, until the deadline leaves no room for another. */
    const step = (deadline: number): number => {
      let cost = 0;
      for (;;) {
        const before = now();
        const had = live.current.slices;
        flushSync(() => {
          setHeld((s) => {
            if (!mine(s)) return s;
            const slices = nextBatch(drawn, s.slices);
            return { ...s, slices, status: slices >= total ? 'whole' : 'drawing' };
          });
          if (nextBatch(drawn, had) >= total) said.current.say(undefined);
        });
        const has = live.current.slices;
        if (has >= total) return 1;
        const after = now();
        cost = Math.max(cost, after - before);
        // nothing moved (the chart is no longer this draw's), or the next slice would pass the deadline
        if (has === had || after + cost > deadline) return has / total;
      }
    };
    void Promise.resolve()
      .then(() => (set.current.scheduler ?? sharedScheduler)())
      .then((scheduler) => (owner.signal.aborted ? undefined : scheduler.startJob(owner.signal, step, { priority: 'draw', key }).ended))
      .then(
        (ended) => {
          if (ended !== undefined && ended.outcome !== 'done') stop(ended.outcome, ended.words);
        },
        (thrown: unknown) => stop('failed', `the frame scheduler could not be started (${thrownWords(thrown)})`),
      );
    return () => owner.abort();
    // the draw belongs to its picture and plan; the setting is read when it starts
  }, [picture, plan]);

  const draw: MarkDraw = {
    slices: state.slices,
    marks: plan === null ? 0 : marksIn(plan, state.slices),
    total: plan === null ? 0 : plan.marks,
    status: state.status,
  };

  // said once to a screen reader, at the start and at the end: every slice would be noise
  const before = useRef<DrawStatus>('whole');
  useEffect(() => {
    const was = before.current;
    before.current = draw.status;
    // a chart that draws no marks (it was refused) has finished nothing: its refusal is what it says
    if (was === draw.status || plan === null || set.current.scope?.current?.closest('[inert]') != null) return;
    if (draw.status === 'drawing') announce(startedWords(draw.total, set.current.noun));
    else if (draw.status === 'whole') announce(finishedWords(draw.total, set.current.noun));
    // a draw stops in the same update that keeps its sentence (`stop`), so the sentence is there
    else announce(said.current.words!);
  });
  return draw;
}
