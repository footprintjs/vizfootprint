import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { layered, type NetworkLayout } from 'vizfootprint/analysis';
import { accessibleDark, accessibleLight, tokensToCSSVars } from 'vizfootprint/theme';
import { autoLayout, boxNode, VizNetwork } from '../../src/charts/index.js';
import { openBakery } from '../../src/charts/VizNetwork/session.coverage.helpers.js';
import { locatePort } from '../../src/contract/locate.js';

export type Theme = 'light' | 'dark';
export interface Size { readonly width: number; readonly height: number }
const themes = { light: tokensToCSSVars(accessibleLight), dark: tokensToCSSVars(accessibleDark) };

/** Beside `layered` one whose first box stands at the top, far to the right of an empty corner. */
const far: NetworkLayout = { name: 'far', place: ({ nodes }) => nodes.map((_, i) => (i === 0 ? { x: 2000, y: 0 } : { x: 250 * i, y: 150 * i })) };
const layouts = { layered, far };

/** The bakery as boxes on a map the chart lays out: a real session on two tables that hold no position. */
export async function bakery(theme: Theme, size: Size, layout: keyof typeof layouts = 'layered') {
  document.body.style.background = theme === 'dark' ? 'black' : 'white';
  const el = document.querySelector('main')!;
  el.style.width = `${size.width}px`;
  const { sent, session, settle } = await openBakery(el, { boxes: true, theme: themes[theme], size, renderer: { node: boxNode(), layout: autoLayout(layouts[layout]), edgeKeyField: 'step' } });
  return { sent, session, settle };
}

/** Eight boxes from top to bottom in a small chart of its own, and what its port says of each: on the page, or why not. */
export function asked(): readonly (true | string)[] {
  const port = locatePort(), steps = Array.from({ length: 8 }, (_, i) => `step ${i}`);
  const root = createRoot(document.querySelector('main')!.appendChild(document.createElement('div')));
  flushSync(() => root.render(
    <VizNetwork
      keyField="step" node={boxNode()} layout={autoLayout(layered)} locate={port} width={200} height={150} directed
      nodes={steps.map((id) => ({ id, x: NaN, y: NaN }))} edges={steps.slice(1).map((target, i) => ({ source: steps[i]!, target, sx: NaN, sy: NaN, tx: NaN, ty: NaN }))}
    />,
  ));
  const says = steps.map((id) => { const place = port.locate({ kind: 'mark', mark: { by: 'row', id } }); return place.found || place.reason; });
  root.unmount();
  return says;
}
