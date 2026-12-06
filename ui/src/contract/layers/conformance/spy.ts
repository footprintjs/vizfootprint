import type { MarkDraw } from '../../markDraw.js';
import { thrownWords } from '../failure.js';
import type { LayerAdapter, LayerContext, LayerMount } from '../types.js';
import { printed, reportOf, type Report } from './values.js';

/** What a spied adapter did inside the frame: its `<g>`, what it reported, and what it touched outside its `<g>`. */
export interface SpyRecord {
  /** The `<g>` the frame handed its `mount`, once it was mounted. */
  g: SVGGElement | null;
  /** Every value it handed `context.report`, read once as it was handed. */
  readonly reports: Report[];
  /** What it wrote to `console.warn` or `console.error` while watched. */
  readonly console: string[];
  /** The writes it made outside its `<g>` while watched, in words. */
  readonly outside: string[];
  /** The listeners it added while watched and has not removed. */
  readonly listeners: Listener[];
  /** What threw where the frame says nothing: its `unmount`, a timer or frame it set (the frame says a throw from any other hook). */
  readonly threw: string[];
  /** Deferred work it asked for that the check does not run, in words: a timer with a string handler. */
  readonly refused: string[];
  /** The timers, intervals and animation frames it set while watched and that have not run yet (`runDue` runs them). */
  readonly pending: Deferred[];
  /** The intervals it set and has not cleared: each runs once at `runDue`, then stands until cleared. */
  readonly intervals: Set<number>;
  /** The deferred work running now, if any: an act made now was set up by it. */
  running: Deferred['what'] | null;
}

export interface Listener {
  readonly target: EventTarget;
  readonly type: string;
  readonly listener: unknown;
  readonly capture: boolean;
}

/** One timer, interval, animation frame or microtask it set while watched: never armed on the page, run by `runDue` instead. */
export interface Deferred {
  readonly id: number;
  readonly what: 'a timer' | 'an interval' | 'an animation frame' | 'a microtask';
  readonly run: () => void;
}

/** A target in words, for a sentence: `<div>`, `the document`, `the window`, `a text node`. */
function nodeWords(target: EventTarget): string {
  if (target instanceof Element) return `<${target.tagName.toLowerCase()}>`;
  if (target instanceof Document) return 'the document';
  return target === globalThis ? 'the window' : 'a text node';
}

/**
 * The listeners still reachable once the frame is gone, in words: one on the
 * window, the document or a node still in the document. A listener on a node
 * the adapter drew is gone with the node.
 */
export function listenersLeft(record: SpyRecord): string[] {
  return record.listeners
    .filter(({ target }) => target === globalThis || (target instanceof Node && target.isConnected))
    .map(({ target, type }) => `a "${type}" listener on ${nodeWords(target)}`);
}

function capturing(options: unknown): boolean {
  return typeof options === 'boolean' ? options : typeof options === 'object' && options !== null && (options as { readonly capture?: unknown }).capture === true;
}

type ListenerDoor = Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;

/**
 * Every listener added or removed through `holder` is recorded, until the
 * returned function puts the two methods back. `self` is the target when the
 * methods are the holder's own (a test DOM's window carries them bound, where a
 * browser's inherits them from `EventTarget.prototype`).
 */
function watchListeners(record: SpyRecord, holder: ListenerDoor, self?: EventTarget): () => void {
  const { addEventListener: add, removeEventListener: remove } = holder;
  holder.addEventListener = function (this: EventTarget, type: string, listener: unknown, options?: unknown) {
    const target = self ?? this;
    record.listeners.push({ target, type, listener, capture: capturing(options) });
    return add.call(target, type, listener as EventListener, options as AddEventListenerOptions);
  } as ListenerDoor['addEventListener'];
  holder.removeEventListener = function (this: EventTarget, type: string, listener: unknown, options?: unknown) {
    const target = self ?? this;
    const at = record.listeners.findIndex((one) => one.target === target && one.type === type && one.listener === listener && one.capture === capturing(options));
    if (at >= 0) record.listeners.splice(at, 1);
    return remove.call(target, type, listener as EventListener, options as EventListenerOptions);
  } as ListenerDoor['removeEventListener'];
  return () => {
    holder.addEventListener = add;
    holder.removeEventListener = remove;
  };
}

