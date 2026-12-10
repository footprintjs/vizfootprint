import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { RecordedFinding } from 'vizfootprint/session';
import { FindingReaders, FindingNotes, type GeometryReaders } from './context.js';
import type { FindingReader, Outline } from './geometry.js';

interface Painted { id: string; boxes: Outline[]; note: string }
function paint(findings: readonly RecordedFinding[], readers: Set<FindingReader>, origin: DOMRect): Painted[] {
  return findings.map(finding => {
    const boxes: Outline[] = [], ids = new Set<string>();
    for (const read of readers) {
      const placed = read(finding);
      for (const id of placed.ids) ids.add(id);
      for (const box of placed.boxes) boxes.push({ ...box, left: box.left - origin.left, top: box.top - origin.top });
    }
    const note = !boxes.length ? 'No placement on this chart.' : 'rowIds' in finding && ids.size < finding.rowIds.length ? 'Some rows have no drawn mark.' : '';
    return { id: finding.id, boxes, note };
  });
}

export function ChartFindings({ findings, children, onRemove }: {
  findings?: readonly RecordedFinding[]; children: ReactNode; onRemove?: (id: string) => void;
}) {
  const readers = useMemo<GeometryReaders>(() => new Set<FindingReader>(), []);
  const layer = useRef<SVGSVGElement>(null);
  const [painted, setPainted] = useState<Painted[]>([]);
  useLayoutEffect(() => {
    const svg = layer.current;
    if (!svg || !findings) return;
    const group = svg.parentElement!;
    const measure = () => {
      const next = paint(findings, readers, svg.getBoundingClientRect());
      setPainted(old => JSON.stringify(old) === JSON.stringify(next) ? old : next);
    };
    readers.changed = measure;
    measure();
    const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : undefined;
    sizes?.observe(group);
    const changes = new MutationObserver(records => {
      if (records.some(r => !svg.contains(r.target) && !svg.nextElementSibling?.contains(r.target))) measure();
    });
    changes.observe(group, { childList: true, attributes: true, subtree: true });
    group.addEventListener('scroll', measure, true);
    return () => { delete readers.changed; sizes?.disconnect(); changes.disconnect(); group.removeEventListener('scroll', measure, true); };
  }, [findings, children, readers]);
  const notes = useMemo(() => painted.flatMap(p => {
    const finding = findings?.find(f => f.id === p.id);
    return p.note && finding ? [`Agent · ${finding.label}. ${p.note}`] : [];
  }), [painted, findings]);
  return <FindingNotes.Provider value={notes}><FindingReaders.Provider value={findings?.length ? readers : undefined}>{children}
    {findings?.length ? <>
      <svg ref={layer} aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', overflow: 'hidden' }}>
        {findings.map(f => {
          const positions = painted.find(p => p.id === f.id)?.boxes;
          const label = positions?.[0];
          return <g key={f.id} data-annotation-id={f.id} stroke="var(--vzf-brand, currentColor)" strokeWidth={2} fill="none">
          {positions?.map((b, i) => f.kind === 'line' ?
            <line key={i} x1={b.left} y1={b.top} x2={b.left + (f.axis === 'y' ? b.width : 0)} y2={b.top + (f.axis === 'x' ? b.height : 0)}/> :
            b.round ? <ellipse key={i} cx={b.left + b.width / 2} cy={b.top + b.height / 2} rx={Math.max(3, b.width / 2)} ry={Math.max(3, b.height / 2)}/> :
            <rect key={i} x={b.left} y={b.top} width={Math.max(1, b.width)} height={Math.max(1, b.height)} fill={f.kind === 'band' ? 'currentColor' : 'none'} fillOpacity={0.12}/>)}
          {label && <text x={label.left + 3} y={Math.max(14, label.top - 3)} fill="currentColor" stroke="var(--vzf-surface, white)" strokeWidth={3} paintOrder="stroke" fontSize={12}>Agent · {f.label}</text>}
        </g>; })}
      </svg>
      <ul aria-label="Chart findings">{findings.map(f =>
        <li key={f.id}>Agent · {f.label} {painted.find(p => p.id === f.id)?.note}
          {onRemove && <button type="button" onClick={() => onRemove(f.id)} aria-label={'Remove finding: ' + f.label}>Remove</button>}
        </li>)}</ul>
    </> : null}
  </FindingReaders.Provider></FindingNotes.Provider>;
}
