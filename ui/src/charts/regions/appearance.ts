import { amountText } from '../../primitives/amount.js';
import { EMPTY_FILL, rampStep } from '../../primitives/scales.js';
import type { VizMapProps } from '../VizMap.js';

export function regionAppearance(
  kind: VizMapProps['valueKind'], unit: string, max: number, value?: number, duplicate?: boolean,
) {
  if (value !== undefined && (value > 0 || kind === 'metric')) {
    const step = value === 0 ? 1 : rampStep(value, max);
    return { filled: true, fill: `var(--vzf-seq-${step})`, label: amountText(value, unit) };
  }
  const label = duplicate ? 'duplicate measurements' : kind === 'metric' ? 'no measurement' : `no ${unit}`;
  return { filled: false, fill: EMPTY_FILL, label };
}
