import { Fragment, useEffect, useRef, type JSX, type KeyboardEvent, type ReactNode } from 'react';

type Slide = { readonly id: string | number };

export interface StorySlidesProps<T extends Slide> {
  /** IDs must identify the same finding across edits and reordering. */
  readonly steps: readonly T[];
  /** Zero-based. The host decides when to accept a navigation request. */
  readonly index: number;
  readonly onIndexChange: (index: number) => void;
  readonly renderStep: (step: T) => ReactNode;
  readonly empty?: ReactNode;
  readonly actions?: ReactNode;
  readonly pageClassName?: string;
  readonly toolsClassName?: string;
  /** Noun for the current slide in both visible and spoken position text. */
  readonly stepLabel?: string;
}

/** Show one saved picture at a time without opening or seeking a dashboard session. */
export function StorySlides<T extends Slide>({
  steps, index, onIndexChange, renderStep, actions, empty = 'No steps yet.',
  pageClassName = 'story-page', toolsClassName = 'story-tools', stepLabel = 'Step',
}: StorySlidesProps<T>): JSX.Element {
  const last = steps.length - 1;
  const position = Number.isFinite(index) ? Math.min(last, Math.max(0, Math.trunc(index))) : 0;
  const step = steps[position];
  // React otherwise treats the keys 1 and "1" as the same picture.
  const key = step && typeof step.id + ':' + step.id;
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Keep the viewport (and its keyboard focus) across changes of picture.
    page.current!.scrollTop = 0;
    page.current!.scrollLeft = 0;
  }, [key]);

  function navigate(event: KeyboardEvent<HTMLDivElement>): void {
    // Let nested controls, including interactive charts, handle their own keys.
    if (!step || event.target !== event.currentTarget || event.defaultPrevented ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.nativeEvent.isComposing) return;
    let next: number;
    switch (event.key) {
      case 'ArrowRight': next = Math.min(position + 1, last); break;
      case 'ArrowLeft': next = Math.max(position - 1, 0); break;
      case 'Home': next = 0; break;
      case 'End': next = last; break;
      default: return;
    }
    event.preventDefault();
    if (next !== position) onIndexChange(next);
  }

  return <>
    <div ref={page} className={pageClassName} role="region" aria-label="Story slide" tabIndex={0}
         aria-keyshortcuts="ArrowLeft ArrowRight Home End" onKeyDown={navigate} style={{ overflow: 'auto' }}>
      {step ? <Fragment key={key}>{renderStep(step)}</Fragment> : empty}
    </div>
    {step && <nav className={toolsClassName} aria-label="Story navigation">
      <button type="button" disabled={position === 0} onClick={() => onIndexChange(position - 1)}>Previous</button>
      <span role="status" aria-atomic="true">{stepLabel} {position + 1} of {steps.length}</span>
      <button type="button" disabled={position === last} onClick={() => onIndexChange(position + 1)}>Next</button>
      {actions}
    </nav>}
  </>;
}
