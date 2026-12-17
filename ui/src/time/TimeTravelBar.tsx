/**
 * `<TimeTravelBar>` — one row over the story: moving through time on the left,
 * what applies right now on the right.
 *
 *   LEFT           — step back and step forward, the count and the rail.
 *                    On small screens the count shares the position slot
 *                    and Bookmark can move into the dashboard menu.
 *   POSITION       — Now, replaced in place by Return to now and how far
 *                    behind the viewer is. It never takes width from the slider.
 *   RIGHT, when it applies — Present, which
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
import { timeBarLayout } from './timeBarLayout.js';
import type { JSX, ReactNode } from 'react';
import { requestStep } from '../history/actions.js';
import type { TimeTravelModel } from '../history/model.js';
import { railScope } from './rail.js';
import { presentOffWords, stepPlaceWords, stepValueText, whereWords } from './railWords.js';
import { TimeRail } from './TimeRail.js';
import { BookmarkModal, type BookmarkModalProps } from './BookmarkModal.js';
import { notJudgedSentence } from './notJudgedWords.js';
import { Icon } from '../primitives/icons.js';
import type { NotJudgedReport, NotJudgedView } from '../adapter/types.js';
import { useIsomorphicLayoutEffect } from '../primitives/useIsomorphicLayoutEffect.js';

export type TimeBarButton = 'back' | 'forward' | 'bookmark' | 'now' | 'present' | 'stop';
interface ButtonProps {
  readonly 'data-testid'?: string;
  readonly 'aria-label'?: string;
  readonly name?: string;
}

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
  readonly onNameBookmark?: BookmarkModalProps['onSave'];
  readonly showBookmark?: boolean;
  readonly buttonProps?: Partial<Record<TimeBarButton, ButtonProps>>;
  readonly onReturnToNow?: () => void;
  /** Present the bookmarks: the host owns the show (see `VizCockpit`'s `slideshow`). Omitted, no Present button. */
  readonly onPresent?: () => void;
  /** Leave the show. */
  readonly onStopPresenting?: () => void;
}

