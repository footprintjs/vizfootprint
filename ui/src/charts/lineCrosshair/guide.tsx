import { useContext, useEffect, useRef } from 'react';
import { pointerValue, type LinearScale } from '../../primitives/scales.js';
import { CrosshairContext } from './panel.js';

/** Read pointer coordinates in the same SVG space and on the same scale as the marks. */
export function CrosshairGuide({ scale, top, bottom }: { scale: LinearScale; top: number; bottom: number }) {
  const binding = useContext(CrosshairContext);
  const node = useRef<SVGGElement>(null);
  const model = binding?.model;
  const owner = binding?.owner;
  useEffect(() => {
    const svg = node.current?.ownerSVGElement;
    if (!svg || !model || !owner || !model.canDrive(owner.id)) return;
    const clear = () => model.clear(owner, 'pointer');
    const move = (event: PointerEvent) => {
      if (event.buttons || !event.isPrimary || event.pointerType === 'touch') return;
      const matrix = svg.getScreenCTM();
      if (!matrix) return clear();
      const client = svg.createSVGPoint();
      client.x = event.clientX;
      client.y = event.clientY;
      const pt = client.matrixTransform(matrix.inverse());
      if (pt.x < scale.range[0] || pt.x > scale.range[1] || pt.y < top || pt.y > bottom) return clear();
      model.pointer(owner, pointerValue(scale, pt.x));
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') clear();
    };
    svg.addEventListener('pointermove', move);
    svg.addEventListener('pointerleave', clear);
    svg.addEventListener('pointerdown', clear);
    svg.addEventListener('pointercancel', clear);
    svg.ownerDocument.addEventListener('keydown', escape);
    return () => {
      svg.removeEventListener('pointermove', move);
      svg.removeEventListener('pointerleave', clear);
      svg.removeEventListener('pointerdown', clear);
      svg.removeEventListener('pointercancel', clear);
      svg.ownerDocument.removeEventListener('keydown', escape);
    };
  }, [model, owner, scale, top, bottom]);
  if (!binding) return null;
  const x = binding.x === undefined ? undefined : scale(binding.x);
  return (
    <g ref={node} aria-hidden="true" pointerEvents="none">
      {x !== undefined && (
        <line className="vzf-line-crosshair" x1={x} x2={x} y1={top} y2={bottom} stroke="currentColor" />
      )}
    </g>
  );
}