/** The page's timer doors, replaced while watched. */
const TIMER_DOORS = ['setTimeout', 'setInterval', 'requestAnimationFrame', 'queueMicrotask', 'clearTimeout', 'clearInterval', 'cancelAnimationFrame'] as const;

/** Ids no page timer hands out, so a clear knows a timer of its own from the page's. */
let nextTimerId = 2 ** 30;

/**
 * Timers, intervals, animation frames and microtasks set while watched are
 * recorded, not armed, until the returned function puts the seven doors back.
 * `runDue` runs them at the end of the phase, whatever their delay, so a
 * deferred act is seen in the phase that set it up. A clear of one of them
 * takes it off; any other clear is the page's. A handler that is not a
 * function (a string of code) is never run, and said (`refused`).
 */
function watchTimers(record: SpyRecord): () => void {
  const page = globalThis as unknown as Record<string, unknown>;
  const kept = TIMER_DOORS.map((door) => [door, Object.getOwnPropertyDescriptor(page, door)] as const);
  const real = Object.fromEntries(kept.map(([door, held]) => [door, held?.value])) as Partial<Record<(typeof TIMER_DOORS)[number], (id: unknown) => void>>;
  const set = (what: Deferred['what']) => (fn: unknown, ...rest: unknown[]) => {
    const id = (nextTimerId += 1);
    if (typeof fn !== 'function') {
      record.refused.push(`it set ${what} with a handler that is not a function (${printed(fn)}) — the check runs only a function, so it was not run`);
      return id;
    }
    const args = what === 'an animation frame' ? [performance.now()] : rest.slice(1);
    record.pending.push({ id, what, run: () => void (fn as (...a: unknown[]) => unknown)(...args) });
    if (what === 'an interval') record.intervals.add(id);
    return id;
  };
  const clear = (fallback: 'clearTimeout' | 'clearInterval' | 'cancelAnimationFrame') => (id: unknown) => {
    const at = record.pending.findIndex((one) => one.id === id);
    if (at >= 0) record.pending.splice(at, 1);
    const interval = record.intervals.delete(id as number);
    // not one of its own: the page's to clear
    if (at < 0 && !interval) real[fallback]?.(id);
  };
  const doors = {
    setTimeout: set('a timer'),
    setInterval: set('an interval'),
    requestAnimationFrame: set('an animation frame'),
    queueMicrotask: set('a microtask'),
    clearTimeout: clear('clearTimeout'),
    clearInterval: clear('clearInterval'),
    cancelAnimationFrame: clear('cancelAnimationFrame'),
  };
  for (const door of TIMER_DOORS) Object.defineProperty(page, door, { value: doors[door], writable: true, configurable: true });
  return () => {
    for (const [door, held] of kept) {
      if (held === undefined) delete page[door];
      else Object.defineProperty(page, door, held);
    }
  };
}

/** The adapter wrapped for the frame, what it did, and the two doors the checker drives it through. */
export interface Spy {
  readonly adapter: LayerAdapter;
  readonly record: SpyRecord;
  /** Runs `call` watched (`watched`): what the adapter does in it is recorded as if in one of its hooks. */
  readonly watch: <T>(call: () => T) => T;
  /** Runs, watched, every timer and frame it set that has not run yet; an interval once. Gives back how many ran. */
  readonly runDue: () => number;
  /** Whether a watched call is running now: an act made now was seen in its phase. */
  readonly watching: () => boolean;
  /** Stops watching the document. */
  readonly stop: () => void;
}

