/**
 * BETWEEN THE PAGE AND THE PICTURE. An SVG element answers for its own units. Any other element counts in CSS
 * pixels from the top left corner inside its border, however far it is scrolled or scaled.
 */
import { rowIdText } from 'vizfootprint/data';
import type { PictureEdge, PictureNode, Point } from 'vizfootprint/interaction';
import { screenBoxOf, screenMapOf, type ScreenMap } from '../../charts/locate/viewport.js';
import { noPlace, type LocateQuestion, type Place } from '../../contract/locate.js';
import { svgPoint } from '../../primitives/svgPoint.js';
import { sameMark, wholeOf, type NetworkFrame } from './frame.js';

export type SurfaceElement = HTMLElement | SVGSVGElement;
const isSvg = (element: SurfaceElement): element is SVGSVGElement => 'viewBox' in element;

/** The page's scale of an element that is not an SVG: 1 where nothing is laid out, as in a test. */
function scaleOf(element: HTMLElement, { width, height }: DOMRect): Point {
  return { x: width / element.offsetWidth || 1, y: height / element.offsetHeight || 1 };
}

export function toPicture(element: SurfaceElement, { clientX, clientY }: { readonly clientX: number; readonly clientY: number }): Point {
  if (isSvg(element)) return svgPoint({ currentTarget: element, clientX, clientY });
  const rect = element.getBoundingClientRect(), scale = scaleOf(element, rect);
  return {
    x: (clientX - rect.left) / scale.x - element.clientLeft + element.scrollLeft,
    y: (clientY - rect.top) / scale.y - element.clientTop + element.scrollTop,
  };
}

/** The other way, or nothing when the element takes no room on the page. */
function toPage(element: SurfaceElement): ScreenMap | undefined {
  if (isSvg(element)) return screenMapOf(element);
  const rect = element.getBoundingClientRect(), scale = scaleOf(element, rect);
  if (!(rect.width > 0 && rect.height > 0)) return undefined;
  return (x, y) => ({
    x: rect.left + (x + element.clientLeft - element.scrollLeft) * scale.x,
    y: rect.top + (y + element.clientTop - element.scrollTop) * scale.y,
  });
}

/** Where a row of one layer is drawn: a node by its box, an edge by its middle. The row is named by its key. */
export function locateRow(element: SurfaceElement, frame: NetworkFrame | undefined, layer: 'nodes' | 'edges', question: LocateQuestion): Place {
  if (question.kind !== 'mark' || question.mark.by !== 'row') return noPlace(question, 'not-answered');
  if (!frame) return noPlace(question, 'no-plot');
  const map = toPage(element);
  if (!map) return noPlace(question, 'not-laid-out');
  const { id } = question.mark, { picture } = frame;
  const named = ({ key, row }: { readonly key?: unknown; readonly row: number }) => row >= 0 && rowIdText(key) === id;
  const mark = (picture[layer] as readonly (PictureNode | PictureEdge)[]).find(named);
  // a row inside a closed box is not drawn, and it is there
  if (!mark) return noPlace(question, wholeOf(frame)[layer].some(named) ? 'not-drawn' : 'no-mark');
  const point = 'edge' in mark ? mark.middle : mark;
  // where another mark covers this one is not a place to press it
  if (!sameMark(picture.markAt(point, 1), mark)) return noPlace(question, 'not-answered');
  if ('edge' in mark) return { found: true, kind: 'position', point: map(point.x, point.y) };
  const [width, height] = 'r' in mark ? [mark.r * 2, mark.r * 2] : [mark.width, mark.height];
  return { found: true, kind: 'box', box: screenBoxOf(map, { left: point.x - width / 2, top: point.y - height / 2, right: point.x + width / 2, bottom: point.y + height / 2 }) };
}

/**
 * What answers a press itself. `use` and `image` of an SVG name an `href` too, so only a link counts by it.
 * A role does not count: a drawing may give `button` to its own marks.
 */
const CONTROLS = 'button, a[href], label, input, select, textarea, summary, [contenteditable]:not([contenteditable="false"])';

/** Did this press land on a control inside the element? Then it is the control's, and not the drawing's. */
export function onControl(element: SurfaceElement, { target }: Event): boolean {
  const control = (target as Element).closest(CONTROLS);
  return control !== null && control !== element && element.contains(control);
}
