/**
 * THE SCHEDULER A SLICED DRAW RUNS ON, AND HOW IT IS LOADED. The frame
 * scheduler (`../../scheduler`) is its own entry point so that a page whose
 * charts are small never loads it: nothing here imports it statically. The
 * first chart with a big draw asks `sharedScheduler()`, which loads it with a
 * dynamic `import()` and keeps ONE scheduler for the page, so every chart's
 * draw waits its turn behind the same hover and selection jobs.
 */

/** How a job ended, as the frame scheduler says it (`JobEnd`). */
export interface DrawJobEnd {
  readonly outcome: 'done' | 'cancelled' | 'failed';
  /** The end in words. */
  readonly words: string;
}

/**
 * PORT: WHAT A DRAW NEEDS OF A SCHEDULER — the frame scheduler's `startJob`,
 * spelled here so this folder holds no static import of it. A host may hand a
 * chart its own (`MarkDrawOptions.scheduler`), such as one on another frame
 * source; `drawScheduler.test.ts` checks the frame scheduler fits this shape.
 */
export interface DrawScheduler {
  startJob(owner: AbortSignal, step: (deadline: number) => number, options: { readonly priority: 'draw'; readonly key?: string }): { readonly ended: Promise<DrawJobEnd> };
}

let shared: Promise<DrawScheduler> | undefined;

/** The page's one scheduler for chart draws: loaded on first need, then kept. A load that fails is not kept, so the next draw asks again. */
export function sharedScheduler(): Promise<DrawScheduler> {
  shared ??= import('../../scheduler/index.js').then(
    ({ createScheduler }): DrawScheduler => createScheduler(),
    (thrown: unknown) => {
      shared = undefined;
      throw thrown;
    },
  );
  return shared;
}

/** Whether the page's scheduler has been asked for: a page of small charts never has. */
export function schedulerAsked(): boolean {
  return shared !== undefined;
}
