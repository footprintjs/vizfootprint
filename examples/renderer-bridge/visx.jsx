import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { scaleBand, scaleLinear } from '@visx/scale';
import { Bar } from '@visx/shape';
import { attachVisx } from 'vizfootprint-ui/pointer';

export function mount(element, viewId, rows, tools) {
  const root = createRoot(element);
  const refs = WITH_SCREEN ? attachVisx(tools.marks(viewId)) : undefined;
  let selected = null;
  function draw(next = rows) {
    rows = next;
    const width = element.clientWidth;
    const x = scaleBand({ domain: rows.map(d => d.category), range: [32, width - 10], padding: 0.28 });
    const y = scaleLinear({ domain: [0, Math.max(...rows.map(d => d.count))], range: [214, 20] });
    flushSync(() => root.render(
      <svg width={width} height={260} ref={refs?.root} aria-label={element.previousElementSibling.textContent}>
        {y.ticks(4).map(tick => <g key={tick} transform={`translate(0,${y(tick)})`}>
          <line x1={32} x2={width - 10} stroke="#dde2ee" />
          <text x={24} y={4} textAnchor="end">{tick}</text>
        </g>)}
        {rows.map(({ category, count }) => {
          const key = 'private-' + category;
          const active = selected === category;
          const toggle = () => { selected = active ? null : category; draw(); };
          return <g key={key}>
            <Bar innerRef={refs?.bar({ key, label: category, measure: count, outline: active ? 'selected' : 'none' })}
              x={x(category)} y={y(count)} width={x.bandwidth()} height={214 - y(count)}
              fill="#6856c9" stroke={active ? '#13134b' : 'none'} strokeWidth={3} rx={3}
              role="button" tabIndex={0} aria-pressed={active} aria-label={`Select ${category} (${count})`}
              onClick={toggle} onKeyDown={event => {
                if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggle(); }
              }} />
            <text x={x(category) + x.bandwidth()/2} y={234} textAnchor="middle">{category}</text>
          </g>;
        })}
      </svg>
    ));
  }
  draw();
  return { draw, resize: () => draw(), remove: () => root.unmount() };
}
