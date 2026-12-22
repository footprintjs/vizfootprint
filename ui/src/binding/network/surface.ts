/**
 * THE POINTER, THE KEYBOARD AND THE WORDS OVER ANY DRAWING OF A NETWORK. It asks the picture what is under a point
 * and where a key goes, and hands over one gesture at a time. It draws nothing and records nothing.
 * The rules are in `./README.md`.
 */
import type { NetworkMark, NetworkPicture, Point } from 'vizfootprint/interaction';
import { pressTracker, type PickMode } from 'vizfootprint/selection';
import type { NetworkAnswer, NetworkGesture } from 'vizfootprint/session';
import type { LocatePort } from '../../contract/locate.js';
import { toHost } from '../../primitives/hostError.js';
import { heldByAnother, startsDrag, takeDrag } from '../../primitives/takeDrag.js';
import type { ContextSink } from '../types.js';
import { networkDescription } from './description.js';
import type { NetworkFrame } from './frame.js';
import { outlineOf } from './outline.js';
import { locateRow, onControl, toPicture, type SurfaceElement } from './place.js';
import { answerWords, markWords, networkNotes, saidName, type NameOf } from './words.js';

/** Experimental. A draw, and how a person works on it. */
export interface NetworkSurfaceFrame extends NetworkFrame {
  /** What a drag does. `nearest`, the default, leaves it to the page. The others draw an area. */
  readonly mode?: PickMode | undefined;
  /** A node's name for a person, from its key. It is spoken, and never reaches the assistant. */
  readonly nameOf?: NameOf | undefined;
  /** All a node says when it is spoken of by itself, from its key: its name and what stands beside it. Absent, its name. */
  readonly wordsOf?: NameOf | undefined;
}

/** Experimental. What the drawing may show and nobody records. */
export interface NetworkSurfaceState {
  /** The mark under the pointer. */
  readonly pointed: NetworkMark | undefined;
  /** The mark the keyboard is on. Only while the element has the focus and keys are in use. */
  readonly focused: NetworkMark | undefined;
  /** The corners of the area being drawn, in the picture's pixels: one closed line, also for a box or a circle. Empty when none is. */
  readonly area: readonly Point[];
}

/** Experimental. */
export interface NetworkSurfaceOptions {
  /** What a screen reader calls the drawing. */
  readonly label: string;
  /**
   * Takes each gesture and the picture it was made on, usually to `bindNetwork`. Return its answer, and what became of
   * it is said: a refusal in the session's words. An error is said too, and handed on as an uncaught one is.
   */
  readonly act: (gesture: NetworkGesture, picture: NetworkPicture) => Promise<NetworkAnswer> | void;
  /** Takes the words for a live region (`role="status"`). */
  readonly say: (words: string) => void;
  /**
   * Where the words for the assistant go, from `bindChartContext`. `undefined` says that no assistant reads this drawing.
   * Bind a new one for each surface: `dispose` ends it.
   */
  readonly sink: ContextSink | undefined;
  /** Called when the pointer, the keyboard or an area moved, so the drawing can show it. */
  readonly onState?: (state: NetworkSurfaceState) => void;
  /** Answer where a node or an edge is on screen, by the text of its key. One port for each layer. */
  readonly locate?: { readonly nodes?: LocatePort; readonly edges?: LocatePort };
}

/** Experimental. */
export interface NetworkSurface {
  /** Call it after each completed draw, or with why there is none: `loading`, a refusal of `networkOf`. */
  show(frame: NetworkSurfaceFrame | { readonly unavailable: string }): void;
  /** Call it when the drawing goes away. It ends the `sink` too. After it, nothing is heard, shown or said. */
  dispose(): void;
}

const HELP = 'Arrow keys move along the edges and between the nodes. Enter selects, Shift and Enter adds, Alt and Enter walks from a node, Delete lets go.';
const NO_AREA: readonly Point[] = [];
const EVERYWHERE = { left: -1e9, top: -1e9, right: 1e9, bottom: 1e9 };
const adds = ({ shiftKey, ctrlKey, metaKey }: MouseEvent | KeyboardEvent) => ((shiftKey || ctrlKey || metaKey) && { add: true as const });
const reachOf = ({ pointerType }: PointerEvent): number => (pointerType === 'touch' ? 14 : 6);

const sameKey = (a: unknown, b: unknown): boolean => (a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : a === b);
/** The same node or edge of one picture. */
export const sameMark = (a: NetworkMark | undefined, b: NetworkMark | undefined): boolean => a === b
  || (!!a && !!b && ('node' in a ? 'node' in b && a.node === b.node : 'edge' in b && a.edge === b.edge));

