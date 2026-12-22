import React, { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { networkSelected } from 'vizfootprint/ui/binding';

const IDLE = { pointed: undefined, focused: undefined, area: [] };
const points = corners => corners.map(({ x, y }) => `${x},${y}`).join(' ');

/** The network as a React component. React draws, and the surface hears of each draw once it is on the page. */
export function ReactNetwork({ host, label, say }) {
  const svg = useRef(null), surface = useRef(null);
  const [state, onState] = useState(IDLE);
  const frame = useSyncExternalStore(host.subscribe, host.frame);
  useLayoutEffect(() => {
    surface.current = host.surface(svg.current, { label, say, onState });
    return () => surface.current.dispose();
  }, [host, label, say]);
  useLayoutEffect(() => surface.current.show(frame), [frame, host, label, say]);

  const { width, height } = host.size;
  return <svg ref={svg} viewBox={`0 0 ${width} ${height}`} width={width} height={height}>
    <Marks frame={frame} state={state} nameOf={host.nameOf} />
  </svg>;
}

function Marks({ frame, state: { pointed, focused, area }, nameOf }) {
  const selected = networkSelected(frame);
  const look = (kind, mark) => [kind, selected(mark) && 'selected', pointed?.[kind] === mark[kind] && 'pointed', focused?.[kind] === mark[kind] && 'focused'].filter(Boolean).join(' ');
  return <>
    {frame.picture.edges.map(edge => <g key={edge.edge} className={look('edge', edge)}>
      <path d={edge.path} /><polygon points={points(edge.arrow)} />
    </g>)}
    {frame.picture.nodes.map(node => <g key={node.node} className={look('node', node)} transform={`translate(${node.x},${node.y})`}>
      <rect x={-node.width / 2} y={-node.height / 2} width={node.width} height={node.height} rx="6" />
      <text>{nameOf(node.key)}</text>
    </g>)}
    <polygon className="area" points={points(area)} />
  </>;
}
