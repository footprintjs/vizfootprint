import { useState } from 'react';
import { useViewInteractions } from 'vizfootprint-ui';
import { GeoMap, type GeoFrame } from 'vizfootprint-ui/geo';
import { countBy, roads, shopsAt, town, waitOf, type ExampleProps } from '../cafe.ts';

const NAMES = { roads: 'Roads', shops: 'Shops, by wait', names: 'Names' };
type Name = keyof typeof NAMES;

export default function Example({ view }: ExampleProps) {
  const chart = useViewInteractions(view, 'shops');
  const [on, turn] = useState<readonly Name[]>(['roads', 'shops', 'names']);

  // Each layer is plain SVG. The map says where a place is, at any zoom.
  const layers = (frame: GeoFrame) => (
    <g pointerEvents="none">
      {on.includes('roads') && roads.map((road, i) => (
        <polyline key={i} points={road.map((at) => frame.project(at).join()).join(' ')} fill="none" stroke="#fff" strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" />
      ))}
      {shopsAt.map(({ shop, at }) => {
        const [x, y] = frame.project(at);
        const wait = waitOf(shop, chart.keep);
        return (
          <g key={shop} transform={`translate(${x} ${y})`}>
            {on.includes('shops') && wait !== null && <circle r={Math.sqrt(wait) * 5.5} fill="#ffc21a" stroke="#17161c" strokeWidth={1.5} />}
            {on.includes('shops') && wait !== null && <text textAnchor="middle" dy="0.35em" fontSize={11} fontWeight={700} fill="#17161c">{wait}</text>}
            {on.includes('names') && <text textAnchor="middle" y={-22} fontSize={12} fontWeight={700} fill="#17161c" stroke="#fff" strokeWidth={4} paintOrder="stroke">{shop}</text>}
          </g>
        );
      })}
    </g>
  );

  return (
    <>
      <GeoMap
        view={view}
        viewId="shops"
        geo={town}
        coordinates="planar"
        regionField="shop"
        valueLabel="Orders"
        ariaLabel="Orders by part of town, with roads and shops"
        data={countBy('shop', chart.keep).map(({ category, count }) => ({ region: category, value: count }))}
        layers={layers}
      />
      <p className="example-control">
        {(Object.keys(NAMES) as Name[]).map((name) => (
          <label key={name}>
            <input type="checkbox" checked={on.includes(name)} onChange={() => turn(on.includes(name) ? on.filter((one) => one !== name) : [...on, name])} /> {NAMES[name]}
          </label>
        ))}
      </p>
    </>
  );
}
