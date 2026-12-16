import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { geoCentroid, geoGraticule10, geoOrthographic, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import world from 'world-atlas/countries-110m.json';
import { useCustomChart } from 'vizfootprint-ui';
import { LEGEND, daylight, shade } from '../daylight.ts';

const countries = (feature(world as never, world.objects.countries as never) as unknown as GeoJSON.FeatureCollection<GeoJSON.Geometry, { name: string }>).features
  .map((shape) => ({ shape, name: shape.properties.name, at: geoCentroid(shape) }));
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export default function Example() {
  const [[turn, tip], spin] = useState<readonly [number, number]>([-10, -25]);
  const [month, change] = useState(11);
  const [picked, pick] = useState<string | null>(null);
  const held = useRef<{ x: number; y: number; turn: number; tip: number } | null>(null);

  const path = useMemo(() => geoPath(geoOrthographic().rotate([turn, tip]).translate([160, 160]).scale(150).clipAngle(90)), [turn, tip]);
  const seen = countries.flatMap(({ shape, name, at }) => {
    const d = path(shape);
    return d ? [{ name, d, hours: daylight(at[1], month) }] : [];
  });
  useCustomChart({
    viewId: 'globe', kind: 'custom', title: `Hours of daylight, 21 ${MONTHS[month]}`,
    channels: { color: { field: 'daylight', unit: 'hours', domain: [0, 24] } },
    marks: seen.length, omitted: countries.length - seen.length, // the far side
    details: { ...(picked && { picked, hours: daylight(countries.find(({ name }) => name === picked)!.at[1], month) }) },
  });

  const move = (event: PointerEvent) => {
    const from = held.current;
    if (from) spin([from.turn + (event.clientX - from.x) / 2.5, Math.max(-80, Math.min(80, from.tip - (event.clientY - from.y) / 2.5))]);
  };
  return (
    <>
      <svg
        viewBox="0 0 320 320" role="group" aria-label="Hours of daylight around the world" style={{ maxHeight: 320, cursor: 'grab', touchAction: 'pan-y' }}
        onPointerDown={(event) => { held.current = { x: event.clientX, y: event.clientY, turn, tip }; }}
        onPointerMove={move} onPointerUp={() => { held.current = null; }} onPointerLeave={() => { held.current = null; }}
      >
        <circle cx={160} cy={160} r={150} fill="#f7f9ff" />
        <path d={path(geoGraticule10()) ?? ''} fill="none" stroke="#c9d3ee" strokeWidth={0.6} />
        {seen.map(({ name, d, hours }) => (
          <path key={name} d={d} fill={shade(hours)} stroke={picked === name ? '#17161c' : '#8f8aa8'} strokeWidth={picked === name ? 2 : 0.4} onClick={() => pick(picked === name ? null : name)}>
            <title>{`${name}: ${hours} hours`}</title>
          </path>
        ))}
      </svg>
      <p className="example-note">
        {LEGEND.map(([hours, label]) => <span key={hours}><i style={{ display: 'inline-block', width: 14, height: 14, marginRight: 6, borderRadius: 4, background: shade(hours), verticalAlign: '-2px' }} />{label}</span>)}
      </p>
      <p className="example-control">
        <label>Turn <input type="range" min={-180} max={180} value={((((turn + 180) % 360) + 360) % 360) - 180} onChange={(event) => spin([Number(event.target.value), tip])} /></label>
        <label>21 {MONTHS[month]} <input type="range" min={0} max={11} value={month} onChange={(event) => change(Number(event.target.value))} /></label>
      </p>
    </>
  );
}