/**
 * THE ADAPTER THE FRAME DRAWS WITH, wrapped: every answer is the adapter's own,
 * passed through untouched, and its `mount`, `update`, `unmount` and
 * `context.report` are watched. The wrapper has a `mount` of its own, so the
 * frame mounts every adapter the same way, into a real `<g>`: a first-party
 * adapter takes the frame's portal, as a consumer's adapter that wraps one
 * does (`../bridge.tsx`).
 *
 * WATCHED means: while the call runs, a write outside the `<g>` (seen by a
 * `MutationObserver` on the document), a line to the console, a listener
 * added or removed anywhere, and a timer, interval, animation frame or microtask set are
 * recorded; everything is put back before it returns, whether the call
 * returned or threw. Calls nest: only the outermost watches.
 */
export function spyOn(adapter: LayerAdapter): Spy {
  const record: SpyRecord = { g: null, reports: [], console: [], outside: [], listeners: [], threw: [], refused: [], pending: [], intervals: new Set(), running: null };
  let observer: MutationObserver | null = null;
  let depth = 0;
  const watch = <T>(call: () => T): T => {
    const seen = observer;
    // not mounted yet (nothing to watch against), or already inside a watched call
    if (depth > 0 || seen === null) return call();
    const g = record.g!;
    seen.takeRecords();
    const { warn, error } = console;
    console.warn = (...args: unknown[]) => void record.console.push(args.map((arg) => (typeof arg === 'string' ? arg : printed(arg))).join(' '));
    console.error = console.warn;
    // the prototype every node inherits from, and the window where it carries its own (a test DOM's)
    const restore = [EventTarget.prototype, globalThis as unknown as EventTarget]
      .filter((holder) => Object.hasOwn(holder, 'addEventListener'))
      .map((holder) => watchListeners(record, holder, holder === EventTarget.prototype ? undefined : holder));
    restore.push(watchTimers(record));
    depth += 1;
    try {
      return call();
    } finally {
      depth -= 1;
      for (const put of restore) put();
      console.warn = warn;
      console.error = error;
      for (const change of seen.takeRecords()) {
        if (!g.contains(change.target)) record.outside.push(change.type === 'attributes' ? `the attribute "${String(change.attributeName)}" of ${nodeWords(change.target)}` : `the content of ${nodeWords(change.target)}`);
      }
    }
  };
  const runDue = (): number => {
    const due = record.pending.splice(0);
    for (const task of due) {
      record.running = task.what;
      try {
        watch(task.run);
      } catch (thrown) {
        record.threw.push(`${task.what} it set threw ${thrownWords(thrown)}`);
      } finally {
        record.running = null;
      }
    }
    return due.length;
  };
  const spied: LayerAdapter = {
    kind: adapter.kind,
    check: (spec) => adapter.check(spec),
    facts: (spec, rows, encodings) => adapter.facts(spec, rows, encodings),
    describe: (spec, rows, encodings) => adapter.describe(spec, rows, encodings),
    ...(adapter.seriesKey === undefined ? {} : { seriesKey: (spec: unknown, draw: Parameters<NonNullable<LayerAdapter['seriesKey']>>[1]) => adapter.seriesKey!(spec, draw) }),
    mount(g, draw, spec, context) {
      record.g = g;
      observer ??= new MutationObserver(() => {});
      observer.observe(g.ownerDocument, { subtree: true, childList: true, attributes: true, characterData: true });
      const reporting: LayerContext = Object.assign(Object.create(context) as LayerContext, {
        report: (warnings: readonly string[]) => {
          record.reports.push(reportOf(warnings));
          context.report(warnings);
        },
      });
      const layer: LayerMount = watch(() => adapter.mount(g, draw, spec, reporting));
      return {
        update: (next: MarkDraw) => watch(() => layer.update(next)),
        unmount: () => {
          try {
            watch(() => layer.unmount());
          } catch (thrown) {
            // the frame contains it, and says nothing: the layer is already gone from the picture
            record.threw.push(`the ${adapter.kind} adapter's unmount threw ${thrownWords(thrown)}`);
            throw thrown;
          }
        },
      };
    },
  };
  return { adapter: spied, record, watch, runDue, watching: () => depth > 0, stop: () => observer?.disconnect() };
}
