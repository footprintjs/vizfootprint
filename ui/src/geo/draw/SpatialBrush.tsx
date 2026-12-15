import { useEffect, useState } from 'react';
import { compileSpatialFilter } from '../spatial/index.js';
import { maxText, plot, readShape, viewport } from './entry.js';
import { Sketch, type Draft } from './Sketch.js';
import type { SpatialBrushProps, Tool } from './types.js';

const tools = [['box', 'Box'], ['lasso', 'Lasso'], ['radius', 'Radius'], ['viewport', 'Filter to view']] as const;

function Editor({ map, tool, close }: { map: SpatialBrushProps; tool: Tool; close: () => void }) {
  const [draft, setDraft] = useState<Draft>(() => ({ text: tool === 'viewport' ? viewport(map) : '' }));
  const { coordinates, layers, predicate } = map;
  const geographic = coordinates === 'lonlat';
  const shape = readShape(tool, draft.text, geographic);
  const filter = shape && compileSpatialFilter({ shape, predicate, layers, coordinates });
  const label = tool === 'lasso' ? 'Vertex pairs' : tool === 'radius'
    ? geographic ? 'Center and radius in km (points only)' : 'Center and radius in map units'
    : 'Minimum pair, maximum pair';
  const issue = draft.issue ?? (filter && !filter.ok ? filter.reason : !shape && draft.text
    ? 'Check the number of coordinates and use decimal values.' : undefined);
  return <>
    {tool !== 'viewport' && <Sketch map={map} tool={tool} draft={draft} onChange={setDraft}/>}
    <span>{predicate === 'contained' ? 'Fully contained' : 'Intersects'} · edges included · {layers.join(', ')}</span>
    <label>
      {label} · {geographic ? 'longitude latitude' : 'x y'}{' '}
      {/* Retain one excess character so a long paste cannot be clipped to a valid prefix. */}
      <input type="text" value={draft.text} maxLength={maxText + 1} readOnly={tool === 'viewport'}
        placeholder={tool === 'radius' ? '12 24 3' : tool === 'lasso' ? '0 0, 1 0, 1 1' : '0 0, 1 1'}
        onChange={e => setDraft({ text: e.currentTarget.value })}/>
    </label>
    <button type="button" className="vzf-control" disabled={!filter?.ok}
      onClick={filter?.ok ? () => { close(); map.onApply(filter.request); } : undefined}>Apply filter</button>
    <button type="button" className="vzf-control" onClick={close}>Cancel</button>
    <span role="status">{issue ?? (tool === 'viewport' ? draft.text ? 'Current bounds' : 'Cannot read the current view.'
      : 'Drag on the map or enter coordinates.')}</span>
  </>;
}

function Controls({ map }: { map: SpatialBrushProps }) {
  const [active, select] = useState<Tool | null>(null);
  useEffect(() => {
    if (!active) return;
    const cancel = () => select(null);
    window.addEventListener('blur', cancel);
    return () => window.removeEventListener('blur', cancel);
  }, [active]);
  return <div role="group" tabIndex={-1} aria-label="Spatial filter" className="vzf-spatial"
    onKeyDown={event => {
      if (event.key === 'Enter' && event.target instanceof HTMLInputElement) event.preventDefault();
      if (active && event.key === 'Escape') {
        event.stopPropagation();
        select(null);
      }
    }}>
    {tools.map(([tool, name]) => <button key={tool} type="button" className="vzf-control"
      aria-pressed={active === tool} onClick={() => select(active === tool ? null : tool)}>{name}</button>)}
    {active && <Editor key={active} map={map} tool={active} close={() => select(null)}/>}
  </div>;
}

/** Mount after the SVG in its positioned container. Every new scope retires the previous editor. */
export function SpatialBrush(props: SpatialBrushProps) {
  const { width, height, coordinates, layers, predicate, revision } = props;
  const box = plot(props);
  if (!Number.isFinite(width) || !Number.isFinite(height) || box.width <= 0 || box.height <= 0 || !revision.trim() || !layers.length) {
    return <span role="status">Map filter unavailable</span>;
  }
  return <Controls key={JSON.stringify([width, height, coordinates, layers, predicate, revision])} map={props}/>;
}
