/**
 * WHERE IS A PLACEMENT ON THE PAGE? The one DOM-reading file of the pointer's
 * order: a chart's place is asked of its locate port, a control's is its own
 * box, and either counts only where a press would reach it (`seenAt`). No
 * place is guessed: an element that is not there, a port that answers no
 * place, or a place that cannot be seen is said in a sentence.
 */
import { available, type ScreenBox, type ScreenPoint } from '../contract/locate.js';
import { seenAt } from '../onScreen/index.js';
import type { Placement, PointerTarget, Spot, Where } from './types.js';
import { said, type Unseen } from './words.js';

/** What the pointer reads from the page it shows on: a document, or the element a host's view is mounted in. */
export type PageRoot = Pick<ParentNode, 'querySelector'> & Partial<Pick<ParentNode, 'querySelectorAll'>>;

/** Every element a target names: a chart's is one, a control may be on the page several times. */
function elementsOf(page: PageRoot, target: PointerTarget): readonly Element[] {
  if (target.on === 'element' && page.querySelectorAll !== undefined) return Array.from(page.querySelectorAll(target.selector));
  const one = page.querySelector(target.on === 'chart' ? target.element : target.selector);
  return one === null ? [] : [one];
}

/** Whether a control can be pressed at all: not `disabled`, and neither it nor what holds it says `aria-disabled`. */
const isOn = (element: Element): boolean => !element.matches(':disabled') && element.closest('[aria-disabled="true"]') === null;

/**
 * Of the elements a target names, the ones worth asking. A page may hold one control several times and show one
 * of them (a closed menu keeps a copy, slid off the page or folded to nothing; so does another width's layout),
 * so each copy that is drawn is asked. Where none is drawn it is the first, and the reason said is its own.
 */
function worthAsking(elements: readonly Element[]): readonly Element[] {
  const drawn = elements.filter(available);
  return drawn.length > 0 ? drawn : elements.slice(0, 1);
}

/** The first of them with a place, or why the first has none. */
function firstFound(elements: readonly Element[], spotOf: (element: Element) => Spot): Spot {
  let missed: Spot | undefined;
  for (const element of elements) {
    const spot = spotOf(element);
    if (spot.found) return spot;
    missed ??= spot;
  }
  return missed!;
}

const middleOf = (box: ScreenBox): ScreenPoint => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 });

/** Where a drag across a box begins and ends: along x left to right, along y from the floor up, across a box corner to corner. */
function dragEnds(placement: Placement, box: ScreenBox): { readonly from: ScreenPoint; readonly to: ScreenPoint } {
  const { target } = placement;
  const middle = middleOf(box);
  if (target.on === 'chart' && target.question.kind === 'range') {
    return target.question.channel === 'x'
      ? { from: { x: box.left, y: middle.y }, to: { x: box.left + box.width, y: middle.y } }
      : { from: { x: middle.x, y: box.top + box.height }, to: { x: middle.x, y: box.top } };
  }
  return { from: { x: box.left, y: box.top }, to: { x: box.left + box.width, y: box.top + box.height } };
}

/** Why a press at a point would not reach the element, or `undefined` when it would. */
function unseenAt(element: Element, point: ScreenPoint): Unseen | undefined {
  const seen = seenAt(element, point);
  if (seen.seen === 'yes') return undefined;
  return seen.seen === 'unknown' ? 'unknown' : seen.reason;
}

/**
 * The page's answer to "where is this placement?". `first` brings the element
 * into view before measuring: at once (`behavior: 'instant'`, so a page with
 * `scroll-behavior: smooth` is measured where the scroll ends, not where it
 * starts) and by the nearest scroll that shows it; on a chart it then asks the
 * port's separate `reveal` step to bring the asked mark into the chart's own
 * view (a table scrolls its frame to the row). Of several copies of a control
 * one that is in view already is taken first, so the page is not scrolled away
 * from a control the person can see. `again` measures it where it is
 * now and moves nothing, so a person who scrolled during the glide is told the
 * place moved, never scrolled back (the port's `locate` is a pure read). With
 * no root given, the global document is read at each ask; where there is none,
 * every placement has no place.
 */
export function whereOnPage(root?: PageRoot): Where {
  return (placement, ask): Spot => {
    const { target } = placement;
    const page = root ?? (typeof document === 'undefined' ? undefined : document);
    if (page === undefined) return { found: false, status: 'no-place', says: said.noPage(target) };
    const named = elementsOf(page, target);
    if (named.length === 0) return { found: false, status: 'no-place', says: target.on === 'chart' ? said.noChart(target) : said.noElement(target) };
    const on = target.on === 'element' && target.enabled === true ? named.filter(isOn) : named;
    if (on.length === 0) return { found: false, status: 'no-place', says: said.off(target) };
    const elements = worthAsking(on);
    const spotOf = (element: Element, bring: boolean): Spot => {
      if (bring) {
        if (typeof element.scrollIntoView === 'function') element.scrollIntoView({ behavior: 'instant', block: 'nearest', inline: 'nearest' });
        if (target.on === 'chart') target.locate.reveal?.(target.question);
      }
      let box: ScreenBox;
      let spot: ScreenPoint | undefined;
      if (target.on === 'chart') {
        const place = target.locate.locate(target.question);
        if (!place.found) return { found: false, status: 'no-place', says: place.words };
        if (place.kind === 'position') {
          spot = place.point;
          box = { left: spot.x, top: spot.y, width: 0, height: 0 };
        } else box = place.box;
      } else {
        const { left, top, width, height } = element.getBoundingClientRect();
        if (!(width > 0 && height > 0)) return { found: false, status: 'no-place', says: said.noRoom(target) };
        box = { left, top, width, height };
      }
      const ends = spot !== undefined ? { from: spot, to: spot } : placement.gesture === 'drag' ? dragEnds(placement, box) : { from: middleOf(box), to: middleOf(box) };
      // a drag is seen when both its ends are: it begins and ends on the target, not on something over it
      for (const point of placement.gesture === 'drag' ? [ends.from, ends.to] : [ends.to]) {
        const why = unseenAt(element, point);
        if (why !== undefined) return { found: false, status: 'not-seen', says: said.unseen(target, why) };
      }
      return { found: true, box, ...ends };
    };
    const inView = ask === 'first' && elements.length > 1 ? firstFound(elements, (element) => spotOf(element, false)) : undefined;
    return inView?.found === true ? inView : firstFound(elements, (element) => spotOf(element, ask === 'first'));
  };
}
