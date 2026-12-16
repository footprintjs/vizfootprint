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

/**
 * The element a target names. A page may hold one control twice and draw one of them (a closed menu keeps a
 * copy, or another width's layout), so a control is the first that is drawn. Where none is, it is the first,
 * and the reason said is its own.
 */
function elementOf(page: PageRoot, target: PointerTarget): Element | null {
  if (target.on === 'chart') return page.querySelector(target.element);
  const first = page.querySelector(target.selector);
  if (first === null || page.querySelectorAll === undefined || available(first)) return first;
  return Array.from(page.querySelectorAll(target.selector)).find(available) ?? first;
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
 * view (a table scrolls its frame to the row). `again` measures it where it is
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
    const element = elementOf(page, target);
    if (element === null) return { found: false, status: 'no-place', says: target.on === 'chart' ? said.noChart(target) : said.noElement(target) };
    if (ask === 'first') {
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
}
