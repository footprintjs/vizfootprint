import type { VizToolResult } from 'vizfootprint/agent';
import type { screenCue } from './screenCue.js';
import { matches, project, type Binding, type Snapshot } from './screenProjection.js';
import { dwell, pointReceipt } from './screenPair.js';

/** A host can link other views after a confirmed point. No DOM reference or row key is passed. */
export interface ShownMark {
  readonly viewId: string;
  readonly field: string;
  readonly label: string;
  readonly measure: number;
  readonly unit: string;
}

export interface ScreenGestureOptions {
  /** Hold a single verified mark before returning the answer. Comparisons always hold both. */
  readonly pointBeforeAnswer?: boolean;
  /** Observe each landing locally. Await the final receipt before claiming success. This hook grants no selection or filter action. */
  readonly onShown?: (mark: ShownMark) => void;
  /** Glide to the mark before highlighting it. Defaults to an immediate ring. Respects reduced motion. */
  readonly glide?: boolean;
  /** Host cancellation for a point, sampled once per request. */
  readonly signal?: () => AbortSignal | undefined;
}

interface Screen {
  readonly bindings: Map<string, Binding>;
  readonly cue: ReturnType<typeof screenCue>;
  reset(): void;
  revision(): string | null;
  snapshot(): Snapshot | undefined;
  generation(): number;
}

/** Each gesture belongs to one issued picture. A replacement owns its own cue. */
export function createScreenGesture(
  { signal, onShown, glide = false, pointBeforeAnswer }: ScreenGestureOptions,
  screen: Screen,
) {
  const { bindings, cue, reset, revision, generation } = screen;
  return async function point(snapshot: string, mark: string, secondMark?: string): Promise<VizToolResult> {
    const { ids, points, pair, refuse, success } = pointReceipt(mark, secondMark);
    if (mark === secondMark) return refuse('bad_arguments');
    const waitForAnswer = pair || pointBeforeAnswer === true;
    const version = generation();
    const saved = screen.snapshot();
    if (!saved || saved.token !== snapshot) return refuse('refresh_context');
    // A new read may replace this picture during a glide. Only its own call can retire it.
    const stale = (reason = 'refresh_context') => {
      if (screen.snapshot() === saved) reset();
      return refuse(reason);
    };
    try {
      const stop = signal?.();
      if (stop?.aborted) return refuse('stopped');
      const current = () => revision() === saved.revision && version === generation();
      if (!current()) return stale();
      const now = project(bindings, snapshot, saved.page, current);
      if (!matches(saved, now)) return stale();
      if (ids.some(id => !now.targets.has(id))) return refuse('unknown_mark');
      if (!current()) return stale();
      let picture = now;
      let valid = true;
      for (const [index, id] of ids.entries()) {
        const bar = picture.targets.get(id)!;
        let frame = bar.frame;
        // Recheck each target as part of the whole picture, including
        // changes without a render. A refused check cannot be revived.
        const fresh = () => {
          if (!waitForAnswer && !glide && 'locate' in frame) return current();
          if (!valid) return false;
          valid = false;
          try {
            if (!current()) return false;
            const next = project(bindings, snapshot, saved.page, current);
            if (!matches(saved, next) || !current()) return false;
            picture = next;
            frame = picture.targets.get(id)!.frame;
            if (saved.dwelling && cue.visible() && (!cue.aligned() || !current())) return false;
            valid = true;
            return true;
          } catch {
            return false;
          }
        };
        if (glide || waitForAnswer) saved.inFlight = fresh;
        points[index]!.display = 'unconfirmed';
        const cueResult = cue.show(() => frame, bar.label, bar.measure, bar.unit, fresh, glide, stop);
        const display = typeof cueResult === 'string' ? cueResult : await cueResult;
        if (screen.snapshot() !== saved || !fresh()) return stale();
        if (display !== 'shown') return refuse(display);
        if (!cue.showing()) return refuse('stopped');
        points[index]!.display = 'shown';
        if (onShown) {
          const { viewId, field, label, measure, unit } = bar;
          onShown({ viewId, field, label, measure, unit });
          if (screen.snapshot() !== saved || !fresh()) return stale();
        }
        if (waitForAnswer) {
          // Hold each verified ring before the next gesture or the host's reply
          // can change the layout. A newer read owns its own cue.
          const active = () => cue.visible() && !stop?.aborted;
          saved.dwelling = true;
          await dwell(() => screen.snapshot() === saved && active() && fresh());
          if (screen.snapshot() !== saved || !fresh()) return stale();
          const complete = active();
          cue.clear();
          saved.dwelling = false;
          if (!complete) return refuse('stopped');
        }
      }
      return success();
    } catch {
      return stale('unavailable');
    } finally {
      saved.inFlight = undefined;
      saved.dwelling = false;
    }
  };
}
