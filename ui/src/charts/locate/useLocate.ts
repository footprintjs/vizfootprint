/**
 * THE CHART'S SIDE OF THE PORT. A chart given `locate` attaches one answerer
 * when it mounts and detaches it when it unmounts; the answerer reads the
 * scales of the chart's last committed render, and only when a host asks.
 *
 * A chart given no port does nothing here: no answerer is attached, nothing is
 * kept, and its scales are never read for this.
 *
 * An answerer only reads. A chart with a view of its own to scroll (a table's
 * frame) may also hand a revealer, the port's one step that moves anything
 * (`../../contract/locate.ts` · `reveal`).
 */
import { useFindingReader } from '../../annotations/context.js';
import { placeFinding, unplaced } from '../../annotations/geometry.js';
import { useLayoutEffect, useRef } from 'react';
import { noPlace, type LocatePort, type LocateQuestion, type Locator, type Place, type Revealer } from '../../contract/locate.js';
import { answerIn, type PlotGeometry } from './answer.js';
import { screenMapOf, toPage, type MeasuredSvg } from './viewport.js';

/**
 * Attach `locator` to `port` for as long as the chart is mounted with it. Only a
 * COMMITTED render answers: the locator is taken in the commit phase, never
 * while rendering, because React may render and then throw the render away or
 * hold it back (a transition that suspends keeps the old chart on the page).
 * So a question asked between a render and its commit is answered by the last
 * committed render, which is the one on the page. With no port nothing is
 * attached or kept. A `revealer`, when given, is taken the same way and
 * attached beside the answerer.
 */
export function useLocator(port: LocatePort | undefined, locator: Locator, revealer?: Revealer): void {
  const committed = useRef<{ readonly locator: Locator; readonly revealer: Revealer | undefined } | undefined>(undefined);
  const reveals = revealer !== undefined;
  // no dependency list: every commit hands over the locator (and revealer) of the render it committed
  useLayoutEffect(() => {
    if (port !== undefined) committed.current = { locator, revealer };
  });
  useLayoutEffect(() => {
    if (port === undefined) return undefined;
    // the effect above ran first in this commit (React runs one component's effects in order), so the answerer always holds a locator
    const answer: Locator = (question) => committed.current!.locator(question);
    return reveals ? port.attach(answer, (question) => committed.current!.revealer?.(question)) : port.attach(answer);
  }, [port, reveals]);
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
  useFindingReader(finding => {
    const map = svg.current && screenMapOf(svg.current);
    return map ? placeFinding(finding, geometry(), map) : unplaced();
  });
  useLocator(port, (question) => locateInPlot(svg.current, geometry, question));
}
