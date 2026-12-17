/**
 * THE BAR'S ICONS — small line glyphs for the one control style (`.vzf-control`).
 *
 * Each draws in `currentColor`, so a control's ink (light, dark, disabled,
 * pressed) is the icon's ink, and each is hidden from assistive technology:
 * the control that holds it carries the name.
 */
import type { JSX, ReactNode } from 'react';

export type IconName = 'back' | 'forward' | 'bookmark' | 'play' | 'stop' | 'flow' | 'grid' | 'focus' | 'more';

const LINES: Readonly<Record<IconName, ReactNode>> = {
  back: <path d="M15 18l-6-6 6-6" />,
  forward: <path d="M9 18l6-6-6-6" />,
  bookmark: <path d="M5 21V4h11l-2 4 2 4H5" />,
  play: <path d="M7 4l13 8-13 8z" fill="currentColor" />,
  stop: <rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor" />,
  flow: (
    <>
      <rect x="3" y="4" width="18" height="6" rx="1.5" />
      <rect x="3" y="14" width="18" height="6" rx="1.5" />
    </>
  ),
  grid: (
    <>
      <rect x="3" y="3" width="8" height="8" rx="1.5" />
      <rect x="13" y="3" width="8" height="8" rx="1.5" />
      <rect x="3" y="13" width="8" height="8" rx="1.5" />
      <rect x="13" y="13" width="8" height="8" rx="1.5" />
    </>
  ),
  focus: <rect x="3" y="3" width="18" height="18" rx="2" />,
  more: (
    <>
      <circle cx="5" cy="12" r="1.6" fill="currentColor" />
      <circle cx="12" cy="12" r="1.6" fill="currentColor" />
      <circle cx="19" cy="12" r="1.6" fill="currentColor" />
    </>
  ),
};

/** One icon, 16 px, in the ink of the control around it. */
export function Icon({ name }: { readonly name: IconName }): JSX.Element {
  return (
    <svg className="vzf-icon" data-icon={name} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {LINES[name]}
    </svg>
  );
}
