import type { FrameLayerDraw, VizFrameProps } from './VizFrame.js';
import { scaleFor } from '../primitives/scales.js';

// The overlay already resolves the layers' shared bounds (including the count baseline).
// Resolve the final scale too. Never offer the log scale's dummy axis as measured data.
export function referencePlot(frame: VizFrameProps, { width, height, domain }: FrameLayerDraw) {
  function span(axis: 'x' | 'y') {
    const bounds = domain[axis];
    if (!bounds?.every(Number.isFinite) || frame[axis]?.scale === 'categorical') return;
    const scale = domain.transform?.[axis];
    if (scale === 'log' && bounds[1] <= 0) return;
    return scaleFor(scale)(...bounds, 0, 1).domain;
  }
  return { width, height, domain: { ...domain, x: span('x'), y: span('y') } };
}
