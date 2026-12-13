import { useMemo, useState } from 'react';
import type { VizFrameLayer } from './VizFrame.js';

/** Minimum space below the shared guide. Static markup uses the same starting size. */
export const CAPTION_ROOM = 32;

/** Measure the wrapping text inside the strip, never the strip whose height we set. */
export function useCaptionRoom(words: string | undefined, width: number, height: number) {
  const [measured, setMeasured] = useState<{ width: number; words?: string; needed: number }>();
  const ref = useMemo(() => {
    let observer: ResizeObserver | undefined;
    return (text: HTMLSpanElement | null) => {
      observer?.disconnect();
      if (!text) return;
      const measure = () => {
        const needed = Math.max(CAPTION_ROOM, text.offsetHeight);
        setMeasured(old => old?.width === width && old.words === words && old.needed === needed
          ? old : { width, words, needed });
      };
      measure();
      if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(measure);
        observer.observe(text);
      }
    };
  }, [width, words]);
  const needed = measured?.width === width && measured.words === words ? measured.needed : CAPTION_ROOM;
  // Very long field names can fill the entire cell. Keep the note scrollable in that case.
  const room = Math.min(needed, Math.max(CAPTION_ROOM, Math.floor(height / 2)));
  return { ref, room, scrolls: needed > room };
}

/** The same declaration order and caption convention that assign the two axis hues. */
export function scaleDetails(layers: readonly VizFrameLayer[], words: string | undefined) {
  const sides = layers.filter(layer => layer.ownY);
  if (sides.length !== 2) return;
  const left = sides[0]!, right = sides[1]!;
  return {
    yScales: words === undefined ? 'shared' : 'independent',
    leftLayer: left.layerId, leftField: left.yChannel?.field, leftUnit: left.yChannel?.unit,
    rightLayer: right.layerId, rightField: right.yChannel?.field, rightUnit: right.yChannel?.unit,
    caution: words,
  };
}
