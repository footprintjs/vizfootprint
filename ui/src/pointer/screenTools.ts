/**
 * A host connects the charts it wants to share. One read gives the caller
 * small, disposable addresses for the marks on that screen. A point has no
 * dispatch path. Both tools use the public tool-port shape.
 */
import type { VizToolsPort, VizToolResult } from 'vizfootprint/agent';
import { vizScreenToolsMenu } from './screenMenu.js';
import { narrow, parsePage } from './screenPages.js';
import { type BarScreen, type MarkScreen } from '../contract/locate.js';
import { fail, project, text, type Page } from './screenProjection.js';
export { MAX_BYTES } from './screenProjection.js';
import { screenId } from './screenId.js';
import { dwell, pointReceipt } from './screenPair.js';
import { screenRegistry } from './screenRegistry.js';
import { screenCue } from './screenCue.js';
import type { ScreenChart } from './screenFields.js';
import { inspect, type ScreenReadiness } from './screenBindings.js';

/** A host can link other views after a confirmed point. No DOM reference or row key is passed. */
export interface ShownMark {
  readonly viewId: string;
  readonly field: string;
  readonly label: string;
  readonly measure: number;
  readonly unit: string;
}

export interface ScreenToolsOptions {
  /** Each entry opts one chart into the read. Only title and unit are public metadata by default. */
  readonly charts: readonly ScreenChart[];
  /** Observe confirmed landings locally. This hook grants no selection or filter action. */
  readonly onShown?: (mark: ShownMark) => void;
  /** Current viewer, data and history revision. Return null while sharing is unavailable. Never sent to the model. */
  readonly revision: () => string | null;
  /** Offer bounded reads of one named chart by ordinal, offset and limit. */
  readonly pages?: boolean;
  /** Allow one optional secondMark on the same snapshot for a two-mark comparison. */
  readonly pairedPoints?: boolean;
  /** Glide to the mark before highlighting it. Defaults to an immediate ring. Respects reduced motion. */
  readonly glide?: boolean;
  /** Leave the assistant arrow on the verified mark until the ring clears, even without motion. */
  readonly showCursor?: boolean;
  /** Host cancellation for a point, sampled once per request. */
  readonly signal?: () => AbortSignal | undefined;
}

export interface VizScreenTools extends VizToolsPort {
  /** Read mount status without issuing point IDs. A lost grant retires the picture. */
  usable(options?: { readonly detailed?: boolean }): readonly { readonly viewId: string; readonly state: ScreenReadiness }[];
  /** Subscribe to committed readiness changes. Re-read usable() after notification. */
  subscribe(listener: () => void): () => void;
  /** Stop or restart measurement sharing for one chart without changing its address. */
  suspend(viewId: string): boolean;
  resume(viewId: string): boolean;
  /** Replace a retired renderer at the same declared address. Pass the result to its successor. */
  rebind(viewId: string): BarScreen & MarkScreen;
  /** A new preparation retires the visible cue. Delay speculative preparation while this is true. */
  cueShowing(): boolean;
  /** Pass this stable binding to one VizBar's screen prop. */
  bar(viewId: string): BarScreen;
  /** A native chart or host renderer that supplies committed mark elements. */
  marks(viewId: string): MarkScreen;
  /** Retire all issued IDs and any visible or pending cue, preserving mounts. */
  reset(): void;
  /** Drop the current snapshot and clear the cue when the viewer leaves. */
  dispose(): void;
}

/** A tool call cannot supply a selector, field, value or property reader. */
function parseScreenCall(name: string, args: unknown, pages: boolean, paired: boolean) {
  if (typeof args !== 'object' || args === null || Array.isArray(args)) return;
  const proto = Object.getPrototypeOf(args);
  if (proto !== Object.prototype && proto !== null) return;
  const keys = Reflect.ownKeys(args);
  const count = keys.length;
  if (name === 'chart_context' && count === 0) return { read: true } as const;
  if (name === 'chart_context' && pages) {
    const page = parsePage(args, keys);
    return page && { read: true, page } as const;
  }
  if (name !== 'point_at_mark' || (count !== 2 && !(paired && count === 3))) return;
  const mark: unknown = Object.getOwnPropertyDescriptor(args, 'mark')?.value;
  const snapshot: unknown = Object.getOwnPropertyDescriptor(args, 'snapshot')?.value;
  if (!text(snapshot) || !text(mark)) return;
  if (count === 2) return { read: false, snapshot, mark } as const;
  const secondMark: unknown = Object.getOwnPropertyDescriptor(args, 'secondMark')?.value;
  if (text(secondMark)) return { read: false, snapshot, mark, secondMark } as const;
}

interface Snapshot {
  readonly token: string;
  readonly revision: string;
  readonly json: string;
  readonly identity: (Element | string)[];
  readonly page?: Page;
  /** Present only while the guided point owns this snapshot. */
  inFlight?: () => boolean;
  dwelling?: boolean;
}

type Picture = ReturnType<typeof project>;
function sameMarks(saved: Snapshot, picture: Extract<Picture, { ok: true }>) {
  return picture.identity.length === saved.identity.length && picture.identity.every((value, i) => value === saved.identity[i]);
}

function matches(saved: Snapshot, picture: Picture): picture is Extract<Picture, { ok: true }> {
  return picture.ok && picture.json === saved.json && sameMarks(saved, picture);
}

/** One port per viewer. The pointer is lazy and has no session, history or model dependency. */
export function createVizScreenTools(options: ScreenToolsOptions): VizScreenTools {
  return createScreenPort(options);
}

