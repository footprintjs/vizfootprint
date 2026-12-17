import { LayerIdentity } from '../../chartContext/useChartDescription.js';
import type { Renderer } from '../types.js';
import type { LayeredLayerSpec } from '../layers/spec.js';
import type { LayerAdapter } from '../layers/types.js';
import { FailedLayer, layerElement } from '../layers/bridge.js';
import { attempt } from '../layers/failure.js';
import { frameLayers, type FailedLayer as UnframedLayer } from '../layers/framed.js';
import { widenedFrame } from '../layers/extent.js';
import { framedNotes, notesChecker, notesOverlay } from '../layers/notes/frame.js';
import { frameCapabilities, layerNamer } from '../layers/named.js';
import { defaultLayerAdapters } from '../layers/defaults.js';
import { frameDateOrderNotes } from '../../dateOrder/index.js';
import { stackSpan } from '../../frameSpan/index.js';
import type { WarningPlacementOption } from '../../charts/frameWarnings/WarningNotes.js';
import { VizFrame, type VizFrameLayer } from '../../charts/VizFrame.js';
import { stackRefusal } from '../layers/stackRefusal.js';
import { frameGuide, boundFold } from '../layers/channels.js';
import { ownY, frameWords } from '../layers/twoScales.js';
import { fullBandOrder, frameAxisOf, frameAxes, sharedAxes } from '../layers/axes.js';
import { frameChartDomain, layerDomain } from '../layers/domains.js';
import { reactRenderer } from './react.js';
import { partlyOf, labelsOf, frameRefusal } from './view.js';

export interface LayeredRendererOptions extends WarningPlacementOption {
  /** Per layerId, its mark. A layer with no entry is REFUSED in words — a frame cannot guess what a table should be drawn as. */
  readonly layers?: Readonly<Record<string, LayeredLayerSpec>>;
  /**
   * The adapters this frame draws with (`./layers`): the first whose `kind` a spec names draws that
   * layer, and a kind none of them draws is refused in words. Default: the library's five
   * (`defaultLayerAdapters`). Passed explicitly, never registered: two frames may draw with two lists.
   */
  readonly adapters?: readonly LayerAdapter[];
  /** The merged x axis's label. Default: the field every layer binding that channel agrees on, or none. */
  readonly xLabel?: string;
  /** The merged y axis's label. Same default. */
  readonly yLabel?: string;
}

/**
 * A LAYER THAT FAILED, as the frame places it: its sentence in its own box and
 * in the warning collection. It binds nothing and keeps no margin, so the
 * scales and the margin are the drawing layers' alone.
 */
function failedSlot(f: UnframedLayer): VizFrameLayer {
  return { layerId: f.layer.layerId, kind: f.kind, pad: NO_PAD, countY: false, ownY: false, bindsY: false, render: () => <FailedLayer sentence={f.failed} /> };
}

const NO_PAD = Object.freeze({ l: 0, r: 0, t: 0, b: 0 });

