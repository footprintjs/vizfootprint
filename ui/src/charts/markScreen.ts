/** Private bindings for the actual dots, cells, regions and hit columns in a committed chart. */
import { useMemo, useRef } from 'react';
import { copyBar, MAX_SCREEN_ROWS, type MarkFrame, type MarkScreen, type ScreenMark } from '../contract/locate.js';
import { useIsomorphicLayoutEffect } from '../primitives/useIsomorphicLayoutEffect.js';

export interface DrawnMark {
  readonly address: readonly (number | string | undefined)[];
  readonly numericBin?: ScreenMark['numericBin'];
  readonly label: string;
  readonly measure: number;
  readonly outline: ScreenMark['outline'];
  readonly plain?: ScreenMark['plain'];
  readonly mean?: ScreenMark['mean'];
  /** Several rows can supply a single mean. */
  readonly rows?: number;
  /** A scrollable chart can clip a mark between reads without a render. */
  readonly inView?: (element: Element) => boolean;
}

/**
 * A ref receives its element only if React commits the mark. In particular,
 * later draw slices are absent and a reused slice keeps its original refs.
 * Copy only the display facts, never a datum, source row or hover id list.
 */
function markRefs() {
  const entries = new Map<Element, DrawnMark>();
  const bind = (fact: DrawnMark) => {
    let current: Element | null = null;
    return (element: Element | null): void => {
      if (current) entries.delete(current);
      if (element) entries.set(element, fact);
      current = element;
    };
  };
  return { entries, bind };
}

/**
 * Read in current DOM order, including after a sort. Only elements registered
 * by this chart can contribute, even if a host supplies identical markup.
 * The frame's own layer id is private, like the rest of the address.
 */
export function useMarkScreen(
  screen: MarkScreen | undefined, root: { readonly current: Element | null },
  scope: readonly (string | undefined)[], total: number, refusal?: 'ambiguous' | 'unsupported' | 'context_too_large',
) {
  const refs = useMemo(() => screen && markRefs(), [screen]);
  const blocked = total > MAX_SCREEN_ROWS ? 'context_too_large' : refusal;
  const committed = useRef<() => MarkFrame | undefined>(undefined);
  useIsomorphicLayoutEffect(() => {
    if (!refs) return;
    committed.current = () => {
      const element = root.current;
      if (!element) return undefined;
      if (blocked) return { element, marks: blocked, omitted: 0 };
      const layer = element.closest('.vzf-frame-layer')?.getAttribute('data-layer');
      const marks: ScreenMark[] = [];
      const used = new Set<string>();
      let omitted = total;
      // Only visit registered marks. A sparse heatmap may paint far more
      // background cells than it received values.
      for (const [node, fact] of refs.entries) {
        if (!element.contains(node) || fact.inView?.(node) === false) continue;
        const key = JSON.stringify([scope, layer, fact.address]);
        if (used.has(key)) return { element, marks: 'ambiguous', omitted: 0 };
        used.add(key);
        marks.push({ ...copyBar(fact), key, element: node, ...(fact.numericBin && { numericBin: fact.numericBin }) });
        omitted -= fact.rows ?? 1;
      }
      marks.sort((a, b) => a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
      return { element, marks, omitted };
    };
    screen!.changed?.();
  });
  useIsomorphicLayoutEffect(() => {
    if (!screen) return;
    let active = true;
    const detach = screen.attach(() => active ? committed.current!() : undefined);
    return () => {
      active = false;
      detach();
    };
  }, [screen]);
  return blocked ? undefined : refs?.bind;
}

/** Only the mark's own outline, never a hover, keyboard focus or dimming. */
export function markOutline(selected: boolean, excluded = false): ScreenMark['outline'] {
  return selected ? (excluded ? 'excluded' : 'selected') : 'none';
}
