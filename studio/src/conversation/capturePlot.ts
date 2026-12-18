/** A host must authorize the figure before mounting it, then invalidate
 * outstanding work on withdrawal and recheck access before sharing. */
export interface ConversationCaptureOptions {
  readonly signal?: AbortSignal;
  /** Additional emphasis on the mounted marks or measured table cells. */
  readonly highlighted?: (element: Element) => boolean;
  /** Six-digit hex colour for additional emphasis. */
  readonly highlightColor?: string;
}

const svgNS = 'http://www.w3.org/2000/svg';
const shapes = new Set(['svg', 'g', 'line', 'path', 'rect', 'circle', 'text', 'tspan']);
const marks = '.vzf-barrect, .vzf-histbar, .vzf-line-dot, .vzf-line-path, .vzf-dot';
const geometry = ['x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'd',
  'dx', 'dy', 'transform', 'textLength', 'lengthAdjust', 'text-anchor'];
const paints = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap',
  'stroke-linejoin', 'stroke-dasharray', 'opacity'];
const lettering = ['font-family', 'font-size', 'font-weight', 'font-style', 'text-anchor', 'dominant-baseline'];
const scale = 2;

function unavailable(): never {
  throw new Error('Cannot capture this plot in full. Use one complete, mounted, read-only conversation figure.');
}

/** Copy only native chart geometry, appearance and visible labels. Never
 * serialize the live document, event handlers, links or hidden tooltips. */
