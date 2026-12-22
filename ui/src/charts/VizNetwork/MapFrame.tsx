/**
 * THE FRAME A MAP SCROLLS IN. The map is drawn one to one: a small one stands in the middle, a large one scrolls, and
 * the keyboard takes it along. The chart's own sentences stand above it and stay.
 */
import { useRef, type CSSProperties, type ReactNode, type RefObject } from 'react';
import type { NetworkMark, NetworkPicture } from 'vizfootprint/interaction';
import { mapIn, sameMark, samePath, type NetworkFrame } from '../../binding/network/frame.js';
import { followed } from '../../binding/network/surface.js';
import { useIsomorphicLayoutEffect } from '../../primitives/useIsomorphicLayoutEffect.js';
import { useTextScale } from '../../theme/TextScale.js';
import { MarginNotes, NOTE_STEP, type NoteGroup } from '../frameWarnings/MarginNotes.js';
import { bringIntoView, centreInView, shownPart } from '../locate/scrolled.js';
import { screenBoxOf, screenMapOf } from '../locate/viewport.js';
import type { SvgBox } from '../locate/answer.js';
import type { DrawnNetwork } from './joined.js';
import { PAD } from './layout.js';
import { halfOf, RING, type MapBox } from './mapBox.js';

export interface MapFrameProps {
  /** The drawing inside it, once it is on the page. */
  readonly svg: RefObject<SVGSVGElement | null>;
  readonly drawn: DrawnNetwork;
  /** The mark the keyboard is on. */
  readonly focused: NetworkMark | undefined;
  readonly height: number;
  readonly groups: readonly NoteGroup[];
  /** What knows the marks on a map of boxes again. Without it a mark is known by its key. */
  readonly boxes?: NetworkFrame['boxes'];
  readonly children: ReactNode;
}

/** Pixels kept free around a mark that is brought into view: its focus ring, and a little of the map. */
export const AROUND = RING + 8;

/** The element that scrolls, from the drawing in it or any mark of that. */
export const frameOfMap = (inside: Element): HTMLElement => inside.closest<HTMLElement>('.vzf-net-scroll')!;

/** Where a mark is drawn. Of an edge the middle, where its caption stands. */
function boxIn(picture: NetworkPicture, mark: NetworkMark): SvgBox {
  const at = 'node' in mark ? picture.nodes.find(({ node }) => node === mark.node)! : { ...picture.edges.find(({ edge }) => edge === mark.edge)!.middle, r: 0 };
  const [dx, dy] = halfOf(at);
  return { left: at.x - dx, top: at.y - dy, right: at.x + dx, bottom: at.y + dy };
}
/** The same from the corner of the map, which is where the frame scrolls from. */
const spotOf = ({ left, top, right, bottom }: SvgBox, { x, y }: MapBox): string => [left - x, top - y, right - x, bottom - y].join();

export function MapFrame({ svg, drawn: { network, picture, map }, focused, height, groups, boxes, children }: MapFrameProps) {
  const opened = useRef(false);
  const kept = useRef<{ readonly focused: NetworkMark | undefined; readonly mark: NetworkMark | undefined; readonly picture: NetworkPicture; readonly spot: string | undefined; readonly path: readonly unknown[] | undefined; readonly emptied?: boolean }>();

  /** Bring the mark of the keyboard into view, or open the map. After a change of size only a mark that was in view `before` it. */
  function show(before?: { readonly clientWidth: number; readonly clientHeight: number }) {
    const frame = frameOfMap(svg.current!), { mark, picture: shown } = kept.current!;
    // a large map opens where the keyboard begins: the corner of a wide one may be empty
    const at = mark ?? (opened.current ? undefined : shown.next(undefined, 'Home'));
    if (!at || !(frame.clientWidth > 0 && frame.clientHeight > 0) || !screenMapOf(svg.current!)) return; // nothing to go to, or no room yet: a closed tab
    const place = () => screenBoxOf(screenMapOf(svg.current!)!, boxIn(shown, at)), opens = !opened.current;
    if (opens) centreInView(frame, place());
    // also when it opens: of a mark that is wider than the frame, a person sees the left side and never the middle alone
    if (opens || !before || shownPart(frame, place(), before)) bringIntoView(frame, place(), AROUND);
    opened.current = true;
  }

  // The map moves when the keyboard goes to another mark, or when that mark moves. Other new rows leave it where a person left it
  useIsomorphicLayoutEffect(() => {
    const was = kept.current, path = mapIn({ network })?.path;
    if (was?.path && path) {
      // on the way into a box or out of it another map opens. While rows load, or when all are gone, the map is still this one
      if (!samePath(was.path, path)) opened.current = false;
      else if (!picture.nodes.length) { kept.current = { ...was, emptied: true }; return; }
    }
    // new rows are drawn before the surface has found the mark in them, so it is followed here too
    const late = opened.current && was?.mark && (was.emptied || was.picture !== picture) && (!focused || focused === was.focused);
    const mark = late ? followed(was!.mark!, was!.picture, picture, boxes?.same) : focused;
    const spot = mark && spotOf(boxIn(picture, mark), map!);
    const stays = opened.current && spot === was!.spot && (late || sameMark(mark, was!.mark));
    kept.current = { focused, mark, picture, spot, path };
    if (!stays) show();
  }, [focused, picture]);

  // the size of the frame is the page's: a tab opens, a panel gets narrower
  useIsomorphicLayoutEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const frame = frameOfMap(svg.current!);
    const measure = () => ({ clientWidth: frame.clientWidth, clientHeight: frame.clientHeight });
    let size = measure();
    const observer = new ResizeObserver(() => {
      const before = size;
      size = measure();
      if (size.clientWidth !== before.clientWidth || size.clientHeight !== before.clientHeight) show(before);
    });
    observer.observe(frame);
    return () => observer.disconnect();
    // `show` reads refs only: one observer for the life of the frame
  }, [svg]);

  // the lines stand as far apart as their letters are large
  const scale = useTextScale(), lines = groups.flatMap(({ className, notes }) => notes.map((note) => ({ className, notes: [note] })));
  const room = lines.length === 0 ? 0 : (PAD.t + (lines.length - 1) * NOTE_STEP + PAD.b / 2) * scale;
  const { width, height: high } = map!;
  const sizes = { height: Math.max(0, height - room), '--vzf-map-width': `${width}px`, '--vzf-map-height': `${high}px` } as CSSProperties;
  return (
    <>
      {room > 0 && <svg className="vzf-net-notes" width="100%" height={room}>{lines.map((line, at) => <MarginNotes key={at} groups={[line]} x={PAD.l} y={(PAD.t + at * NOTE_STEP) * scale} />)}</svg>}
      <div className="vzf-net-scroll" style={sizes}>{children}</div>
    </>
  );
}