/**
 * THE FRAME: the def's layers, in declaration order, over ONE margin box and
 * ONE pair of scales (protocol 1.5). Each layer is drawn by the mark its spec
 * names, given the frame's domain for the channels IT binds; the guide is the
 * frame's when every folded channel asked for a merged one, and each layer's
 * own otherwise. Paint order is declaration order — the first layer is the
 * bottom one.
 *
 * A gesture on a layer speaks through THAT layer's callback bundle
 * (`handshake.layers[layerId]`), so the commit lands under `viewId~layerId` —
 * the 1.2 law. With no bundle for it the view speaks and the ADDRESS is lost,
 * not the gesture — and on a frame with no own binding (a layered view with
 * no view-level `initial`: THE FRAME IS ITS LAYERS, `src/def/README.md`
 * "Layers", law 6a) the session then REFUSES that gesture by name, listing the
 * layers it should have landed under (`session.ts` · `probeGuard`), because
 * the frame's address reads no rows for a clause to filter. Register the
 * bundles: a 1.1 host that mounts a frame without them loses the gesture too.
 *
 * THE FRAME FOLDS PER LAYER (protocol 1.8): a layer reads the clauses that
 * reached ITS address, folded with ITS clause as self (`RenderLayer.selection`
 * — `selectionForView(selections, layerAddress(viewId, layerId), …)`, the
 * host's fold); the frame's one `RenderState.selection` is the fallback a 1.7
 * host still gets, byte-identical. So on a frame of two point layers a brush on
 * the second is that layer's SELF (never dimmed by it) and the first layer's
 * FOREIGN (dimmed where a link lets it reach) — which one fold could never
 * say, since a self-exclusion fold names one address and the host had to
 * choose whose clause was "self". (A line reads no fold of its own — its shape
 * moves with its rows — so a two-line frame folds per layer and shows no
 * difference on screen; the other four marks read theirs.)
 *
 * A stack it cannot draw is REFUSED IN WORDS (`stackRefusal`) rather than drawn
 * wrong: an unframeable kind, a run over bands (a line whose x column is a date
 * or a number, over a bar — a line whose x is a category IS a band and draws),
 * a point on a band, two bands with no category list, a box plot on a shared
 * band, a split line with its default legend, or — on a per-layer guide over two or more
 * layers — an x left to the layers, a third own y, a histogram or box plot
 * with a y of its own, or a BAR that would take the second scale rather than
 * the first (`twoScalesRefusal`), a count and a line on one shared y that no
 * one span fits (`countMixRefusal`), or a count that binds no y beside a layer
 * with a y axis (`countOffAxisRefusal`). Two own y scales are THE TWO-AXIS FIGURE:
 * left and right, x drawn once by the frame, the frame's own sentence beneath
 * (`twoScalesSentence`), and each of the two layers drawing its axis — and its
 * unsplit marks — in the hue the frame hands it (`FrameLayerDraw.scaleHue`,
 * law 4: the ink matches the scale). A bar may be the LEFT one of the two: it
 * draws its count axis from its zero baseline and the line keeps the right
 * edge (law 2).
 */
