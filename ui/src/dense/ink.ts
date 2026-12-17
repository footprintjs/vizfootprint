import { slateLight } from '../theme/presets.js';
import { TOKEN_VARS } from '../theme/tokens.js';

// Use the same inherited token and bare-chart fallback on all surfaces. On
// canvas, CSS resolves even nested var() references via the color property.
export const ink = `var(${TOKEN_VARS.colors.groupBlue}, ${slateLight.colors.groupBlue})`;

export interface Painter {
  paint(color: string): boolean;
  dispose?(): void;
}

/** Follow the theme of this mount, including host variables declared above a
 * nested VizTheme. Neither sibling charts nor the selection overlay wake it. */
export function watchInk(node: HTMLCanvasElement, painter: Painter, fail: () => void) {
  const view = node.ownerDocument.defaultView!;
  let last: string | undefined;
  function refresh() {
    const color = view.getComputedStyle(node).color;
    if (color === last) return;
    last = color;
    if (!painter.paint(color)) fail();
  }
  const changes = new view.MutationObserver(refresh);
  for (let el: Element | null = node; el; el = el.parentElement) {
    changes.observe(el, { attributes: true });
  }
  const mode = view.matchMedia?.('(prefers-color-scheme: dark)');
  mode?.addEventListener('change', refresh);
  refresh();
  return () => {
    changes.disconnect();
    mode?.removeEventListener('change', refresh);
    painter.dispose?.();
  };
}

/** Computed sRGB colors take the common path without a pixel read. Let the
 * browser convert other color spaces into the WebGL canvas's default sRGB. */
export function channels(doc: Document, color: string) {
  const rgb = /^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([.\d]+))?\)$/.exec(color);
  if (rgb) return [Number(rgb[1]) / 255, Number(rgb[2]) / 255, Number(rgb[3]) / 255, Number(rgb[4] ?? 1)];
  const pixel = doc.createElement('canvas');
  pixel.width = pixel.height = 1;
  const ctx = pixel.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1, 1);
  return Array.from(ctx.getImageData(0, 0, 1, 1).data, byte => byte / 255);
}
