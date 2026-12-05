import type { JSX } from 'react';
import { measureEndInk } from './ink.js';
import { placeCaptions, type PlotBox } from '../scatterLabels/layout.js';

interface PlottedPoint { readonly at: number; readonly mean: number }
interface PlottedSeries {
  readonly name?: string;
  readonly runs: readonly (readonly PlottedPoint[])[];
}

export function lineEndLabels(
  series: readonly PlottedSeries[],
  hasDots: boolean,
  x: (at: number) => number,
  y: (mean: number) => number,
  plot: PlotBox,
) {
  const ends = series.flatMap(({ name, runs }) => {
    if (!name?.trim()) return [];
    // A singleton without a marker draws nothing. Its preceding run may still have a visible end.
    let end: PlottedPoint | undefined;
    for (const run of runs) {
      if (run.length >= (hasDots ? 1 : 2)) end = run.at(-1);
    }
    if (!end) return [];
    return [{ text: name, x: x(end.at), y: y(end.mean), kept: true }];
  });
  const captions = placeCaptions(ends, plot);
  return ends.map(({ text }, index) => ({ name: text, caption: captions[index] }));
}

export function LineEndLabels({ labels, plot }: { labels: ReturnType<typeof lineEndLabels>; plot: PlotBox }): JSX.Element {
  return <g aria-hidden="true" pointerEvents="none" ref={group => measureEndInk(group, plot)}>
    {labels.map(({ name, caption }) => caption && <text key={name} className="vzf-line-end-label"
      style={{ pointerEvents: 'none' }} textAnchor="middle" x={caption.x + caption.width / 2} y={caption.y}
      textLength={caption.width} lengthAdjust="spacingAndGlyphs">{name}</text>)}
  </g>;
}