/** The same node or edge in another picture: by its key, and an edge with none by its ends and its turn among those. */
export function followed(mark: NetworkMark, from: NetworkPicture, to: NetworkPicture): NetworkMark | undefined {
  const keyIn = ({ nodes }: NetworkPicture, node: number) => nodes.find((n) => n.node === node)!.key;
  if ('node' in mark) {
    const key = keyIn(from, mark.node);
    const node = to.nodes.find((n) => sameKey(n.key, key));
    return node && { node: node.node };
  }
  const { key, source, target } = from.edges.find((e) => e.edge === mark.edge)!;
  const between = (picture: NetworkPicture) => picture.edges.filter((e) => sameKey(keyIn(picture, e.source), keyIn(from, source)) && sameKey(keyIn(picture, e.target), keyIn(from, target)));
  const edge = key == null ? between(to)[between(from).findIndex((e) => e.edge === mark.edge)] : to.edges.find((e) => sameKey(e.key, key));
  return edge && { ...mark, edge: edge.edge };
}

/**
 * Experimental. Put it once over the element that holds the drawing: an SVG, a canvas or a box around either.
 *
 * ```ts
 * const surface = networkSurface(svg, { label: 'Recipe', act: (gesture, picture) => act(gesture, picture, cause), say, sink, onState });
 * draw(picture);
 * surface.show({ network, picture, columns });
 * ```
 */
