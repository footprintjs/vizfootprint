import { layered } from 'vizfootprint/analysis';
import { accessibleDark, accessibleLight, TOKEN_VARS, tokensToCSSVars } from 'vizfootprint/theme';
import type { NetworkRendererOptions } from '../../src/contract/renderers.js';
import { autoLayout, boxNode } from '../../src/charts/index.js';
import { openBakery, type BakeryOptions } from '../../src/charts/VizNetwork/session.coverage.helpers.js';
import { captureDrawing } from '../../src/export/file.js';

export type Theme = 'light' | 'dark';
const themes = { light: tokensToCSSVars(accessibleLight), dark: tokensToCSSVars(accessibleDark) };
/** How each step of the bakery is done. One step does not say. */
const HOW = ['hand', 'hand', null, 'machine', 'hand', 'overnight', 'overnight', 'oven', 'oven', 'machine', 'hand', 'someday'];

const KINDS: NonNullable<NetworkRendererOptions['kinds']> = { hand: { label: 'By hand' }, machine: { label: 'By machine' }, overnight: { label: 'Overnight' }, someday: { label: 'Only planned', line: 'dashed', light: true } };

/** The bakery as a real session draws it: how each step is done is the kind of its edge, and one kind is only planned. */
export async function open(theme: Theme, size: { readonly width: number; readonly height: number }, { how = HOW, textScale = 1 }: { readonly how?: readonly unknown[]; readonly textScale?: number } = {}) {
  document.body.style.background = theme === 'dark' ? 'black' : 'white';
  const el = document.querySelector('main')!;
  el.style.width = `${size.width}px`;
  const { sent, view, settle, session } = await openBakery(el, {
    theme: { ...themes[theme], [TOKEN_VARS.typography.scale]: String(textScale) }, size, how, caption: 'step',
    renderer: { edgeKeyField: 'step', kinds: KINDS },
  });
  return { sent, session, settle, seek: async (id: string) => { await view.seek(id); await settle(); } };
}

/** The same bakery as boxes on a map the chart lays out. `file` is the exported picture of it. */
export async function openMap(theme: Theme, size: { readonly width: number; readonly height: number }, options: Pick<BakeryOptions, 'ends'> = {}) {
  document.body.style.background = theme === 'dark' ? 'black' : 'white';
  const el = document.querySelector('main')!;
  el.style.width = `${size.width}px`;
  const { sent } = await openBakery(el, {
    ...options, theme: themes[theme], size, how: HOW, caption: 'step', boxes: true,
    renderer: { edgeKeyField: 'step', kinds: KINDS, node: boxNode(), layout: autoLayout(layered) },
  });
  return { sent, file: () => captureDrawing(el, { warnings: [] } as never)(false) };
}
