import { drawsIntervalBrush, drawsZeroGuide, mayTakeFirstScale } from 'vizfootprint/def';
import { numberText } from '../../primitives/amount.js';
import type { LayeredLayerSpec } from './spec.js';
import type { ColumnScale, LayerCheck, LayerFacts } from './types.js';

/**
 * THE DEFINITION DOOR'S LAWS, AS A FIRST-PARTY ADAPTER STATES THEM. Which
 * scales a mark brushes over, where it draws a zero guide and which edge of a
 * two-scale frame it may take are each owned by one predicate in
 * `vizfootprint/def`, asked by the definition door too. An adapter reads them
 * from there, so the door and the frame still give one answer.
 */
const SCALES: readonly ColumnScale[] = Object.freeze(['quantitative', 'temporal', 'categorical']);

/** The column scales a declared `interval` drag of this kind can be drawn over (`drawsIntervalBrush`). */
export function brushScalesOf(kind: string): readonly ColumnScale[] {
  return SCALES.filter((scale) => drawsIntervalBrush(kind, scale));
}

/** The channels this kind draws a zero guide on (`drawsZeroGuide`). */
export function zeroGuideChannelsOf(kind: string, channels: LayerFacts['channels']): readonly string[] {
  return [channels.x, channels.y].filter((channel) => drawsZeroGuide(kind, channel));
}

/** The edge of a two-scale frame a mark that is not a position mark may take: the first, where `mayTakeFirstScale` allows it, or neither. */
export function lengthSideOf(kind: string, channels: LayerFacts['channels']): LayerFacts['ySide'] {
  return mayTakeFirstScale(kind, channels.y) ? 'first' : 'none';
}

/** A first-party kind reads the spec bag as it is: nothing in it is refused today. */
export function acceptAsGiven(spec: LayeredLayerSpec): LayerCheck<LayeredLayerSpec> {
  return { spec };
}

/** A count in words, for a layer's `describe`: `no bars`, `one bar`, `3 bars`. */
export function countWords(count: number, one: string, many: string): string {
  if (count === 1) return one;
  return `${count === 0 ? 'no' : numberText(count)} ${many}`;
}