export function networkSurface(element: SurfaceElement, { label, act, say, sink, onState, locate }: NetworkSurfaceOptions): NetworkSurface {
  let frame: NetworkSurfaceFrame | undefined;
  let last: NetworkSurfaceFrame | undefined; // the last picture there was, also while the next one loads
  let press = pressTracker();
  let mark: NetworkMark | undefined; // where the keyboard stands in `last`, kept while the focus is elsewhere
  let pointed: NetworkMark | undefined;
  let area = NO_AREA;
  let byKeys = false;
  let introduced = false;
  let why = 'Nothing is drawn yet.';
  const stop = new AbortController();

  let told: NetworkSurfaceState = { pointed: undefined, focused: undefined, area };
  function tell() {
    const focused = byKeys && frame ? mark : undefined;
    if (sameMark(told.pointed, pointed) && sameMark(told.focused, focused) && told.area === area) return;
    told = { pointed, focused, area };
    onState?.(told);
  }
  const wordsOf = (at: NetworkMark) => markWords(frame!, at, saidName(frame!.nameOf), saidName(frame!.wordsOf ?? frame!.nameOf));

  async function send(gesture: NetworkGesture) {
    const { picture, nameOf } = frame!;
    // a walk is said by the name its node has now
    const node = gesture.kind === 'walk' && 'node' in gesture.mark ? gesture.mark.node : undefined;
    const from = picture.nodes.filter((n) => n.node === node).map(({ key }) => saidName(nameOf)(key))[0];
    let words: string | undefined;
    try {
      const answer = await act(gesture, picture);
      words = answer ? answerWords(gesture, answer, from) : undefined;
    } catch (error) {
      toHost(error);
      words = 'Something went wrong. It is not known whether this step was recorded.';
    }
    if (words && !stop.signal.aborted) say(words);
  }

  /** A new tracker for a new picture: a press on the old one is over. */
  function track(mode: PickMode) {
    press = pressTracker({ mode, plot: EVERYWHERE });
    const { preview } = press;
    preview.subscribe(() => {
      const { path, message } = preview.read();
      area = path.length ? outlineOf(mode, path) : NO_AREA;
      if (message) say(message);
      tell();
    });
    [area, pointed] = [NO_AREA, undefined];
  }

  // ── the pointer ──────────────────────────────────────────────────────────
  const giveUp = () => { if (press.pointerId !== undefined) press.cancel(press.pointerId); };
  const own = { tabindex: element.getAttribute('tabindex'), role: element.getAttribute('role'), 'aria-label': element.getAttribute('aria-label') };
  const ownTouch = element.style.touchAction;

  function down(e: PointerEvent) {
    if (!frame) return;
    byKeys = false;
    // a second finger makes it a pinch, which belongs to the page. The tracker looks for one only while it draws areas
    if (e.pointerType === 'touch' && !e.isPrimary) giveUp();
    else if (!onControl(element, e) && press.down(e.pointerId, toPicture(element, e), {
      held: heldByAnother(element, press.pointerId, e), touch: e.pointerType === 'touch', primary: e.isPrimary, button: e.button, draws: startsDrag(e) && !adds(e),
    }) === 'draw') {
      takeDrag({ pointerId: e.pointerId, currentTarget: element });
      element.setPointerCapture?.(e.pointerId);
      element.focus({ preventScroll: true }); // so Escape is heard
    }
    tell();
  }
  function move(e: PointerEvent) {
    if (!frame) return;
    const at = toPicture(element, e);
    press.move(e.pointerId, at);
    pointed = area !== NO_AREA ? undefined : frame.picture.markAt(at, reachOf(e));
    tell();
  }
  function up(e: PointerEvent) {
    if (!frame || press.pointerId !== e.pointerId) return; // it began elsewhere, or was given up
    const region = press.up(e.pointerId, toPicture(element, e));
    if (region) {
      press.preview.show();
      void send({ kind: 'area', region });
      return;
    }
    const at = press.takeTap();
    if (typeof at !== 'object') return;
    const hit = frame.picture.markAt(at, reachOf(e));
    mark = hit ?? mark;
    void send(hit && e.altKey ? { kind: 'walk', mark: hit } : { kind: 'press', mark: hit, ...adds(e) });
  }
  function leave(e: PointerEvent) {
    // a press let go outside is never heard of, so it ends here. An area is captured, and goes on
    if (area === NO_AREA) press.cancel(e.pointerId);
    pointed = undefined;
    tell();
  }
  function cancel(e: PointerEvent) {
    press.cancel(e.pointerId, e.type === 'lostpointercapture');
    pointed = undefined;
    tell();
  }

  // ── the keyboard ─────────────────────────────────────────────────────────
  function key(e: KeyboardEvent) {
    if (!frame || e.target !== element || e.ctrlKey || e.metaKey || (e.altKey && e.key !== 'Enter')) return;
    const step = frame.picture.next(mark, e.key);
    const enters = e.key === 'Enter' || e.key === ' ', clears = e.key === 'Delete' || e.key === 'Backspace';
    const givesUp = e.key === 'Escape' && area !== NO_AREA;
    // the arrows, Home and End are this drawing's, also where they lead nowhere. Any other key is the page's
    if (!step && !enters && !clears && !givesUp && !/^(Arrow|Home$|End$)/.test(e.key)) return;
    e.preventDefault();
    byKeys = true;
    if (givesUp) {
      giveUp();
      say('Area given up. No change.');
    } else if (enters) {
      if (mark && !e.repeat) void send(e.altKey ? { kind: 'walk', mark } : { kind: 'press', mark, ...adds(e) });
    } else if (clears) {
      if (!e.repeat) void send({ kind: 'clear' });
    } else if (step) {
      mark = step;
      say(wordsOf(step));
    }
    tell();
  }
  /** Say where the keyboard is, and the first time what is drawn and which keys there are. */
  function introduce() {
    mark ??= frame!.picture.next(undefined, 'Home');
    if (!mark) return say(networkNotes(frame!).join(' '));
    say([...(introduced ? [] : [...networkNotes(frame!), HELP]), wordsOf(mark)].join(' '));
    introduced = true;
  }
  function focus() {
    // a press brings the focus too, and is not a key
    if (press.pointerId !== undefined || !element.matches(':focus-visible')) return;
    byKeys = true;
    if (frame) introduce();
    else say(why);
    tell();
  }
  function blur() {
    byKeys = false;
    tell();
  }

  const on = <K extends keyof HTMLElementEventMap>(types: readonly K[], listen: (e: HTMLElementEventMap[K]) => void) => {
    for (const type of types) (element as HTMLElement).addEventListener(type, listen, { signal: stop.signal });
  };
  on(['pointerdown'], down);
  on(['pointermove'], move);
  on(['pointerup'], up);
  on(['pointerleave'], leave);
  on(['pointercancel', 'lostpointercapture'], cancel);
  on(['contextmenu'], giveUp);
  on(['keydown'], key);
  on(['focus'], focus);
  on(['blur'], blur);
  element.setAttribute('tabindex', '0');
  element.setAttribute('role', 'application');
  element.setAttribute('aria-label', label);
  const detach = (['nodes', 'edges'] as const).map((layer) => locate?.[layer]?.attach((question) => locateRow(element, frame, layer, question)));

  return {
    show(next) {
      if (stop.signal.aborted) return;
      const before = frame;
      const words = byKeys && before && mark && wordsOf(mark);
      if ('unavailable' in next) {
        frame = undefined;
        why = next.unavailable;
        track('nearest');
        element.style.touchAction = ownTouch;
        sink?.commit({ kind: 'network', channels: {}, unavailable: next.unavailable });
        if (byKeys) say(why);
        tell();
        return;
      }
      frame = next;
      const { picture, mode = 'nearest' } = next;
      if (picture !== before?.picture || mode !== (before.mode ?? 'nearest')) {
        track(mode);
        element.style.touchAction = mode === 'nearest' ? ownTouch : 'none';
      }
      if (last && mark && picture !== last.picture) mark = followed(mark, last.picture, picture);
      last = next;
      sink?.commit(networkDescription(next));
      // the focus was here before there was anything to be on
      if (byKeys && (!before || (!before.picture.nodes.length && picture.nodes.length))) introduce();
      // what the keyboard is on may have been selected, renamed or taken away
      else if (words) {
        const now = mark ? wordsOf(mark) : 'It is no longer drawn.';
        if (now !== words) say(now);
      }
      tell();
    },
    dispose() {
      if (stop.signal.aborted) return;
      stop.abort();
      sink?.dispose(); // first, so a host that fails below leaves no second claim on this drawing
      for (const [name, value] of Object.entries(own)) if (value === null) element.removeAttribute(name); else element.setAttribute(name, value);
      element.style.touchAction = ownTouch;
      for (const end of detach) end?.();
      track('nearest'); // an area being drawn is over
      byKeys = false;
      tell();
    },
  };
}
