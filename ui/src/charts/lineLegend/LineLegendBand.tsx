import type { SeriesAction } from '../lineSelection/controls.js';
import { keyActivates } from '../../primitives/pointSelect.js';
import { LEGEND_ROW, type layoutLegend } from './layout.js';

interface LineLegendBandProps {
  readonly names: readonly (string | undefined)[];
  readonly items: ReturnType<typeof layoutLegend>['items'];
  readonly left: number;
  readonly top: number;
  readonly seriesColor: (name: string | undefined) => string;
  readonly actions?: ReadonlyMap<string, SeriesAction>;
}

export function LineLegendBand({ names, items, left, top, seriesColor, actions }: LineLegendBandProps) {
  return (
    <g className="vzf-line-legend" aria-hidden={actions?.size ? undefined : true}
      onPointerDown={actions && (event => event.stopPropagation())}>
      {names.map((name, i) => {
        const pick = name === undefined ? undefined : actions?.get(name);
        const item = items[i]!;
        return (
          <g key={name ?? '__single__'} transform={`translate(${left + item.x}, ${top + item.row * LEGEND_ROW})`}
            {...(pick && {
              role: 'button', tabIndex: 0, 'aria-label': pick.label, 'aria-pressed': pick.pressed,
              onClick: pick.activate, onKeyDown: keyActivates(pick.activate),
            })}>
            {pick && <rect className="vzf-line-key-hit" x={-2} y={-2} width={item.width + 4} height={12} rx={2} fill="transparent" />}
            <rect width={8} height={8} rx={2} fill={seriesColor(name)} />
            <text className="vzf-tick" x={12} y={7.5}>{name ?? 'all'}</text>
          </g>
        );
      })}
    </g>
  );
}