/** The turn coordinator also checks the issued picture before accepting an answer. */
export function createScreenPort(
  { charts, revision, pages = false, pairedPoints = false, glide = false, showCursor = false, signal, onShown }: ScreenToolsOptions,
  remember?: (chart: string, current: () => boolean, picture: Extract<Picture, { ok: true }>) => void,
  allowEmpty = false,
): VizScreenTools {
  let held: Snapshot | undefined;
  let closed = false;
  let busy = false;
  const cue = screenCue(showCursor);
  let generation = 0;
  function changed() {
    // VizBar publishes every committed render. Keep an in-flight glide only
    // if the same picture can supply a fresh locator for its original SVG.
    if (held?.inFlight?.()) return;
    generation++;
    cue.clear();
  }
  function reset() {
    held = undefined;
    changed();
  }
  const registry = screenRegistry(charts, pages, allowEmpty, {
    reset, changed, status: () => port.usable({ detailed: true }),
  });
  const { bindings, screenFor, setSuspended, enabled } = registry;

  function read(page?: Page): VizToolResult {
    const prior = held;
    reset();
    const version = generation;
    const grant = revision();
    if (!text(grant)) return fail('unavailable');
    if (page?.after && (prior?.token !== page.after || prior.revision !== grant || prior.page?.chart !== page.chart))
      return fail('refresh_context');
    const token = screenId();
    const current = () => grant === revision() && version === generation;
    const result = project(bindings, token, page, current);
    if (!current()) return fail('unavailable');
    if (!result.ok) return pages && result.reason === 'context_too_large' ? narrow(bindings, page) : result;
    if (page?.after && !sameMarks(prior!, result)) return fail('refresh_context');
    held = { token, revision: grant, json: result.json, identity: result.identity, page };
    // A new point token retires the previous token. It does not retire the
    // evidence the model has already seen. Each page binds the whole chart.
    const saved = held;
    const mounted = registry.version;
    remember?.(page?.chart ?? '*', () => {
      try {
        const version = generation;
        const valid = () => mounted === registry.version && grant === revision() && version === generation;
        return matches(saved, project(bindings, token, page, valid)) && valid();
      } catch {
        return false;
      }
    }, result);
    return result.answer;
  }

  async function point(snapshot: string, mark: string, secondMark?: string): Promise<VizToolResult> {
    const { ids, points, pair, refuse, success } = pointReceipt(mark, secondMark);
    if (mark === secondMark) return refuse('bad_arguments');
    const version = generation;
    const saved = held;
    if (!saved || saved.token !== snapshot) return refuse('refresh_context');
    // A new read may replace this picture during a glide. Only its own call can retire it.
    const stale = (reason = 'refresh_context') => {
      if (held === saved) reset();
      return refuse(reason);
    };
    try {
      const stop = signal?.();
      if (stop?.aborted) return refuse('stopped');
      const current = () => revision() === saved.revision && version === generation;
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
        // Recheck both targets as part of the whole picture, including
        // changes without a render. A refused check cannot be revived.
        const fresh = () => {
          if (!pair && !glide && 'locate' in frame) return current();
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
        if (glide || pair) saved.inFlight = fresh;
        points[index]!.display = 'unconfirmed';
        const cueResult = cue.show(() => frame, bar.label, bar.measure, bar.unit, fresh, glide, stop);
        const display = typeof cueResult === 'string' ? cueResult : await cueResult;
        if (held !== saved || !fresh()) return stale();
        if (display !== 'shown') return refuse(display);
        if (!cue.showing()) return refuse('stopped');
        points[index]!.display = 'shown';
        if (onShown) {
          const { viewId, field, label, measure, unit } = bar;
          onShown({ viewId, field, label, measure, unit });
          if (held !== saved || !fresh()) return stale();
        }
        if (pair) {
          // Hold each verified ring before the next gesture or the host's reply
          // can change the layout. A newer read owns its own cue.
          const active = () => cue.visible() && !stop?.aborted;
          saved.dwelling = true;
          await dwell(() => held === saved && active() && fresh());
          if (held !== saved || !fresh()) return stale();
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
  }

  const port: VizScreenTools = {
    subscribe: registry.subscribe,
    suspend: id => setSuspended(id, true),
    resume: id => setSuspended(id, false),
    reset,
    cueShowing: () => (held?.inFlight !== undefined && !held.dwelling) || cue.showing(),
    usable(options) {
      if (closed) return [];
      const before = generation;
      const unavailable = () => {
        // A reentrant replacement owns its own picture.
        if (generation === before) reset();
        return [];
      };
      try {
        const grant = revision();
        if (held && held.revision !== grant) return unavailable();
        if (!text(grant)) return [];
        const status = [];
        for (const binding of bindings.values()) {
          const state: ScreenReadiness = binding.suspended ? 'suspended'
            : options?.detailed && !binding.handed ? 'unhanded' : inspect(binding);
          status.push({ viewId: binding.viewId, state });
          if (grant !== revision() || before !== generation) return unavailable();
        }
        return status;
      } catch {
        return unavailable();
      }
    },
    rebind: registry.rebind,
    tools: () => enabled() ? vizScreenToolsMenu({ pages, pairedPoints }) : [],
    bar: screenFor,
    marks: screenFor,
    async call(name, args = {}) {
      if (closed) return fail('closed');
      if (!enabled()) return fail('unavailable');
      if (busy || (name === 'point_at_mark' && held?.inFlight)) return fail('busy');
      busy = true;
      try {
        cue.clear();
        const request = parseScreenCall(name, args, pages, pairedPoints === true);
        if (!request) return fail('bad_arguments');
        return request.read ? read(request.page) : point(request.snapshot, request.mark, request.secondMark);
      } catch {
        reset();
        return fail('unavailable');
      } finally {
        busy = false;
      }
    },
    dispose() {
      closed = true;
      reset();
      registry.dispose();
    },
  };
  return port;
}
