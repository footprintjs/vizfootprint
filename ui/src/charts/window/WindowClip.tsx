/**
 * THE MARKS OF A ZOOMED CHART ARE CLIPPED, NOT DROPPED. A nested `<svg>` over
 * the plot box clips what it holds to that box (an inner `svg` hides its
 * overflow by default), with a `viewBox` equal to the box, so every mark keeps
 * the coordinates the chart placed it at. No `<clipPath>` and so no id: two
 * charts on one page need agree on nothing (`../share/README.md`).
 *
 * Only while a window is drawn: a whole chart's markup is exactly what it was.
 */
import type { JSX, ReactNode } from 'react';

export interface WindowClipProps {
  readonly on: boolean;
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly children: ReactNode;
}

export function WindowClip(props: WindowClipProps): JSX.Element {
  const { on, left, top, right, bottom, children } = props;
  if (!on) return <>{children}</>;
  const width = Math.max(0, right - left);
  const height = Math.max(0, bottom - top);
  return (
    <svg className="vzf-window-clip" x={left} y={top} width={width} height={height} viewBox={`${left} ${top} ${width} ${height}`} overflow="hidden">
      {children}
    </svg>
  );
}
