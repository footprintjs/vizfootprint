/** One chart as it stood at a step, drawn small for the story. It only shows; the full chart is one press away. */
import { flightBars, shareBars } from './bars.ts';
import { SHARE, TITLES, inkOf, type ChartId } from './names.ts';
import type { Picture } from './thread.ts';

const W = 240;
const H = 132;
const TOP = 18;
const BASE = H - 20;

interface MiniProps {
  readonly chart: ChartId;
  readonly picture: Picture;
}

export function Mini({ chart, picture }: MiniProps) {
  const { split, picked, keep } = picture;
  const bars = chart === SHARE ? shareBars(split, keep(chart)) : flightBars(keep(chart));
  const names = [...new Set(bars.map(({ category }) => category))];
  const most = Math.max(...bars.map(({ count }) => count));
  const room = W / names.length;
  const each = new Map(names.map((name) => [name, bars.filter(({ category }) => category === name)]));
  const own = picked[chart];
  const unit = chart === SHARE ? '%' : '';
  const said = bars.map(({ category, group, count }) => `${group ? `${group} at ${category}` : category} ${count.toLocaleString('en-US')}${unit}`).join(', ');
  return (
    <svg className="mini" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${TITLES[chart]}. ${said}.`}>
      {names.map((name, n) => {
        const group = each.get(name)!;
        const width = Math.min(46, (room * 0.72) / group.length);
        const left = room * (n + 0.5) - (width * group.length) / 2;
        const isPicked = own?.picked.includes(name);
        return (
          <g key={name}>
            {group.map(({ group: of, count }, i) => {
              const high = (count / most) * (BASE - TOP);
              const airline = of === undefined ? name : String(of);
              return (
                <g key={airline}>
                  <rect
                    x={left + i * width + 1}
                    y={BASE - high}
                    width={width - 2}
                    height={high}
                    rx="2"
                    fill={inkOf(airline)}
                    {...(isPicked && { className: own!.exclude ? 'mini-out' : 'mini-in' })}
                  />
                  {names.length < 3 && (
                    <text x={left + (i + 0.5) * width} y={BASE - high - 5}>
                      {count.toLocaleString('en-US')}
                      {unit}
                    </text>
                  )}
                </g>
              );
            })}
            <text className="mini-name" x={room * (n + 0.5)} y={H - 5}>
              {names.length > 2 ? SHORT[name] : name}
            </text>
          </g>
        );
      })}
      <line x1="0" x2={W} y1={BASE} y2={BASE} />
    </svg>
  );
}

/** Airport names cut to fit under a narrow bar. */
const SHORT: Readonly<Record<string, string>> = {
  'Los Angeles': 'L.A.',
  Phoenix: 'Phoenix',
  'San Diego': 'S. Diego',
  'San Francisco': 'S. Fran.',
  Seattle: 'Seattle',
};
