/** The optional bar reader shares the committed plot's bands, selection and scales. */
import { useRef } from 'react';
import { MAX_BARS, MAX_SCREEN_ROWS, noPlace, type BarFrame, type BarScreen, type ScreenBar } from '../contract/locate.js';
import type { SelfSelectedSet } from '../contract/selection.js';
import { slotValues, type SlotRow } from '../primitives/slotValues.js';
import { inSet } from '../primitives/useSelection.js';
import type { BarDatum } from './barProps.js';
import { locateInPlot, type PlotGeometry } from './locate/index.js';
import { useIsomorphicLayoutEffect } from '../primitives/useIsomorphicLayoutEffect.js';

interface BarPlot {
  readonly viewId: string;
  readonly field: string;
  readonly grouped: boolean;
  readonly total: number;
  readonly data: readonly BarDatum[];
  readonly bands: readonly { readonly category: string; readonly datum: BarDatum | undefined }[];
  readonly slotRows: readonly SlotRow[];
  readonly set: SelfSelectedSet;
  readonly rejected: number;
  readonly min: number;
  readonly max: number;
  readonly geometry: () => PlotGeometry;
}

/** A category locator must address exactly one rendered bar and one unambiguous slot. */
function screenBars({ grouped, total, data, bands, slotRows, set, min, max, rejected }: BarPlot, bound: number): BarFrame['bars'] {
  if (grouped || rejected > 0) return 'unsupported';
  if (total > bound || bands.length > bound || slotRows.length > bound || set.values.length > bound) return 'context_too_large';
  // A frame can collapse duplicate input categories or repeat a position of its own.
  if (new Set(data.map(d => d.category)).size !== data.length || new Set(bands.map(b => b.category)).size !== bands.length) return 'ambiguous';
  const bars: ScreenBar[] = [];
  for (const { category, datum } of bands) {
    if (datum === undefined) continue;
    if (typeof category !== 'string' || (typeof datum.count !== 'number' && typeof datum.count !== 'string')) return 'unsupported';
    if (slotValues([category], slotRows).length !== 1) return 'ambiguous';
    const measure = Number(datum.count);
    if (measure < min || measure > max) return 'unsupported';
    const outline = inSet(category, set) ? (set.exclude ? 'excluded' : 'selected') : 'none';
    bars.push({ label: category, measure, outline });
  }
  return bars;
}

/**
 * A caller may reuse a mutable datum before it repaints. The locator reads
 * that datum at the time of the question. Remember the bounded inputs that
 * were painted and refuse either read if that geometry has since changed.
 */
function capture(plot: BarPlot, bound: number) {
  const bars = screenBars(plot, bound);
  const inputs = typeof bars === 'string' ? [] : plot.data.map(d => ({ datum: d, category: d.category, count: d.count }));
  const unchanged = () => inputs.every(({ datum, category, count }) => datum.category === category && Object.is(datum.count, count));
  return { ...plot, bars, unchanged };
}

/** Register once per mount. Like useLocator, publish only the render that actually committed. */
export function useBarScreen(screen: BarScreen | undefined, svg: { readonly current: SVGSVGElement | null }, plot: BarPlot): void {
  const rendered = screen === undefined ? undefined : capture(plot, screen.pages ? MAX_SCREEN_ROWS : MAX_BARS);
  const committed = useRef<typeof rendered>(undefined);
  useIsomorphicLayoutEffect(() => {
    committed.current = rendered;
    screen?.changed?.();
  });
  useIsomorphicLayoutEffect(() => {
    if (screen === undefined) return;
    let active = true;
    const detach = screen.attach(() => {
      const element = svg.current;
      if (!active || element === null) return undefined;
      const current = committed.current!;
      if (!current.unchanged()) return undefined;
      const { bars } = current;
      return {
        viewId: current.viewId, field: current.field, element, bars,
        omitted: typeof bars === 'string' ? 0 : current.total - bars.length,
        locate: question => active && current === committed.current && current.unchanged()
          ? locateInPlot(element, current.geometry, question)
          : noPlace(question, 'not-drawn'),
      };
    });
    return () => {
      active = false;
      detach();
    };
  }, [screen, svg]);
}
