import { CompensatedSum } from 'vizfootprint/data';
import type { MarkScreen } from '../contract/locate.js';
import { placeable, scaleFor, type ScaleKind } from '../primitives/scales.js';

type Source =
  | { readonly value: number; readonly statistic?: never; readonly values?: never }
  | { readonly value?: never; readonly statistic: 'mean' | 'median'; readonly values: readonly (number | null)[] };

/** An independent guide on an existing numeric axis. Coordinates are local to the plot. */
export type ReferenceLineProps = Source & {
  readonly viewId: string;
  readonly axis: 'x' | 'y';
  readonly label: string;
  readonly unit: string;
  readonly width: number;
  readonly height: number;
  readonly domain: readonly [number, number];
  readonly scale?: ScaleKind;
  /** Optional reserved caption slot, in plot coordinates. x is the left edge, y the vertical centre. */
  readonly caption?: { readonly x: number; readonly y: number; readonly width: number };
  readonly screen?: MarkScreen;
};

function reading(source: Source) {
  if ('value' in source) {
    if ('values' in source || 'statistic' in source || !Number.isFinite(source.value)) return;
    return { value: source.value!, guide: 'fixed', count: undefined, missing: 0 };
  }
  const { values, statistic } = source;
  if (!Array.isArray(values) || (statistic !== 'mean' && statistic !== 'median')) return;
  const sample: number[] = [];
  for (const cell of values) {
    if (cell === null) continue;
    if (!Number.isFinite(cell)) return;
    sample.push(cell);
  }
  const count = sample.length;
  if (!count) return;
  const basis = { guide: statistic, missing: values.length - count, count };
  if (statistic === 'mean') return { ...basis, value: CompensatedSum.meanOf(sample) };
  sample.sort((a, b) => a - b);
  const mid = Math.floor(count / 2);
  return { ...basis, value: count % 2 ? sample[mid]! : CompensatedSum.meanOf([sample[mid - 1]!, sample[mid]!]) };
}

/** Never read source values without an explicit drawable domain. Never extend a host axis. */
export function reference(props: ReferenceLineProps) {
  const { axis, width, height, domain, caption, scale = 'linear' } = props;
  if ((axis !== 'x' && axis !== 'y') || !props.label.trim() || !props.viewId.trim() ||
      !Number.isFinite(width + height) || width < 48 || height < 36 ||
      (caption && (!Number.isFinite(caption.x + caption.y + caption.width) || caption.width < 32)))
    return { unavailable: 'Reference needs a named axis and room to draw.' };
  if (!Array.isArray(domain) || domain.length !== 2 || (scale !== 'linear' && scale !== 'log') ||
      !placeable(scale, domain[0]) || !placeable(scale, domain[1]) || domain[1] <= domain[0] ||
      (scale === 'log' ? Math.log10(domain[0]) === Math.log10(domain[1]) : !Number.isFinite(domain[1] - domain[0])))
    return { unavailable: 'Reference needs an increasing domain on the displayed scale.' };
  const data = reading(props);
  if (!data) return { unavailable: 'No valid reference measurement.' };
  const { value } = data;
  if (value < domain[0] || value > domain[1]) return { unavailable: 'Reference is outside the displayed range.' };
  const position = axis === 'x'
    ? scaleFor(scale)(domain[0], domain[1], 0, width)
    : scaleFor(scale)(domain[0], domain[1], height, 0);
  const at = position(value);
  if (!Number.isFinite(at)) return { unavailable: 'The scale cannot place this reference.' };
  return { data, at, scale };
}
