/**
 * OPEN THE BUILT FILE IN A DOM — the page's own script, run from the page's own
 * bytes, with no server and no network.
 *
 * jsdom stands in for the browser (the real-Chromium smoke files cannot run in
 * every sandbox), so the few things it lacks are handed over from Node, each in
 * the page's own realm where a realm matters:
 *   - the compression and stream classes the payload codec reads through;
 *   - `structuredClone`, as a JSON round trip made with the WINDOW's JSON, so a
 *     restored record is a plain object of the page's realm (Node's clone would
 *     hand back objects whose prototype the page does not know);
 *   - an `IntersectionObserver` this fixture drives (storydeck's scroll signal),
 *     a silent `ResizeObserver`, and a box size for every element, because jsdom
 *     lays nothing out and a chart drawn into a 0 × 0 box draws nothing.
 *
 * Test-only: nothing here is shipped or bundled.
 */
import { JSDOM, VirtualConsole } from 'jsdom';

/** What the fixture's observer was asked to watch, and the callback that tells the page a beat was scrolled to. */
export interface DrivenObserver {
  readonly els: Element[];
  readonly cb: (entries: { isIntersecting: boolean; target: Element }[]) => void;
}

export interface OpenedPage {
  readonly window: JSDOM['window'];
  readonly document: Document;
  /** Every element the page asked to scroll into view, in order. */
  readonly scrolledTo: Element[];
  /** Anything the page wrote to its console as an error, and any error it threw. */
  readonly errors: string[];
  /** The scroll lens's observer, once the story is on screen. */
  observer(): DrivenObserver;
  close(): void;
}

/** One box size for every element: big enough that each chart draws its marks. */
const BOX = { width: 400, height: 220 };

export function openPage(html: string): OpenedPage {
  const errors: string[] = [];
  const scrolledTo: Element[] = [];
  const observers: DrivenObserver[] = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('error', (...args: unknown[]) => errors.push(args.map(String).join(' ')));
  virtualConsole.on('jsdomError', (error: Error) => errors.push(error.message));
  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    url: 'file:///story/index.html',
    virtualConsole,
    beforeParse(window) {
      const w = window as unknown as Record<string, unknown>;
      for (const name of ['CompressionStream', 'DecompressionStream', 'ReadableStream', 'WritableStream', 'TransformStream', 'Uint8Array', 'TextDecoder', 'TextEncoder'] as const) w[name] = (globalThis as Record<string, unknown>)[name];
      w['structuredClone'] = (value: unknown) => (value === undefined ? undefined : window.JSON.parse(window.JSON.stringify(value)));
      w['IntersectionObserver'] = class {
        readonly els: Element[] = [];
        constructor(readonly cb: DrivenObserver['cb']) {
          observers.push(this);
        }
        observe(el: Element): void {
          this.els.push(el);
        }
        unobserve(): void {}
        disconnect(): void {}
      };
      w['ResizeObserver'] = class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      };
      Object.defineProperty(window.HTMLElement.prototype, 'offsetWidth', { get: () => BOX.width });
      Object.defineProperty(window.HTMLElement.prototype, 'offsetHeight', { get: () => BOX.height });
      window.Element.prototype.scrollIntoView = function (this: Element) {
        scrolledTo.push(this);
      };
    },
  });
  return {
    window: dom.window,
    document: dom.window.document,
    scrolledTo,
    errors,
    observer: () => {
      const last = observers[observers.length - 1];
      if (last === undefined) throw new Error('the scroll lens has not observed any beat yet');
      return last;
    },
    close: () => dom.window.close(),
  };
}

/** Wait until `ready()` answers something other than `undefined`, or fail naming what was awaited. */
export async function until<T>(what: string, ready: () => T | undefined, timeoutMs = 15_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const answer = ready();
    if (answer !== undefined) return answer;
    if (Date.now() > deadline) throw new Error(`waited ${String(timeoutMs)} ms for ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}
