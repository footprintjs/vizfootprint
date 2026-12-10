import type { BoundRenderer } from '../contract/bind.js';
import type { RenderState } from '../contract/types.js';
import { withPaintReceipt } from '../contract/paintReceipt.js';
import { captureDrawing } from './file.js';
import { hostBasis, type ChartProvenance } from './provenance.js';
import { observeMount } from './unchangedMount.js';

const paintBrand = Symbol('completed chart paint');
export interface ChartPaint { readonly [paintBrand]: true }
export interface ChartExportFrame { readonly state: RenderState; readonly provenance: ChartProvenance }
export interface ExportRenderer extends BoundRenderer {
  updateForExport(frame: ChartExportFrame): ChartPaint;
}
export interface ChartExportOptions { readonly paint: ChartPaint; readonly format: 'svg'; readonly caption?: boolean }

const readers = new WeakMap<ExportRenderer, (options: ChartExportOptions) => string>();
const unavailable = () => new Error('This renderer has no current matching chart paint.');

export function exportView(view: ExportRenderer, options: ChartExportOptions): string {
  const read = readers.get(view);
  if (!read) throw unavailable();
  return read(options);
}

/** The bound view stays private. Both update paths retire the previous paint before any caller reads. */
export function exportBinding(bound: BoundRenderer, element: Element, release: () => void): ExportRenderer {
  let current: { handle: ChartPaint; draw: ReturnType<typeof captureDrawing>; mount: ReturnType<typeof observeMount> } | undefined;
  let generation = 0;
  let updating = false;
  let disposed = false;

  function retire() {
    generation++;
    current?.mount.disconnect();
    current = undefined;
  }
  function update<T>(work: (check: () => void) => T): T {
    retire();
    if (disposed || updating) throw unavailable();
    updating = true;
    const started = generation;
    const check = () => { if (generation !== started) throw unavailable(); };
    try {
      const result = work(check);
      check();
      return result;
    } finally {
      updating = false;
      if (disposed) unmount();
    }
  }
  function unmount() {
    try { bound.unmount(); } finally { release(); }
  }
  const view: ExportRenderer = {
    ...bound,
    update(state) { return update(() => bound.update(state)); },
    updateForExport(frame) {
      return update(check => {
        // Read caller-owned properties before drawing. A getter can re-enter even when React draws no new DOM.
        const before = observeMount(element);
        let basis: ReturnType<typeof hostBasis>;
        let state: RenderState;
        try {
          basis = hostBasis(bound.viewId, frame.provenance);
          state = frame.state;
          before.assertUnchanged();
          check();
        } finally { before.disconnect(); }
        const result = withPaintReceipt(element, () => bound.update(state));
        if (!result.ok) throw new Error(result.gap.detail);
        check();
        const mount = observeMount(element);
        try {
          const draw = captureDrawing(element, basis);
          mount.assertUnchanged();
          check();
          const handle: ChartPaint = Object.freeze({ [paintBrand]: true as const });
          current = { handle, draw, mount };
          return handle;
        } catch (error) {
          mount.disconnect();
          throw error;
        }
      });
    },
    unmount() {
      if (disposed) return;
      disposed = true;
      retire();
      if (!updating) unmount();
    },
  };
  readers.set(view, options => {
    const paint = current;
    if (!paint || options.paint !== paint.handle) throw unavailable();
    if (options.format !== 'svg') throw new Error('This chart export supports SVG.');
    const caption = options.caption !== false;
    if (current !== paint) throw unavailable();
    paint.mount.assertUnchanged();
    const file = paint.draw(caption);
    if (current !== paint) throw unavailable();
    paint.mount.assertUnchanged();
    return file;
  });
  return view;
}
