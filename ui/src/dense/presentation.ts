import type { DenseSummary } from 'vizfootprint/dense';
import type { LiveStatus } from 'vizfootprint/live';

export type Surface = 'svg' | 'canvas' | 'webgl' | 'offscreen';
export type DenseRenderer = Surface | 'auto';

export function surfaceFor(renderer: DenseRenderer, count: number, failed?: Surface): Surface {
  if (!['svg', 'canvas', 'webgl', 'offscreen', 'auto'].includes(renderer)) throw new TypeError('Unknown dense renderer');
  let surface = renderer === 'auto' ? (count > 2000 ? 'canvas' : 'svg') : renderer;
  if ((surface === 'webgl' || surface === 'offscreen') && (failed === surface || failed === 'canvas')) surface = 'canvas';
  if (surface === 'canvas' && failed === 'canvas') return 'svg';
  return surface;
}

function samplingLabel(mode: DenseSummary['sampling']) {
  switch (mode) {
    case 'none': return 'unsampled';
    case 'm4':
    case 'bucket-envelope': return 'budgeted envelope sampling';
    case 'm4-pixel': return 'M4 per pixel column';
    default: return mode + ' sampling';
  }
}

export function denseMessage(label: string, summary: DenseSummary, highlighted: number, busy: boolean, status?: LiveStatus) {
  if (busy) return label + ', drawing version ' + summary.version;
  const waiting = status?.missing ? ', waiting for version ' + status.missing + ', ' + status.pending + ' buffered' : '';
  return label + ', version ' + summary.version + ', ' + summary.drawn + ' of ' + summary.input +
    ' points, ' + summary.gaps + ' missing, ' + samplingLabel(summary.sampling) + ', ' + highlighted + ' highlighted' + waiting;
}