export function TimeTravelBar(props: TimeTravelBarProps): JSX.Element {
  const { model, viewingPast = false, presenting = false } = props;
  const { explore, present } = model;
  const button = (id: TimeBarButton, label?: string) => {
    const slot = props.buttonProps?.[id];
    return { 'data-testid': slot?.['data-testid'], name: slot?.name, 'aria-label': slot?.['aria-label'] || label };
  };
  const [bookmarkModalOpen, setBookmarkModalOpen] = useState(false);
  useIsomorphicLayoutEffect(() => {
    if (props.showBookmark === false) setBookmarkModalOpen(false);
  }, [props.showBookmark]);
  const presentReason = useId();
  const pastReason = useId();
  const bar = useRef<HTMLDivElement>(null);
  const width = useBarWidth(bar);
  const menu = useContext(TimeMenu);

  const where = presenting ? null : whereWords(explore, viewingPast);
  const moved = (props.notJudgedReports ?? props.notJudged ?? []).map(notJudgedSentence);
  const whereSaid = ['Viewing the past. A new edit here starts a path.', ...moved].join(' ');
  // what the rail is showing when it is not the whole story on one path: said out loud, it is a fork; in silence it reads as data loss
  const scope = railScope(explore.coverage);
  const hasPath = props.pathPill !== undefined || scope !== null;
  const { stack, compact, narrow, shortHint, shortCount, tight, menuBookmark } =
    timeBarLayout(width, menu !== undefined, hasPath);
  const presentOff = presentOffWords(present.stops.length, present.elsewhere);
  const count = explore.bars.length;
  const inView = explore.at === null ? undefined : explore.bars[explore.at - 1];
  const fraction = <><span>{explore.at ?? '–'}/</span><span>{count}</span></>;
  const underNow = tight && count > 0 && (
    <span className="vzf-timebar-fraction" data-vzf="step-count" aria-hidden="true">{fraction}</span>
  );

  const bookmark = props.showBookmark !== false && (
    <button type="button" className={menuBookmark ? 'vzf-control' : 'vzf-control vzf-control-icon'}
      data-vzf="bookmark-open" role={menuBookmark ? 'menuitem' : undefined}
      {...button('bookmark', 'Bookmark this step')} title={presenting ? 'Naming a bookmark is off while presenting' : 'Bookmark this step'}
      disabled={presenting} onClick={() => setBookmarkModalOpen(true)}>
      <Icon name="bookmark" />
      {menuBookmark && 'Bookmark this step'}
    </button>
  );

  const presentButton = props.onPresent !== undefined && (
    <button
      type="button"
      className="vzf-control"
      data-vzf="present" {...button('present')}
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
    (!compact && (hasPath || props.onPresent !== undefined)) || presenting ? (
      <div className="vzf-timebar-now" data-vzf="time-now">
        {!compact && props.pathPill}
        {!compact && scope !== null && (
          <span className="vzf-timebar-scope" data-vzf="rail-scope" title={scope}>
            {scope}
          </span>
        )}
        {presenting ? (
          <button type="button" className="vzf-control" data-vzf="present" {...button('stop')} data-presenting="true" onClick={() => props.onStopPresenting?.()}>
            <Icon name="stop" />
            Stop presenting
          </button>
        ) : (
          !compact && presentButton
        )}
      </div>
    ) : null;

  return (
    <div ref={bar} className="vzf-timebar" data-vzf="time-travel-bar" data-presenting={presenting ? 'true' : undefined}
      data-stack={stack || undefined} data-tight={tight || undefined}>
      <div className="vzf-timebar-seek" role="group" aria-label="Time travel">
        <button type="button" className="vzf-control vzf-control-icon" data-step="back" {...button('back', 'Step back')} title="Step back" disabled={explore.back === null} onClick={() => requestStep(explore, 'back', props.onSeek, props.onStepBack)}>
          <Icon name="back" />
        </button>
        <button type="button" className="vzf-control vzf-control-icon" data-step="forward" {...button('forward', 'Step forward')} title="Step forward" disabled={explore.forward === null} onClick={() => requestStep(explore, 'forward', props.onSeek, props.onStepForward)}>
          <Icon name="forward" />
        </button>
        {!tight && (count === 0 ? (
          <span className="vzf-timebar-count" data-short={shortCount || undefined} aria-hidden="true">History</span>
        ) : (
          // the slider says the same in words; the hover names the commit in view
          <span className="vzf-timebar-count" data-short={shortCount || undefined} data-vzf="step-count" aria-hidden="true" title={inView === undefined ? stepValueText(explore) : `In view: #${inView.id} ${inView.label}`}>
            {shortCount ? fraction : <>
              <span className="vzf-timebar-step">{stepPlaceWords(explore)}</span>
              <span className="vzf-timebar-of">of {count}</span>
            </>}
          </span>
        ))}
        <TimeRail explore={explore} shortHint={shortHint} onSeek={props.onSeek} />
        {!menuBookmark && bookmark}
      </div>
      {(!presenting || tight) && (
        <div className="vzf-timebar-position" data-short={narrow || undefined}>
          {where === null ? (
            <span aria-hidden="true">{explore.behind === 0 ? 'Now' : '–'}{underNow}</span>
          ) : (
            <>
              <button type="button" className="vzf-control vzf-control-primary" data-vzf="return-now"
                {...button('now', 'Return to now')} aria-describedby={pastReason} title={`Return to now. ${where}. ${whereSaid}`}
                onClick={() => props.onReturnToNow?.()}>
                {narrow ? 'Now' : 'Return to now'}{underNow}
              </button>
              <span id={pastReason} className={narrow ? 'vzf-sr-only' : 'vzf-timebar-where'} data-vzf="past-mark" role="status" title={whereSaid}>
                {where}{' '}
                <span className="vzf-sr-only">{whereSaid}</span>
              </span>
            </>
          )}
        </div>
      )}
      {right}
      {compact && menu?.slot && createPortal(<div data-time-overflow="" onClick={event => {
        const button = (event.target as Element).closest('button');
        if (button !== null && button.getAttribute('aria-disabled') !== 'true' && !button.disabled) menu.close();
      }}>
        {menuBookmark && bookmark}
        {props.pathPill}
        {scope !== null && <span className="vzf-timebar-scope" data-vzf="rail-scope">{scope}</span>}
        {!presenting && presentButton}
      </div>, menu.slot)}
      <BookmarkModal
        open={bookmarkModalOpen && props.showBookmark !== false}
        commitId={model.cursor}
        step={inView?.position}
        commitLabel={model.cursorLabel}
        defaultName={model.suggestedBookmarkName}
        onSave={(label) => props.onNameBookmark?.(label)}
        onClose={() => setBookmarkModalOpen(false)}
      />
    </div>
  );
}
