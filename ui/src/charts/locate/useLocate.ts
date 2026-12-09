/**
 * THE CHART'S SIDE OF THE PORT. A chart given `locate` attaches one answerer
 * when it mounts and detaches it when it unmounts; the answerer reads the
 * chart's latest scales only when a host asks.
 *
 * A chart given no port does nothing here: no answerer is attached, nothing is
 * kept, and its scales are never read for this.
 */
import { useLayoutEffect, useRef } from 'react';
import { noPlace, type LocatePort, type LocateQuestion, type Locator, type Place } from '../../contract/locate.js';
import { answerIn, type PlotGeometry } from './answer.js';
import { screenMapOf, toPage, type MeasuredSvg } from './viewport.js';

/**
 * Attach `locator` to `port` for as long as the chart is mounted with it. The
 * newest render's locator answers; with no port nothing is attached or kept.
 */
export function useLocator(port: LocatePort | undefined, locator: Locator): void {
  const latest = useRef<Locator | undefined>(undefined);
  latest.current = port === undefined ? undefined : locator;
  useLayoutEffect(() => {
    if (port === undefined) return undefined;
    // a question asked between a render and its commit is answered by the render before it, which is the one on the page
    return port.attach((question) => latest.current!(question));
  }, [port]);
}

/**
 * Answer one question for a chart drawn in an SVG element: `no-plot` when the
 * element is not there (the chart was refused), `not-laid-out` when it takes no
 * room, otherwise the geometry applied and carried to the page.
 */
export function locateInPlot(svg: MeasuredSvg | null, geometry: () => PlotGeometry, question: LocateQuestion): Place {
  if (svg === null) return noPlace(question, 'no-plot');
  const map = screenMapOf(svg);
  if (map === undefined) return noPlace(question, 'not-laid-out');
  const answer = answerIn(geometry(), question);
  return answer.found ? toPage(map, answer) : noPlace(question, answer.reason);
}

/** The usual hook for an SVG chart: attach, and answer from the element and the geometry read at the moment of asking. */
export function usePlotLocator(port: LocatePort | undefined, svg: { readonly current: MeasuredSvg | null }, geometry: () => PlotGeometry): void {
  useLocator(port, (question) => locateInPlot(svg.current, geometry, question));
}
