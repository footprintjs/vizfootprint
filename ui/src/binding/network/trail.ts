// THE KEYBOARD ON ITS WAY THROUGH THE MAPS: it goes along with a person's own step, and with nobody else's.
import type { MapNode, NetworkMap, NetworkMark, NetworkPicture, PictureEdge, PictureNode } from 'vizfootprint/interaction';
import type { NetworkAnswer, NetworkGesture } from 'vizfootprint/session';
import { linesUnder, mapIn, sameKey, samePath, type NetworkFrame } from './frame.js';
import { mapAnswer, mapNotes } from './mapWords.js';

// Another map than the one before, or a new pick that this one does not show.
export interface Opened {
  readonly words: string;
  /** Where the keyboard goes, when it was the person's own step. */
  readonly arrived?: { readonly mark: NetworkMark | undefined };
}
export interface Trail {
  readonly help: string;
  readonly same: typeof sameOnMap;
  /** A key pressed with Alt. True when it was a step up, or would have been one. */
  key(event: KeyboardEvent, frame: NetworkFrame, send: (gesture: NetworkGesture) => unknown, say: (words: string) => void): true | undefined;
  /** Is this press the second of a double click whose first one opened another map? It was not meant for this one. */
  twice(): boolean;
  /** A gesture goes out. Tell how it ended, for the words to say: its answer, nothing when the host gave none, or that it failed. */
  sent(gesture: NetworkGesture): (end: NetworkAnswer | 'failed' | void) => string | undefined;
  /** This is drawn now, after `last`. Undefined when it is the same map and nothing new is chosen out of sight. */
  drawn(frame: NetworkFrame, last: NetworkFrame | undefined): Opened | undefined;
}

// Two presses of a finger are one double tap within this time and this way, in the page's pixels. No browser counts them in time.
const QUICK = 500;
const NEAR = 24;

const wayIn = (node: MapNode): readonly unknown[] => node.box?.path ?? [];
// One node, or one kind of line, in two pictures. A box and a node may hold one key, and so may two boxes, so a box is
// known by its way in too. A line that stands for others is never one of a single row.
const sameOnMap = (a: PictureNode | PictureEdge, b: PictureNode | PictureEdge): boolean =>
  ('edge' in a ? !linesUnder(a) === !linesUnder(b as PictureEdge) : sameKey(a.key, b.key) && samePath(wayIn(a), wayIn(b as PictureNode)));

// Up: to the box they came from. Else to what they pressed when it is drawn there, as a node beside is, and to the
// first mark inside when it is not, as an opened box.
function arrival(pressed: number | undefined, { path }: NetworkMap, from: NetworkPicture, to: NetworkPicture): NetworkMark | undefined {
  const old = from.nodes.find((n) => n.node === pressed);
  const arrived = to.nodes.find((n: MapNode) => (old ? sameOnMap(n as PictureNode, old) : n.box && samePath(n.box.path, path.slice(0, n.box.path.length)))) ?? to.nodes.find((n: MapNode) => !n.beside);
  return arrived && { node: arrived.node };
}

// One for the life of a surface: a person has one way through all the maps. `element` is where they press, until `signal`.
export function trail(element: HTMLElement | SVGElement, signal: AbortSignal): Trail {
  let open: readonly unknown[] = []; // the map that is drawn
  // the map each press belongs to: the open one, or for the second of a double click the one its first press fell on
  let before = open, belongs = open;
  let pressed: PointerEvent | undefined;
  const on = <E extends Event>(type: string, listen: (event: E) => void) => element.addEventListener(type, listen as (event: Event) => void, { signal });
  on('pointerdown', (e: PointerEvent) => {
    before = belongs;
    if (!pressed || e.timeStamp - pressed.timeStamp > QUICK || Math.hypot(e.clientX - pressed.clientX, e.clientY - pressed.clientY) > NEAR) belongs = open;
    pressed = e;
  });
  // where there is a mouse the browser counts, by the person's own settings. For a finger it speaks up when the press is over
  on('mousedown', (e: MouseEvent) => { if (pressed?.pointerType !== 'touch') belongs = e.detail > 1 ? before : open; });
  let told = ''; // what is chosen and cannot be seen on the map that is drawn
  // a person's own gesture that may open another map
  let going: { readonly pressed: number | undefined; shown: boolean; answered: boolean } | undefined;
  return {
    help: 'Arrow keys move along the lines and between the boxes and nodes. Enter opens a box or selects, Shift and Enter adds a node, Alt and Up goes one map up, Delete lets go.',
    same: sameOnMap,
    key(event, frame, send, say) {
      if (event.key !== 'ArrowUp') return undefined;
      event.preventDefault();
      const { path } = mapIn(frame)!;
      if (!path.length) say('This is the first map.');
      else if (!event.repeat) send({ kind: 'open', path: path.slice(0, -1) });
      return true;
    },
    twice: () => !samePath(belongs, open),
    sent(gesture) {
      // only a press on a box or a node, or a step up, opens another map
      const pressed = gesture.kind === 'press' && gesture.mark && 'node' in gesture.mark ? gesture.mark.node : undefined;
      const mine: typeof going = pressed !== undefined || gesture.kind === 'open' ? { pressed, shown: false, answered: false } : undefined;
      going = mine;
      return (end) => {
        if (mine) mine.answered = true; // without an answer too: nobody will tell more, so the next draw is the last that can be its own
        const answer = end === 'failed' ? undefined : end;
        // it failed, nothing was recorded, or it is drawn already: the next map is somebody else's step
        if (going === mine && (mine?.shown || end === 'failed' || (answer && (answer.kind !== 'dispatched' || !answer.result.ok)))) going = undefined;
        return answer ? mapAnswer(gesture, answer) : undefined;
      };
    },
    drawn(frame, last) {
      const map = mapIn(frame)!, left = last && mapIn(last);
      const mine = going;
      open = map.path;
      const { here, chosen } = mapNotes(frame), unseen = chosen.join(' '), more = unseen !== '' && unseen !== told;
      told = unseen;
      if (!left || samePath(map.path, left.path)) {
        if (mine?.answered) going = undefined;
        else if (mine) mine.shown = true;
        // somebody picked what cannot be seen here, and the map stays: say that alone
        return left && more ? { words: unseen } : undefined;
      }
      going = undefined;
      return { words: [here, ...chosen].join(' '), ...(mine && { arrived: { mark: arrival(mine.pressed, left, last.picture, frame.picture) } }) };
    },
  };
}
