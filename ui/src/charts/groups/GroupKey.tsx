import type { JSX } from 'react';
import { LEGEND_ROW, layoutLegend } from '../legend/layout.js';
import { groupDash, groupInk, type GroupRead } from './groups.js';

/** How a key shows a group: a filled square (a bar), or a short stroke in the group's dash (an outline). */
export type GroupSwatch = 'fill' | 'outline';

/** The room before each name: a square's 12, or an 18px stroke and its gap, long enough to show a dash-dot. */
const SWATCH_ROOM: Readonly<Record<GroupSwatch, number>> = Object.freeze({ fill: 12, outline: 22 });

/** The key's place for these groups in `width`: one item per group, in their order. */
export function groupKeyLayout(read: GroupRead, width: number, swatch: GroupSwatch): ReturnType<typeof layoutLegend> {
  return layoutLegend(read.names, width, SWATCH_ROOM[swatch]);
}

interface GroupKeyProps {
  readonly read: GroupRead;
  readonly layout: ReturnType<typeof layoutLegend>;
  readonly left: number;
  readonly top: number;
  readonly swatch: GroupSwatch;
  readonly colorOf?: (name: string) => string;
}

/**
 * THE KEY A CHART DRAWS INSIDE ITS OWN BOX when it stands alone: each group's
 * swatch and name, in the groups' order. Hidden from assistive technology like
 * the line's own key, because every mark already says its group in its name.
 * A frame draws its keys beside the plot instead (the adapter's `seriesKey`).
 */
export function GroupKey({ read, layout, left, top, swatch, colorOf }: GroupKeyProps): JSX.Element {
  return (
    <g className="vzf-group-key" aria-hidden="true">
      {read.names.map((name, i) => {
        const item = layout.items[i]!;
        const ink = groupInk(read, name, colorOf);
        return (
          <g key={name} transform={`translate(${left + item.x}, ${top + item.row * LEGEND_ROW})`}>
            {swatch === 'fill'
              ? <rect width={8} height={8} rx={2} fill={ink} />
              : <line x1={0} y1={4} x2={18} y2={4} stroke={ink} strokeWidth={1.5} strokeDasharray={groupDash(read, name) || undefined} />}
            <text className="vzf-tick" x={SWATCH_ROOM[swatch]} y={7.5}>{name}</text>
          </g>
        );
      })}
    </g>
  );
}
