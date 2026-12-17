/**
 * `<TimeRail>` — the steps of one path as a slider (the WAI-ARIA slider pattern).
 *
 * One tick per step: a person's is short and grey, an agent's taller and in the
 * accent, the system's short and darker, and one whose writer the record does
 * not name is a hollow tick, never a person's. A bookmark is a small flag above
 * its step. The playhead marks the step in view; behind now, the steps after it
 * dim and now is a hollow dot at its own step.
 *
 * Press or drag anywhere on the rail to seek to the nearest step; with the
 * focus on it the keys move one step (Left, Right, Up, Down), a page
 * (Page Up, Page Down) or to an end (Home, End), and every move seeks.
 *
 * RENDERING ONLY: the steps, the step in view and how far it is from now all
 * arrive in `explore`; `railPlace`, `railIndexAt` and `railKeyTarget` are the
 * pure rules. The rail never marks a step the model did not.
 */
import { useId, useRef } from 'react';
import type { JSX, CSSProperties, KeyboardEvent, PointerEvent } from 'react';
import type { ExploreModel } from '../history/model.js';
import { heldByAnother, startsDrag, takeDrag } from '../primitives/takeDrag.js';
import { railIndexAt, railPlace, railScope } from './rail.js';
import { goesForward, keyFromGap, railKeyTarget } from './railKeys.js';
import { RAIL_KEYS_HINT, flagTitle, stepValueText, tickTitle } from './railWords.js';

export interface TimeRailProps {
  readonly explore: ExploreModel;
  readonly shortHint?: boolean;
  readonly onSeek?: (commitId: string) => void;
}

/** A place along the rail, as the stylesheet reads it (`--vzf-x`, 0 to 1). */
const at = (place: number): CSSProperties => ({ ['--vzf-x' as string]: place }) as CSSProperties;

export function TimeRail({ explore, shortHint, onSeek }: TimeRailProps): JSX.Element {
  const { bars, coverage } = explore;
  const count = bars.length;
  const hint = useId();
  const track = useRef<HTMLSpanElement | null>(null);
  /** The pointer the rail follows, or null while none drags it. */
  const dragging = useRef<number | null>(null);
  // The step a drag last asked for, so a drag asks once per step it crosses. A key or a new press
  // keeps no target: it moves from the step the rail SHOWS, so a seek that was refused, failed or
  // changed nothing leaves nothing behind, and pressing again asks again.
  const dragged = useRef<number | null>(null);

  if (count === 0) {
    // "no steps yet" is only true of an empty log; a log with steps and no lineage to draw says that instead
    const empty = coverage.total === 0;
    const words = coverage.hidden ? 'All steps on this path are hidden' : empty ? 'no steps yet — select a mark or make a recorded change to start the timeline'
      : `none of the ${String(coverage.total)} recorded steps is on a path that can be drawn here`;
    return (
      <div className="vzf-rail vzf-rail-empty" data-vzf="timeline" title={words}>
        {shortHint ? <><span aria-hidden="true">{coverage.hidden ? 'Hidden' : empty ? 'Empty' : 'No path'}</span><span className="vzf-sr-only">{words}</span></> : words}
      </div>
    );
  }

  const current = explore.at === null ? null : explore.at - 1;
  const ask = (index: number): void => {
    const { id, target = id } = bars[index]!;
    onSeek?.(target);
  };
  const seekAt = (clientX: number): void => {
    const box = track.current!.getBoundingClientRect();
    if (box.width <= 0) return; // not laid out: no point on the rail can be named
    const index = railIndexAt((clientX - box.left) / box.width, count)!;
    // the step this drag last asked for, else the one in view: asking for it again would change nothing, unless
    // words written at it are still ahead
    if (index === (dragged.current ?? (explore.wordsAhead ? null : current))) return;
    dragged.current = index;
    ask(index);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.altKey || event.ctrlKey || event.metaKey) return; // the browser's or the system's, never the rail's
    // with no step in view the keys move on from the step the keyboard would enter on (the model's stop)
    const from = current ?? bars.findIndex((b) => b.id === explore.stop);
    const to = explore.cursorGap === undefined ? railKeyTarget(count, from, event.key)
      : keyFromGap(count, explore.cursorGap, event.key);
    if (to === null) return;
    event.preventDefault();
    event.stopPropagation(); // a host's own arrow-key handler does not also act on a key the rail took
    // held at an end of the rail: a key that goes forward still has the words written at the last step to go to
    if (to !== current || (explore.wordsAhead && goesForward(event.key))) ask(to);
  };
  const onPointerDown = (event: PointerEvent<HTMLElement>): void => {
    if (!startsDrag(event) || heldByAnother(event.currentTarget, dragging.current, event)) return;
    takeDrag(event);
    dragging.current = event.pointerId;
    dragged.current = null; // a new press asks again, even for the step the last one asked for
    event.currentTarget.setPointerCapture?.(event.pointerId);
    event.currentTarget.focus();
    seekAt(event.clientX);
  };
  const onPointerMove = (event: PointerEvent<HTMLElement>): void => {
    if (dragging.current === event.pointerId) seekAt(event.clientX);
  };
  const endDrag = (event: PointerEvent<HTMLElement>): void => {
    if (dragging.current === event.pointerId) dragging.current = null;
  };

  const scope = railScope(coverage);
  const valueText = stepValueText(explore);
  const head = bars.findIndex((b) => b.head);
  const past = current !== null && head > current;
  return (
    <>
      <span id={hint} className="vzf-sr-only">
        {current === null && `${valueText}. `}
        {scope === null ? RAIL_KEYS_HINT : `${scope}. ${RAIL_KEYS_HINT}`}
      </span>
      <div
        className="vzf-rail"
        data-vzf="timeline"
        data-past={past ? 'true' : undefined}
        role="slider"
        tabIndex={0}
        aria-label="Step in view"
        aria-orientation="horizontal"
        aria-valuemin={explore.at === null ? 0 : 1}
        aria-valuemax={count}
        aria-valuenow={explore.at ?? 0}
        aria-valuetext={valueText}
        aria-describedby={hint}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <span className="vzf-rail-track" ref={track}>
          <span className="vzf-rail-line" />
          {current !== null && <span className="vzf-rail-done" style={at(railPlace(current, count))} />}
          {bars.map((bar, i) => (
            <span
              key={bar.id}
              className="vzf-rail-tick"
              data-commit={bar.id}
              data-writer={bar.writer}
              data-cursor={bar.cursor ? 'true' : undefined}
              data-head={bar.head ? 'true' : undefined}
              data-ahead={bar.ahead ? 'true' : undefined}
              style={at(railPlace(i, count))}
              title={tickTitle(bar)}
            >
              <span className="vzf-rail-mark" />
              {bar.bookmarked && <span className="vzf-rail-flag" data-bookmark-flag={bar.id} title={flagTitle(bar)} />}
            </span>
          ))}
          {past && <span className="vzf-rail-now" data-vzf="rail-now" style={at(railPlace(head, count))} />}
          {current !== null && <span className="vzf-rail-playhead" data-vzf="rail-playhead" style={at(railPlace(current, count))} />}
        </span>
      </div>
    </>
  );
}
