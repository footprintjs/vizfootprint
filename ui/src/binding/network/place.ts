/**
 * BETWEEN THE PAGE AND THE PICTURE. An SVG element answers for its own units. Any other element counts in CSS
 * pixels from the top left corner inside its border, however far it is scrolled or scaled.
 */
import { rowIdText } from 'vizfootprint/data';
import type { NetworkMark, NetworkPicture, Point } from 'vizfootprint/interaction';
import { screenBoxOf, screenMapOf, type ScreenMap } from '../../charts/locate/viewport.js';
import { noPlace, type LocateQuestion, type Place } from '../../contract/locate.js';
import { svgPoint } from '../../primitives/svgPoint.js';
import type { NetworkFrame } from './frame.js';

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

/** Does a press at this point land on that mark? One another mark covers there is not a place to press it. */
function onTop(picture: NetworkPicture, at: Point, mark: NetworkMark): boolean {
  const found = picture.markAt(at, 1);
  return found !== undefined && ('node' in mark ? 'node' in found && found.node === mark.node : 'edge' in found && found.edge === mark.edge);
}

/** Where a row of one layer is drawn: a node by its box, an edge by its middle. The row is named by its key. */
export function locateRow(element: SurfaceElement, frame: NetworkFrame | undefined, layer: 'nodes' | 'edges', question: LocateQuestion): Place {
  if (question.kind !== 'mark' || question.mark.by !== 'row') return noPlace(question, 'not-answered');
  if (!frame) return noPlace(question, 'no-plot');
  const map = toPage(element);
  if (!map) return noPlace(question, 'not-laid-out');
  const { id } = question.mark, { network, picture } = frame;
  const named = ({ key }: { readonly key?: unknown }) => rowIdText(key) === id;
  const missing = () => noPlace(question, network[layer].some(named) ? 'not-drawn' : 'no-mark');
  if (layer === 'edges') {
    const edge = picture.edges.find(named);
    if (!edge) return missing();
    return onTop(picture, edge.middle, edge) ? { found: true, kind: 'position', point: map(edge.middle.x, edge.middle.y) } : noPlace(question, 'not-answered');
  }
  const node = picture.nodes.find(named);
  if (!node) return missing();
  if (!onTop(picture, node, node)) return noPlace(question, 'not-answered');
  const [width, height] = 'r' in node ? [node.r * 2, node.r * 2] : [node.width, node.height];
  return { found: true, kind: 'box', box: screenBoxOf(map, { left: node.x - width / 2, top: node.y - height / 2, right: node.x + width / 2, bottom: node.y + height / 2 }) };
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
