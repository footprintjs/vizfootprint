import type { MarkDraw } from '../../markDraw.js';
import type { LayerAdapter, LayerContext, LayerMount } from '../types.js';

/** What a spied adapter did inside the frame: its `<g>`, what it reported, and what it touched outside its `<g>`. */
export interface SpyRecord {
  /** The `<g>` the frame handed its `mount`, once it was mounted. */
  g: SVGGElement | null;
  /** Every value it handed `context.report`, as handed. */
  readonly reports: unknown[];
  /** What it wrote to `console.warn` or `console.error` during a hook. */
  readonly console: string[];
  /** The writes it made outside its `<g>` during a hook, in words. */
  readonly outside: string[];
  /** The listeners it added during a hook and has not removed. */
  readonly listeners: Listener[];
}

export interface Listener {
  readonly target: EventTarget;
  readonly type: string;
  readonly listener: unknown;
  readonly capture: boolean;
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

/**
 * ONE HOOK CALL, WATCHED: while it runs, a write outside the `<g>` (seen by a
 * `MutationObserver` on the document), a line to the console and a listener
 * added or removed anywhere are recorded; everything is put back before it
 * returns, whether the hook returned or threw.
 */
function watched<T>(record: SpyRecord, observer: MutationObserver, call: () => T): T {
  const g = record.g!;
  observer.takeRecords();
  const { warn, error } = console;
  console.warn = (...args: unknown[]) => void record.console.push(args.map(String).join(' '));
  console.error = console.warn;
  // the prototype every node inherits from, and the window where it carries its own (a test DOM's)
  const restore = [EventTarget.prototype, globalThis as unknown as EventTarget]
    .filter((holder) => Object.hasOwn(holder, 'addEventListener'))
    .map((holder) => watchListeners(record, holder, holder === EventTarget.prototype ? undefined : holder));
  try {
    return call();
  } finally {
    for (const put of restore) put();
    console.warn = warn;
    console.error = error;
    for (const change of observer.takeRecords()) {
      if (!g.contains(change.target)) record.outside.push(change.type === 'attributes' ? `the attribute "${String(change.attributeName)}" of ${nodeWords(change.target)}` : `the content of ${nodeWords(change.target)}`);
    }
  }
}

/**
 * THE ADAPTER THE FRAME DRAWS WITH, wrapped: every answer is the adapter's own,
 * passed through untouched, and its `mount`, `update`, `unmount` and
 * `context.report` are watched (`watched`). The wrapper has a `mount` of its
 * own, so the frame mounts every adapter the same way, into a real `<g>`: a
 * first-party adapter takes the frame's portal, as a consumer's adapter that
 * wraps one does (`../bridge.tsx`).
 */
export function spyOn(adapter: LayerAdapter): { readonly adapter: LayerAdapter; readonly record: SpyRecord } {
  const record: SpyRecord = { g: null, reports: [], console: [], outside: [], listeners: [] };
  const spied: LayerAdapter = {
    kind: adapter.kind,
    check: (spec) => adapter.check(spec),
    facts: (spec, rows, encodings) => adapter.facts(spec, rows, encodings),
    describe: (spec, rows, encodings) => adapter.describe(spec, rows, encodings),
    ...(adapter.seriesKey === undefined ? {} : { seriesKey: (spec: unknown, draw: Parameters<NonNullable<LayerAdapter['seriesKey']>>[1]) => adapter.seriesKey!(spec, draw) }),
    mount(g, draw, spec, context) {
      record.g = g;
      const observer = new MutationObserver(() => {});
      observer.observe(g.ownerDocument, { subtree: true, childList: true, attributes: true, characterData: true });
      const reporting: LayerContext = Object.assign(Object.create(context) as LayerContext, {
        report: (warnings: readonly string[]) => {
          record.reports.push(warnings);
          context.report(warnings);
        },
      });
      let layer: LayerMount;
      try {
        layer = watched(record, observer, () => adapter.mount(g, draw, spec, reporting));
      } catch (thrown) {
        // the frame says the throw; nothing is left watching the document
        observer.disconnect();
        throw thrown;
      }
      return {
        update: (next: MarkDraw) => watched(record, observer, () => layer.update(next)),
        unmount: () => {
          try {
            watched(record, observer, () => layer.unmount());
          } finally {
            observer.disconnect();
          }
        },
      };
    },
  };
  return { adapter: spied, record };
}
