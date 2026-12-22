// `<NetworkPath>`: where a person is in a network with boxes, as a breadcrumb over any drawing. It draws the steps of
// the last frame and hands a press on, and it keeps no place of its own. The rules are in
// `../binding/network/README.md`, "The path on top".
import { useRef, useState, type JSX } from 'react';
import type { NetworkPicture } from 'vizfootprint/interaction';
import type { NetworkAnswer, NetworkGesture } from 'vizfootprint/session';
import { mapIn, samePath, type NetworkFrame } from '../binding/network/frame.js';
import { mapAnswer } from '../binding/network/mapWords.js';
import { networkSteps } from '../binding/network/steps.js';
import { UNKNOWN_END } from '../binding/network/words.js';
import { toHost } from '../primitives/hostError.js';
import { useIsomorphicLayoutEffect } from '../primitives/useIsomorphicLayoutEffect.js';

/** Experimental. */
export interface NetworkPathProps {
  /** The frame the surface was shown last. */
  readonly frame: NetworkFrame;
  /** Takes each press, as the surface's `act` does. Return what became of it, and a refusal is shown. */
  readonly act: (gesture: NetworkGesture, picture: NetworkPicture) => Promise<NetworkAnswer | undefined> | void;
  /** What the first map is called. Default "All". */
  readonly first?: string;
  readonly className?: string;
}

// The first step and the last two stay. One hidden step would take the room of the button that shows it.
const LONGEST = 4;
const pathOf = (gesture: NetworkGesture): readonly unknown[] => (gesture.kind === 'open' ? gesture.path : []);

/** Experimental. The steps from the first map to the open one, with what is picked and not on this map below them. */
export function NetworkPath({ frame, act, first, className }: NetworkPathProps): JSX.Element {
  const { steps, notices } = networkSteps(frame, first);
  const here = mapIn(frame)?.path ?? [];
  const [full, setFull] = useState(false);
  const [said, setSaid] = useState<{ readonly words: string; readonly path: readonly unknown[] }>();
  const underWay = useRef<readonly NetworkGesture[]>([]);
  const list = useRef<HTMLOListElement>(null);
  const held = useRef<Element | null>(null);
  const shown = useRef(here);
  if (said && !samePath(said.path, here)) setSaid(undefined); // over for good, also when the person comes back
  const hidden = full || steps.length <= LONGEST ? 0 : steps.length - 3;

  useIsomorphicLayoutEffect(() => {
    shown.current = here;
    // what had the focus is gone: a step an undo took away, a notice that was let go, or the button that opened the path
    if (held.current === null || held.current.isConnected) return;
    const buttons = list.current!.querySelectorAll('button');
    const opened = held.current.hasAttribute('data-more') && steps.length > LONGEST;
    buttons[opened ? 1 : buttons.length - 1]!.focus();
  });

  async function press(gesture: NetworkGesture): Promise<void> {
    const same = (other: NetworkGesture) => other.kind === gesture.kind && samePath(pathOf(other), pathOf(gesture));
    if (underWay.current.some(same)) return;
    underWay.current = [...underWay.current, gesture];
    setSaid(undefined);
    let words: string | undefined;
    try {
      const answer = await act(gesture, frame.picture);
      // a step that landed is seen
      words = !answer || (answer.kind === 'dispatched' && answer.result.ok) ? undefined : mapAnswer(gesture, answer);
    } catch (error) {
      toHost(error);
      words = UNKNOWN_END;
    }
    underWay.current = underWay.current.filter((other) => other !== gesture);
    if (words !== undefined) setSaid({ words, path: shown.current });
  }

  return (
    <nav className={`vzf vzf-path${className ? ` ${className}` : ''}`} aria-label="Breadcrumb"
      onFocus={(e) => { held.current = e.target; }} onBlur={() => { held.current = null; }}>
      <ol ref={list}>
        {steps.map(({ name, gesture }, at) => {
          if (at === 1 && hidden) {
            return <li key="more"><button type="button" data-more="" aria-label={`Show ${hidden} more steps`} onClick={() => setFull(true)}>…</button></li>;
          }
          if (at > 0 && at <= hidden) return null;
          return <li key={at}><button type="button" aria-current={at === steps.length - 1 ? 'location' : undefined} onClick={() => void press(gesture)}>{name}</button></li>;
        })}
      </ol>
      {notices.map(({ words, gesture }) => (
        <p key={gesture.kind}><span className="vzf-path-notice">{words}</span> <button type="button" onClick={() => void press(gesture)}>Let go</button></p>
      ))}
      <p role="status">{said?.words}</p>
    </nav>
  );
}
