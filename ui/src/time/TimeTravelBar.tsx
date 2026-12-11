/**
 * `<TimeTravelBar>` — one row over the story: moving through time on the left,
 * what applies right now on the right.
 *
 *   LEFT, always   — step back and step forward, "Step n of N", the rail (a
 *                    slider over the steps of the path in view, `TimeRail`) and
 *                    the button that names a bookmark at the step in view.
 *   RIGHT, when it applies — how far the step in view is behind now, with
 *                    Return to now (only while viewing the past); Present, which
 *                    hands the bookmarks to the host's show and becomes the way
 *                    out while it runs; and the host's path pill, when given.
 *
 * Every control wears the one control style (`.vzf-control`: 36 px, 8 px
 * corners, one hover, one focus ring, one pressed look, light and dark from the
 * theme tokens). The layout choice and the overflow menu beside it are the
 * cockpit's (`VizCockpit`), in the same style.
 *
 * RENDERING ONLY. Everything the bar shows arrives in `model`
 * (`timeTravelModel`, or the `useTimeTravel` door over a session view): which
 * steps, which one is in view, who wrote each, how far it is from now, which
 * bookmarks there are. The bar derives nothing from the log, and every
 * navigation is a callback: the bar never changes state itself.
 */
import { useContext, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { TimeMenu } from '../layout/timeMenu.js';
import { useBarWidth } from './useBarWidth.js';
import type { ReactNode } from 'react';
import type { TimeTravelModel } from './model.js';
import { railScope } from './rail.js';
import { presentOffWords, whereWords } from './railWords.js';
import { TimeRail } from './TimeRail.js';
import { BookmarkModal } from './BookmarkModal.js';
import { notJudgedSentence } from './notJudgedWords.js';
import { Icon } from '../primitives/icons.js';
import type { NotJudgedReport, NotJudgedView } from '../adapter/types.js';

export interface TimeTravelBarProps {
  /** What to draw: `timeTravelModel(…)`, or `useTimeTravel(view).model`. */
  readonly model: TimeTravelModel;
  /** The session's word that the step in view is behind now: shows how far, and Return to now. */
  readonly viewingPast?: boolean;
  /** Behind the head: the tables whose data moved since this point (`useTimeTravel`'s, from `time.notJudged`); the past note says so. */
  readonly notJudged?: readonly NotJudgedView[];
  /** The complete ordered reports when the adapter encounters an unfamiliar code. */
  readonly notJudgedReports?: readonly NotJudgedReport[];
  /** The host's "which path am I on?" control (a `<BranchPill>`), drawn first on the right when given. */
  readonly pathPill?: ReactNode;
  /** The host is presenting the bookmarks: Present becomes Stop presenting, and naming a bookmark is off. */
  readonly presenting?: boolean;
  readonly onSeek?: (commitId: string) => void;
  readonly onStepBack?: () => void;
  readonly onStepForward?: () => void;
  readonly onNameBookmark?: (label: string) => void;
  readonly onReturnToNow?: () => void;
  /** Present the bookmarks: the host owns the show (see `VizCockpit`'s `slideshow`). Omitted, no Present button. */
  readonly onPresent?: () => void;
  /** Leave the show. */
  readonly onStopPresenting?: () => void;
}

export function TimeTravelBar(props: TimeTravelBarProps): JSX.Element {
  const { model, viewingPast = false, presenting = false } = props;
  const { explore, present } = model;
  const [bookmarkModalOpen, setBookmarkModalOpen] = useState(false);
  const presentReason = useId();
  const bar = useRef<HTMLDivElement>(null);
  const width = useBarWidth(bar);
  const menu = useContext(TimeMenu);
  const compact = width !== null && width < 720 && menu !== undefined;
  const shortCount = width !== null && width < 410;
  const hideCount = width !== null && width < 310;

  const where = presenting ? null : whereWords(explore, viewingPast);
  const moved = (props.notJudgedReports ?? props.notJudged ?? []).map(notJudgedSentence);
  const whereSaid = ['Viewing the past. A new edit here starts a path.', ...moved].join(' ');
  // what the rail is showing when it is not the whole story on one path: said out loud, it is a fork; in silence it reads as data loss
  const scope = railScope(explore.coverage);
  const presentOff = presentOffWords(present.stops.length, present.elsewhere);
  const count = explore.bars.length;
  const inView = explore.at === null ? undefined : explore.bars[explore.at - 1];

  const presentButton = props.onPresent !== undefined && (
    <button
      type="button"
      className="vzf-control"
      data-vzf="present"
      role={compact ? 'menuitem' : undefined}
      // off, but still focusable and readable: the reason says what to do instead
      aria-disabled={presentOff !== null ? 'true' : undefined}
      aria-describedby={presentOff !== null ? presentReason : undefined}
      title={presentOff ?? 'Present the bookmarks, in story order'}
      onClick={() => {
        if (presentOff === null) props.onPresent?.();
      }}
    >
      <Icon name="play" />
      Present
      {presentOff !== null && (
        <span id={presentReason} className="vzf-sr-only">
          {presentOff}
        </span>
      )}
    </button>
  );

  const right =
    (!compact && (props.pathPill !== undefined || scope !== null || props.onPresent !== undefined)) || where !== null || presenting ? (
      <div className="vzf-timebar-now" data-vzf="time-now">
        {!compact && props.pathPill}
        {!compact && scope !== null && (
          <span className="vzf-timebar-scope" data-vzf="rail-scope" title="The rail draws the path you are standing on. The other steps are on other paths: open Paths to see them all.">
            {scope}
          </span>
        )}
        {where !== null && (
          // the sentence behind the few words rides the title and the screen-reader text, so the row stays one row
          <span className="vzf-timebar-where" data-vzf="past-mark" role="status" title={whereSaid}>
            {where}{' '}
            <span className="vzf-sr-only">{whereSaid}</span>
          </span>
        )}
        {where !== null && (
          <button type="button" className="vzf-control vzf-control-primary" data-vzf="return-now" onClick={() => props.onReturnToNow?.()}>
            Return to now
          </button>
        )}
        {presenting ? (
          <button type="button" className="vzf-control" data-vzf="present" data-presenting="true" onClick={() => props.onStopPresenting?.()}>
            <Icon name="stop" />
            Stop presenting
          </button>
        ) : (
          !compact && presentButton
        )}
      </div>
    ) : null;

  return (
    <div ref={bar} className="vzf-timebar" data-vzf="time-travel-bar" data-presenting={presenting ? 'true' : undefined}>
      <div className="vzf-timebar-seek" role="group" aria-label="Time travel">
        <button type="button" className="vzf-control vzf-control-icon" data-step="back" aria-label="Step back" title="Step back" disabled={explore.back === null} onClick={() => props.onStepBack?.()}>
          <Icon name="back" />
        </button>
        <button type="button" className="vzf-control vzf-control-icon" data-step="forward" aria-label="Step forward" title="Step forward" disabled={explore.forward === null} onClick={() => props.onStepForward?.()}>
          <Icon name="forward" />
        </button>
        {count > 0 && !hideCount && (
          // the slider says the same in words; the hover names the commit in view
          <span className="vzf-timebar-count" data-short={shortCount || undefined} data-vzf="step-count" aria-hidden="true" title={inView === undefined ? 'No step in view' : `In view: #${inView.id} ${inView.label}`}>
            {shortCount ? `${explore.at ?? '–'}/${count}` : <>
              <span className="vzf-timebar-step">{explore.at === null ? 'No step' : `Step ${String(explore.at)}`}</span>
              <span className="vzf-timebar-of">of {count}</span>
            </>}
          </span>
        )}
        <TimeRail explore={explore} {...(props.onSeek !== undefined ? { onSeek: props.onSeek } : {})} />
        <button
          type="button"
          className="vzf-control vzf-control-icon"
          data-vzf="bookmark-open"
          aria-label="Bookmark this step"
          title={presenting ? 'Naming a bookmark is off while presenting' : 'Bookmark this step'}
          disabled={presenting}
          onClick={() => setBookmarkModalOpen(true)}
        >
          <Icon name="bookmark" />
        </button>
      </div>
      {right}
      {compact && menu?.slot && createPortal(<div data-time-overflow="" onClick={event => {
        const button = (event.target as Element).closest('button');
        if (button !== null && button.getAttribute('aria-disabled') !== 'true' && !button.disabled) menu.close();
      }}>
        {props.pathPill}
        {scope !== null && <span className="vzf-timebar-scope" data-vzf="rail-scope">{scope}</span>}
        {!presenting && presentButton}
      </div>, menu.slot)}
      <BookmarkModal
        open={bookmarkModalOpen}
        commitId={model.cursor}
        commitLabel={model.cursorLabel}
        defaultName={model.suggestedBookmarkName}
        onSave={(label) => props.onNameBookmark?.(label)}
        onClose={() => setBookmarkModalOpen(false)}
      />
    </div>
  );
}
