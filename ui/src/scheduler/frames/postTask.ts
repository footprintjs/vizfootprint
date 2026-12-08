import type { FrameSource } from '../types.js';
import { defaultClock, hostObject, missing, once, type ClockOption } from './host.js';

/** The priorities the browser's task scheduler knows. */
export type TaskPriority = 'user-blocking' | 'user-visible' | 'background';

const TASK_PRIORITIES: readonly TaskPriority[] = ['user-blocking', 'user-visible', 'background'];

export interface PostTaskOptions extends ClockOption {
  /** The browser task priority a slice is posted at. Default `user-visible`, the browser's own default. */
  readonly priority?: TaskPriority;
}

type PostTask = (callback: () => void, options: { priority: TaskPriority; signal: AbortSignal }) => Promise<unknown>;

/**
 * A slice per browser task, through the Prioritized Task Scheduling API
 * (`scheduler.postTask`, cancelled by its signal). Where the host has only
 * `scheduler.yield`, a slice is the continuation it resumes; a cancelled one
 * still resumes, and runs nothing. It sets no deadline of its own
 * (`Infinity`); the budget decides.
 */
export function postTask(options: PostTaskOptions = {}): FrameSource {
  const scheduler = hostObject('scheduler');
  const post = scheduler?.['postTask'];
  const resume = scheduler?.['yield'];
  const Controller = (globalThis as { AbortController?: unknown }).AbortController;
  const priority = options.priority ?? 'user-visible';
  if (!TASK_PRIORITIES.includes(priority)) throw new RangeError(`a task priority is one of ${TASK_PRIORITIES.join(', ')}; it was ${String(priority)}.`);
  const now = options.now ?? defaultClock();
  if (typeof post === 'function' && typeof Controller === 'function') {
    return Object.freeze({
      name: 'postTask',
      now,
      request(run: (deadline: number) => void, fail?: (reason: unknown) => void) {
        const controller = new (Controller as typeof AbortController)();
        const turn = once(() => controller.abort());
        (post as PostTask).call(scheduler, () => {
          if (turn.ran()) run(Infinity);
        }, { priority, signal: controller.signal }).then(undefined, (reason: unknown) => {
          // the browser rejects a task its signal aborted: that is the cancel, and is not news
          if (controller.signal.aborted) return;
          // any other rejection is the slice lost: the scheduler is told; with no one to tell, it is left loud
          if (fail === undefined) throw reason;
          fail(reason);
        });
        return turn.cancel;
      },
    });
  }
  if (typeof resume === 'function') {
    return Object.freeze({
      name: 'postTask',
      now,
      request(run: (deadline: number) => void) {
        const turn = once(() => undefined);
        void (resume as () => Promise<void>).call(scheduler).then(() => {
          if (turn.ran()) run(Infinity);
        });
        return turn.cancel;
      },
    });
  }
  throw missing('postTask', 'scheduler.postTask (with AbortController) or scheduler.yield', 'animationFrame() or timer()');
}
