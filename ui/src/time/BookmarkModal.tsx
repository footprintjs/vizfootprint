/**
 * `<BookmarkModal>` — the small frosted-glass prompt the ⚑ button opens: one
 * autofocused name field, Enter (or the Save button) commits the bookmark
 * through the caller's `onSave` (which routes to the existing adapter action),
 * Esc / Cancel / backdrop click cancel, and it shows WHAT the flag will mark: the
 * step, or the commit where there is no step to name. An empty name falls back to
 * `defaultName` (the bar passes `bookmark-N`).
 */
import { useRef, useState, type JSX } from 'react';
import type { DescribeOutcome } from '../adapter/sessionView.js';
import { VizModal } from '../layout/VizModal.js';
import { useIsomorphicLayoutEffect } from '../primitives/useIsomorphicLayoutEffect.js';

export type BookmarkAnswer = void | string | DescribeOutcome;
const unconfirmed = 'The bookmark could not be confirmed. Check your bookmarks before trying again.';

export interface BookmarkModalProps {
  readonly open: boolean;
  /** The commit the bookmark will mark (the current cursor). */
  readonly commitId: string | null;
  /** The number of the step it shows on, named in place of the commit: the cursor may be on words written at that step. */
  readonly step?: number;
  /** Optional short label of what is marked, shown beside it. */
  readonly commitLabel?: string;
  /** Used when the field is left empty (e.g. `bookmark-3`). */
  readonly defaultName?: string;
  /** A sentence or an explicit refusal keeps the dialog open. The separate void
   * signature also accepts legacy callbacks such as label => names.push(label). */
  readonly onSave: ((label: string) => BookmarkAnswer | Promise<BookmarkAnswer>) | ((label: string) => void);
  readonly onClose: () => void;
}

export function BookmarkModal(props: BookmarkModalProps): JSX.Element | null {
  const { open, onSave, onClose } = props;
  const [name, setName] = useState('');

  const [message, setMessage] = useState('');
  const [waiting, setWaiting] = useState(false);
  const current = useRef<object | null>(null);

  // A late reply for a closed dialog cannot close or annotate the next one.
  useIsomorphicLayoutEffect(() => {
    setName('');
    setMessage('');
    setWaiting(false);
    return () => { current.current = null; };
  }, [open]);

  const save = async (): Promise<void> => {
    if (current.current) return;
    const request = {};
    current.current = request;
    setWaiting(true);
    setMessage('');
    let answer: BookmarkAnswer;
    try {
      const result = onSave(name.trim() || props.defaultName || 'bookmark');
      answer = result && typeof result === 'object' && 'then' in result ? await result : result;
    } catch { answer = unconfirmed; }
    if (current.current !== request) return;
    current.current = null;
    setWaiting(false);
    if (typeof answer === 'string') setMessage(answer || unconfirmed);
    else if (answer && typeof answer === 'object' && answer.ok === false) setMessage(answer.sentence || unconfirmed);
    else onClose();
  };

  return (
    <VizModal
      open={open}
      onClose={onClose}
      size="small"
      name="bookmark"
      title="⚑ Name this bookmark"
      initialFocus=".vzf-bookmark-name"
      footer={
        <>
          <button type="button" className="vzf-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="vzf-btn vzf-btn-primary" data-vzf="bookmark-save" disabled={waiting} onClick={save}>
            Save bookmark
          </button>
        </>
      }
    >
      <div className="vzf-bookmark-form">
        <input
          className="vzf-input vzf-bookmark-name"
          type="text"
          placeholder={props.defaultName ?? 'name this point'}
          aria-label="bookmark name"
          disabled={waiting}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              // preventDefault matters: closing the modal restores focus to the
              // ⚑ opener DURING this keydown, and Enter's native default action
              // would then "click" that button and instantly reopen the prompt
              e.preventDefault();
              save();
            }
          }}
        />
        {message && <p role="alert">{message}</p>}
        <div className="vzf-bookmark-target">
          {props.commitId !== null ? (
            <>
              {props.step === undefined ? <>marks step <span className="vzf-mono">#{props.commitId}</span></> : `marks step ${String(props.step)}`}
              {props.commitLabel !== undefined && <span className="vzf-muted"> — {props.commitLabel}</span>}
            </>
          ) : (
            'marks the latest step'
          )}
        </div>
      </div>
    </VizModal>
  );
}
