import type { FrameLayerDraw, VizFrameOverlay } from '../../../charts/VizFrame.js';
import type { RenderLayer, RenderSelection, RendererCallbacks, ResolvedChannel } from '../../types.js';
import { FailedLayer, layerElement } from '../bridge.js';
import { attempt, layerRefused } from '../failure.js';
import { frameOne, type FailedLayer as UnframedLayer, type FramedLayer } from '../framed.js';
import type { NamedLayer } from '../named.js';
import type { LayeredLayerSpec } from '../spec.js';
import { notesLayer } from './adapter.js';

/** The id the notes layer takes in the frame: its box, its warnings, its sentences. */
export const NOTES_LAYER_ID = 'notes';

/** The notes a frame was handed, checked once: the adapter and its spec, or the sentence the notes layer is replaced by. */
export type CheckedNotes = NamedLayer | { readonly failed: string };

/**
 * THE VIEW'S NOTES, CHECKED — one list at a time. Nothing when there are no
 * notes: a frame with none draws exactly what it drew before notes existed.
 * A refusal or a throw from `check` fails the notes layer alone; the data
 * layers still draw.
 */
export function checkedNotes(notes: unknown): CheckedNotes | undefined {
  if (notes === undefined || (Array.isArray(notes) && notes.length === 0)) return undefined;
  const spec = { kind: notesLayer.kind, notes } as unknown as LayeredLayerSpec;
  const answer = attempt(NOTES_LAYER_ID, notesLayer.kind, 'check', () => notesLayer.check(spec));
  if ('failed' in answer) return answer;
  return 'refused' in answer.value ? { failed: layerRefused(NOTES_LAYER_ID, answer.value.refused) } : { adapter: notesLayer, spec: answer.value.spec };
}

/**
 * THE NOTES ON THE RENDER STATE, checked once per list (`RenderState.notes`,
 * protocol 2.1): a renderer's own checker, so the same list — by reference —
 * hands back the same checked spec, and the notes layer stays mounted across
 * draws (a layer mounts once per spec). A new list is checked afresh.
 */
export function notesChecker(): (notes: unknown) => CheckedNotes | undefined {
  let last: { readonly notes: unknown; readonly checked: CheckedNotes | undefined } | undefined;
  return (notes) => {
    if (last === undefined || last.notes !== notes) last = { notes, checked: checkedNotes(notes) };
    return last.checked;
  };
}

const NOTES_ROW: RenderLayer = Object.freeze({ layerId: NOTES_LAYER_ID, table: '', rows: Object.freeze([]), encodings: Object.freeze({}) });

/**
 * THE NOTES LAYER ON THIS DRAW: asked its facts and its words the way every
 * layer is (`frameOne`), or the sentence it stands replaced by. A data layer
 * that is also called `notes` would share its box and its warnings, so the
 * notes are not drawn and the sentence says how to draw them.
 */
export function framedNotes(notes: CheckedNotes, layers: readonly RenderLayer[]): FramedLayer | UnframedLayer {
  if ('failed' in notes) return { layer: NOTES_ROW, kind: notesLayer.kind, failed: notes.failed };
  if (layers.some((layer) => layer.layerId === NOTES_LAYER_ID)) {
    return { layer: NOTES_ROW, kind: notesLayer.kind, failed: layerRefused(NOTES_LAYER_ID, 'a data layer of this frame is also called "notes" — rename that layer to draw the notes above it.') };
  }
  return frameOne(NOTES_ROW, notes);
}

/** What the notes layer is drawn with beside the frame's draw: whose frame it is, and the frame's shared axes under their own names. */
export interface NotesDraw {
  readonly viewId: string;
  readonly selection: RenderSelection;
  readonly callbacks: RendererCallbacks;
  /** The stack's shared resolution of each axis, under the axis's own name (`x`, `y`): what its column is, and its declared bounds. */
  readonly axes: Readonly<Record<string, ResolvedChannel>>;
}

/**
 * THE NOTES AS THE FRAME DRAWS THEM: above every data layer, over the plot box
 * (`VizFrame`'s `overlay`), mounted through the port like any adapter of its
 * own (`layerElement`). It is handed no rows, no hover and no voice of its own
 * — the view's callbacks fill the draw's slot, and it never calls them.
 */
export function notesOverlay(notes: FramedLayer | UnframedLayer, host: NotesDraw): VizFrameOverlay {
  if ('failed' in notes) return { layerId: NOTES_LAYER_ID, render: () => <FailedLayer sentence={notes.failed} /> };
  return {
    layerId: NOTES_LAYER_ID,
    render: (draw: FrameLayerDraw) =>
      layerElement(notes.adapter, notes.spec, {
        viewId: host.viewId, rows: NOTES_ROW.rows, encodings: NOTES_ROW.encodings, selection: host.selection, hover: null,
        width: draw.width, height: draw.height, callbacks: host.callbacks, domain: draw.domain, axes: false, frame: host.axes,
      }, { layerId: NOTES_LAYER_ID, kind: notes.kind, description: notes.description }),
  };
}