function drawing(source: SVGSVGElement, options: ConversationCaptureOptions, color: string) {
  const bounds = source.getAttribute('viewBox')?.trim().split(/[ ,]+/).map(Number);
  if (!source.querySelector(marks) || bounds?.length !== 4 || bounds[0] !== 0 || bounds[1] !== 0 ||
      !(bounds[2]! > 0 && bounds[3]! > 0)) unavailable();
  let remaining = 12000;
  let budget = 4_000_000;
  function copy(node: Element, depth: number): SVGElement {
    const kind = node.localName;
    if (depth > 24 || --remaining < 0 || node.namespaceURI !== svgNS ||
        !shapes.has(kind) || (depth > 0 && kind === 'svg')) unavailable();
    const target = document.createElementNS(svgNS, kind);
    const style = getComputedStyle(node);
    const text = kind === 'text' || kind === 'tspan';
    function put(key: string, value: string | null) {
      if (!value) return;
      budget -= value.length;
      if (budget < 0 || /url\s*\(|\\/i.test(value)) unavailable();
      target.setAttribute(key, value);
    }
    if (style.display === 'none' || node.getAttribute('display') === 'none') {
      target.setAttribute('display', 'none');
      return target;
    }
    for (const name of geometry) put(name, node.getAttribute(name));
    for (const name of paints) {
      const raw = node.getAttribute(name);
      if (raw && /url\s*\(/i.test(raw)) unavailable();
      put(name, style.getPropertyValue(name) || raw);
    }
    if (text) for (const name of lettering) put(name, style.getPropertyValue(name));
    if (node.matches(marks) && options.highlighted?.(node)) {
      put('stroke', color);
      put('stroke-width', '3');
    }
    // A point brush has zero area. Expand only the exported decoration.
    if (node.matches('rect.vzf-brush[data-brush="in-force"][width="0"][height="0"]')) {
      for (const axis of ['x', 'y']) put(axis, String(Number(node.getAttribute(axis)) - 10));
      put('width', '20'); put('height', '20'); put('rx', '10');
    }
    for (const child of node.childNodes) {
      if (child.nodeType === 1) {
        const element = child as Element;
        if (element.localName !== 'title') target.append(copy(element, depth + 1));
      } else if (text && child.nodeType === 3) {
        const label = (child as Text).data;
        budget -= label.length;
        if (budget < 0) unavailable();
        target.append(label);
      }
    }
    return target;
  }
  const picture = copy(source, 0);
  const box = source.getBBox?.() ?? { x: 0, y: 0, width: 0, height: 0 };
  // Include overhanging labels and leave room for stroke at either end.
  const left = Math.floor(Math.min(0, box.x)) - 6;
  const top = Math.floor(Math.min(0, box.y)) - 6;
  const width = Math.ceil(Math.max(bounds[2]!, box.x + box.width)) + 6 - left;
  const height = Math.ceil(Math.max(bounds[3]!, box.y + box.height)) + 6 - top;
  picture.setAttribute('viewBox', [left, top, width, height].join(' '));
  picture.setAttribute('width', String(width * scale));
  picture.setAttribute('height', String(height * scale));
  return { width, height, picture };
}

async function paintSvg(ctx: CanvasRenderingContext2D, picture: SVGElement, signal?: AbortSignal) {
  const markup = new XMLSerializer().serializeToString(picture);
  if (markup.length > 6_000_000) unavailable();
  const image = document.createElement('img');
  const retire = () => image.removeAttribute('src');
  signal?.addEventListener('abort', retire, { once: true });
  const timeout = window.setTimeout(retire, 10000);
  try {
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(markup);
    await image.decode().catch(error => { signal?.throwIfAborted(); throw error; });
    signal?.throwIfAborted();
    ctx.drawImage(image, 0, 0);
  } finally {
    signal?.removeEventListener('abort', retire);
    window.clearTimeout(timeout);
    retire();
  }
}

/** The matrix is a scrollable table. Measure every label and reproduce
 * all cells, including unmeasured pairs outside the viewport. */
function matrix(ctx: CanvasRenderingContext2D, table: HTMLTableElement, options: ConversationCaptureOptions, color: string) {
  const count = table.rows.length;
  const columns = table.rows[0]?.cells.length ?? 0;
  if (!table.caption || count < 2 || columns < 2 || count > 50 || columns > 32) unavailable();
  const widths = Array<number>(columns).fill(0);
  const cellsByRow = [[table.caption], ...Array.from(table.rows, row => {
    if (row.cells.length !== columns) unavailable();
    return Array.from(row.cells);
  })];
  const rows = cellsByRow.map(cells => cells.map((cell, j) => {
    const label = cell.textContent;
    if (!label || cell.childElementCount || label.length > 256) unavailable();
    const style = getComputedStyle(cell);
    const data = cell.localName === 'td';
    const font = (data ? '400' : '600') + ' 14px ' + (style.fontFamily || 'sans-serif');
    ctx.font = font;
    widths[j] = Math.max(widths[j]!, Math.ceil(ctx.measureText(label).width) + 24);
    const linked = data && cell.textContent !== 'No measurement' && options.highlighted?.(cell);
    return { label, font, style, linked };
  }));
  const used = widths.reduce((a, b) => a + b);
  const width = Math.max(660, used);
  const height = rows.length * 38;
  function render() {
    ctx.scale(scale, scale);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    rows.forEach((row, i) => {
      let x = 0;
      const y = i * 38;
      row.forEach(({ label, font, style, linked }, j) => {
        const span = i ? widths[j]! + (width - used) / columns : width;
        ctx.fillStyle = style.backgroundColor;
        ctx.fillRect(x + 2, y + 2, span - 4, 34);
        if (linked || (parseFloat(style.borderTopWidth) > 0 && style.borderTopColor !== 'rgba(0, 0, 0, 0)')) {
          ctx.strokeStyle = linked ? color : style.borderTopColor;
          ctx.lineWidth = linked ? 3 : 2;
          ctx.strokeRect(x + 3, y + 3, span - 6, 32);
        }
        ctx.font = font;
        ctx.fillStyle = style.color;
        ctx.fillText(label, x + span / 2, y + 19);
        x += span;
      });
    });
  }
  return { width, height, render };
}

/** Capture the single plot inside a mounted read-only conversation article
 * as a PNG data URL. The host supplies authorized captions separately. */
export async function captureConversationPlot(article: HTMLElement, options: ConversationCaptureOptions = {}): Promise<string> {
  const { signal, highlightColor = '#15cdb8' } = options;
  signal?.throwIfAborted();
  const plots = article.querySelectorAll<SVGSVGElement | HTMLTableElement>('svg.vzf-chart, table');
  const plot = plots[0];
  if (!article.isConnected || plots.length !== 1 || !/^#[0-9a-f]{6}$/i.test(highlightColor) ||
      plot!.getAttribute('aria-busy') === 'true') unavailable();
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) unavailable();
  const plan = plot!.localName === 'svg' ? drawing(plot as SVGSVGElement, options, highlightColor)
    : matrix(ctx, plot as HTMLTableElement, options, highlightColor);
  const { width, height } = plan;
  if (!(width > 0 && height > 0 && width <= 2048 && height <= 2048 && width * height <= 2_000_000)) unavailable();
  canvas.width = width * scale;
  canvas.height = height * scale;
  try {
    ctx.fillStyle = getComputedStyle(article).backgroundColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if ('picture' in plan) await paintSvg(ctx, plan.picture, signal);
    else plan.render();
    signal?.throwIfAborted();
    if (!article.isConnected || !article.contains(plot!)) unavailable();
    const png = canvas.toDataURL('image/png');
    if (!png.startsWith('data:image/png;base64,') || png.length > 8_000_000) unavailable();
    return png;
  } finally {
    canvas.width = canvas.height = 0;
  }
}