export function layeredRenderer(options: LayeredRendererOptions = {}): Renderer {
  const name = layerNamer(options.adapters ?? defaultLayerAdapters);
  // the view's notes arrive on the render state (protocol 2.1), checked once per list, so the same list keeps one mount
  const notesOf = notesChecker();
  return reactRenderer({
    capabilities: frameCapabilities(Object.values(options.layers ?? {}), name),
    render(state, handshake) {
      const layers = state.layers ?? [];
      // a frame IS its layers: with none there is no stack, and drawing `state.rows`
      // as some default mark would be this renderer inventing a picture
      if (layers.length === 0) return frameRefusal('this frame carried no layers — a frame is its layers, so there is nothing to draw. Push at least one layer, or bind a single-mark renderer for a plain view.');
      const framing = frameLayers(layers, options.layers, name);
      if (typeof framing === 'string') return frameRefusal(framing);
      // only the layers that draw take part in the scales and the refusals; a failed one keeps its place
      const { entries, framed } = framing;
      // Resolve only the axes each layer actually binds, using the existing mark/channel owner.
      const assessed = stackSpan(state.frame, framed.map(f => ({ layerId: f.layer.layerId, encodings: f.layer.encodings, channels: [f.facts.channels.x, f.facts.channels.y] })));
      if ('refused' in assessed) return frameRefusal(assessed.refused);
      // what the stack refuses is judged on the host's fold; what it draws on reaches what its layers add (law 4)
      const refusal = stackRefusal(framed, assessed.frame);
      if (refusal !== null) return frameRefusal(refusal);
      const notes = notesOf(state.notes);
      const noted = notes === undefined ? undefined : framedNotes(notes, layers);
      const extents = [...framed, ...(noted === undefined || 'failed' in noted ? [] : [noted])].map((f) => f.facts.extent);
      // the ONE band union every layer AND the merged guide draw off — see `fullBandOrder`; a band never widens, so it is the same before and after
      const categories = fullBandOrder(framed, assessed.frame);
      const frame = widenedFrame(assessed.frame, frameAxes(framed, assessed.frame, categories), extents);
      const x = frameAxisOf(framed, frame, 'x', options.xLabel);
      const y = frameAxisOf(framed, frame, 'y', options.yLabel);
      const guide = frameGuide(frame);
      // WHICH AXES THE FRAME DRAWS, spelled with the SAME two conditions `VizFrame` gates its own guide on
      // — it has a guide to draw at all (merged, or a stack whose x it draws once) AND it was given that
      // axis. The layers are then asked for exactly the furniture the frame is not drawing for them
      // (`layerDomain`), so a zero guide is drawn once and by whoever draws its axis.
      const hasOwnGuide = guide === 'merged' || framed.length > 1;
      const frameDraws = { x: hasOwnGuide && x !== undefined, y: hasOwnGuide && y !== undefined };
      // the words for two scales (law 3), or nothing — one owner, `twoScalesSentence`
      const words = frameWords(framed, frame);
      return (
        <VizFrame
          viewId={handshake.viewId}
          layers={entries.map((f) => {
            if ('failed' in f) return failedSlot(f);
            const domain = layerDomain(f, framed, frame, categories, frameDraws);
            const selection = f.layer.selection ?? state.selection;
            const callbacks = handshake.layers?.[f.layer.layerId] ?? handshake.callbacks;
            // the fold of what THIS layer binds: the key and the marks read the same one
            const fold = boundFold(f, frame);
            // the names and swatches beside the plot, where the layer's kind has a key (a line's legend)
            const key = attempt(f.layer.layerId, f.kind, 'seriesKey', () => f.adapter.seriesKey?.(f.spec, { layerId: f.layer.layerId, rows: f.layer.rows, encodings: f.layer.encodings, domain, selection, callbacks, ...fold }));
            if ('failed' in key) return failedSlot({ ...f, failed: key.failed });
            const field = f.layer.encodings[f.facts.channels.y];
            return {
              seriesKey: key.value,
              layerId: f.layer.layerId,
              kind: f.kind,
              // its margin and whether its y is a count, as its adapter says: the frame's margin and y guide read them
              pad: f.facts.pad,
              countY: f.facts.countY,
              // its own y (an independent or per-layer y it binds) takes an edge on a two-axis frame — the frame picks which
              ownY: ownY(f, frame),
              bindsY: f.layer.encodings.y !== undefined,
              yChannel: field === undefined ? undefined : { field, unit: f.layer.fieldLabels?.find(column => column.field === field)?.unit },
              render: (draw) => (
                <LayerIdentity.Provider value={{ viewId: handshake.viewId, layerId: f.layer.layerId }}>
                  {layerElement(f.adapter, f.spec, {
                    viewId: handshake.viewId,
                    layerId: f.layer.layerId,
                    rows: f.layer.rows,
                    encodings: f.layer.encodings,
                    // the fold at THIS layer's address (1.8); the frame's one fold where the host pushed none (1.7)
                    selection,
                    // the frame has ONE hover; each layer's marks read it by their own row ids
                    hover: state.hover,
                    ...partlyOf(state),
                    width: draw.width,
                    height: draw.height,
                    // the LAYER speaks whenever it has a bundle; with none the view speaks and the address is lost, not the gesture
                    callbacks,
                    // ONLY what THIS layer binds — never the frame's whole fold (`draw.domain`), because
                    // an axis a layer never declared is not its axis: a bar that binds no y keeps its own
                    // count ceiling rather than taking somebody else's value span as its height
                    domain: { ...domain, ...(draw.domain.yTarget === undefined ? {} : { yTarget: draw.domain.yTarget }) },
                    dateOrderOnFrame: true,
                    ...fold,
                    // the words declared for what THIS layer draws, against its own table (2.3)
                    ...labelsOf(f.layer.fieldLabels),
                    axes: draw.axes,
                    ...(draw.axisSide === undefined ? {} : { axisSide: draw.axisSide }),
                    // the ink of this layer's scale, when the frame decided there are two of them (law 4)
                    ...(draw.scaleHue === undefined ? {} : { scaleHue: draw.scaleHue }),
                  }, { layerId: f.layer.layerId, kind: f.kind, description: f.description })}
                </LayerIdentity.Provider>
              ),
            };
          })}
          dateOrderNotes={frameDateOrderNotes(framed.map((f) => ({ layer: f.layer, dateText: f.facts.dateText })), frame)}
          domain={frameChartDomain(framed, frame, categories)}
          guide={guide}
          {...(x === undefined ? {} : { x })}
          {...(y === undefined ? {} : { y })}
          {...(words === undefined ? {} : { words })}
          width={state.size.width}
          height={state.size.height}
          ariaLabel={`${String(entries.length)} layers on one frame`}
          warningPlacement={options.warningPlacement}
          {...(noted === undefined ? {} : { overlay: notesOverlay(noted, { viewId: handshake.viewId, selection: state.selection, callbacks: handshake.callbacks, axes: sharedAxes(framed, frame) }) })}
        />
      );
    },
  });
}
