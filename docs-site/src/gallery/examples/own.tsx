import { colourOf, countBy, type ExampleProps } from '../cafe.ts';
import { useCustomChart, useViewInteractions } from 'vizfootprint/ui';

export default function Example({ view }: ExampleProps) {
  const chart = useViewInteractions(view, 'drinks');
  const data = countBy('drink', chart.keep);
  const total = data.reduce((sum, { count }) => sum + count, 0);
  const picked = view.getState().selections.find(({ viewId }) => viewId === 'drinks')?.value;

  // Say what you drew. This is all the agent needs from you.
  useCustomChart({
    viewId: 'drinks', kind: 'custom', title: 'Orders by drink, as a ring',
    channels: { color: { field: 'drink', domain: data.map(({ category }) => category) } },
    marks: data.length, omitted: 0,
    details: { total },
  });

  let turn = 0;
  return (
    <svg viewBox="-110 -110 220 220" role="group" aria-label="Orders by drink, as a ring" style={{ maxHeight: 260 }}>
      {data.map(({ category, count }) => {
        const start = turn;
        turn += count / total;
        const pick = () => chart.onEmit({ rawValue: picked === category ? null : category, encoding: { kind: 'point', field: 'drink' } });
        return (
          <circle
            key={category} r={70} fill="none" stroke={colourOf(category)} strokeWidth={picked === category ? 44 : 32}
            pathLength={1} strokeDasharray={`${Math.max(0, count / total - 0.008)} 1`} strokeDashoffset={-start} transform="rotate(-90)"
            role="button" tabIndex={0} aria-label={`select ${category} (${count})`} aria-pressed={picked === category}
            onClick={pick} onKeyDown={(event) => event.key === 'Enter' && pick()} style={{ cursor: 'pointer' }}
          />
        );
      })}
      <text textAnchor="middle" dy="0.1em" fontSize={34} fontWeight={700} fill="currentColor">{total}</text>
      <text textAnchor="middle" dy="1.9em" fontSize={12} fill="currentColor">orders</text>
    </svg>
  );
}
