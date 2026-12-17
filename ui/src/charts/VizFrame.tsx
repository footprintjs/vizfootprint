/**
 * THE FRAME — several layers of marks over ONE margin box, ONE pair of scales
 * and ONE guide (R6). A view is an ordered stack of layers and the frame owns
 * the scales (Wickham: "scales are common across layers"); this component owns
 * the two things that makes true on screen:
 *
 *   1. ONE MARGIN BOX. Every layer's PLOT box is the same rectangle, so equal
 *      values land on equal pixels. The charts have different margins of their
 *      own (a line keeps 52px for its y ticks, a bar 38), so the frame takes
 *      the UNION of them as its own margin and then offsets each layer by ITS
 *      pad. The frame and each chart import their margins from chartPads.
 *   2. ONE GUIDE, OR TWO SIDES. Under `guide: 'merged'` every layer is drawn
 *      with `axes={false}` and the FRAME draws the axes once, from the frame's
 *      own domain. Under `'per-layer'` a single layer draws its own pair,
 *      inside the same box. Two or more layers under `'per-layer'` are THE
 *      TWO-AXIS FIGURE: the frame still draws the axes it was given (x, drawn
 *      once — one frame has one x), and each layer whose y is its OWN scale
 *      (`ownY`) draws only that y — the first on the LEFT edge, the second on
 *      the RIGHT (`axes: 'y'` + `axisSide`, `FrameLayerDraw`). A frame has two
 *      sides, so a third own y is refused upstream in words (`stackRefusal`
 *      in `contract/renderers.tsx`, law 1); this component draws what it is
 *      handed without knowing that happened, and hands a third the left edge
 *      rather than hiding it. A layer with no y of its own draws no axes — the
 *      frame's are its. WHICH MARKS may hold an edge is upstream's law too
 *      (law 2): a line or a point either side, a BAR the first one only — the
 *      classic bars-left, line-right figure — so the edge this component hands
 *      out in declaration order is the edge that law was written against.
 *   3. THE WORDS. Two scales on one frame are two claims, and the frame must
 *      say so: `words` — the renderer's sentence, one owner — is rendered in
 *      the frame's own CAPTION REGION (a strip inside the frame's height, below
 *      the plot, taken from the margin the way a slanted tick takes its room)
 *      and in the accessible label. A dual axis that says nothing is the lie.
 *   4. THE INK MATCHES THE SCALE. On that same two-scale frame the frame hands
 *      each own-y layer one of two HUES (`SIDE_HUES`, `FrameLayerDraw.scaleHue`)
 *      and the layer draws its own axis and its unsplit marks in it — so which
 *      marks belong to which edge is on the plot, not only in the words. The
 *      frame owns the hues for the same reason it owns the sides: only it knows
 *      there are two. A one-scale frame hands out none.
 *
 * The margin is still ONE union: a right axis adds its room on the right
 * (`padOnSide` — the chart's own pad mirrored, the same object the chart draws
 * by), and the caption adds its strip below, each ONLY when drawn — a frame
 * with neither is byte-identical to the frame before they existed.
 *
 * Layers supply their draw callback and any series key. The frame draws the
 * keys after the common plot and reads no rows. Its merged axis labels carry
 * text only because a re-encode action needs a specific layer.
 *
 * The stack is N svgs in one box rather than one svg with N groups: every
 * chart component owns its own `<svg>` (plus the encoding picker beside it),
 * and the alternative is six charts that can only be drawn inside a frame.
 * The pointer law that follows is in styles.css at `.vzf-frame-layer`.
 */
import { CAPTION_ROOM, useCaptionRoom, scaleDetails } from './frameCaption.js';
import {
  type VizFrameProps, type VizFrameLayer, type FramePlotBox, type FrameLayerDraw,
  type FramePad, isFrameChartKind, FRAME_PADS, unionPads, framePlotBox, frameLayerBox,
} from './VizFrame/layout.js';
import { type ChartDomain, padOnSide, scaleFor } from '../primitives/scales.js';
import { drawnSpan, curveOf, frameZeroes, FRAME_TICK_TARGET, FrameGuide } from './VizFrame/axes.js';
import { type LayerGuide, layerGuides } from './VizFrame/guides.js';
import { dateOrderLayout, DateOrderRefusal, DateOrderNotes } from '../dateOrder/index.js';
import type { JSX } from 'react';
import { useMountedFrame } from './frameWarnings/markWarnings.js';
import { frameTarget, frameTargetFormat } from './frameTarget.js';
import { useChartDescription } from '../chartContext/useChartDescription.js';
import { FrameWarnings, MarkWarningLayer } from './frameWarnings/WarningList.js';
import { zeroGuideNotes } from '../primitives/zeroGuide.js';
import { frameKeys } from './lineLegend/FrameKeys.js';
import { FrameYFormat } from '../primitives/yTarget.js';
import { FrameLegendActions } from './lineSelection/controls.js';
import { ViewRoomLayer } from './refusal/viewRoom.js';
import { referencePlot } from './frameReference.js';
export {
  type FrameChartKind, type FramePad, FRAME_PADS, isFrameChartKind, framePad,
  type FramePlotBox, framePlotBox, frameLayerBox, type FrameLayerDraw, type VizFrameLayer,
  type VizFrameOverlay, type FrameAxis, type VizFrameProps,
} from './VizFrame/layout.js';
export { COUNT_KINDS } from './VizFrame/axes.js';

export { CAPTION_ROOM };

/** The overlay's draw: the plot box, and the frame's domain with the spans the layers draw on (no target: a reference belongs to one layer's scale). */
function overlayDraw(frame: VizFrameProps, layers: readonly VizFrameLayer[], plot: FramePlotBox): FrameLayerDraw {
  const { yTarget: _target, ...domain } = frame.domain ?? {};
  const drawn = (axis: 'x' | 'y'): Partial<ChartDomain> => {
    const span = domain[axis];
    return span === undefined ? {} : { [axis]: drawnSpan(layers, axis)(span, domain.transform?.[axis]) };
  };
  return { width: plot.right - plot.left, height: plot.bottom - plot.top, domain: { ...domain, ...drawn('x'), ...drawn('y') }, axes: false };
}

/** A layer's own margin: the one it gives, or its kind's — or none, for a kind the frame does not know that gave none. */
function padOf(layer: VizFrameLayer): FramePad | undefined {
  return layer.pad ?? (isFrameChartKind(layer.kind) ? FRAME_PADS[layer.kind] : undefined);
}

/** A layer's margin as it will draw it: its pad, mirrored when its own y stands on the right (`padOnSide` — the chart reads the same). Every layer has one by now (`VizFrame` refuses one without). */
function layerPad(layer: VizFrameLayer, decided: LayerGuide): FramePad {
  return padOnSide(padOf(layer)!, decided.axes === 'y' ? decided.axisSide : undefined);
}

/**
 * WHERE THE FRAME'S PLOT STANDS at a size: the margin union of its layers, the caption strip and the
 * date-order notes, then the plot box inside them. One function, so the frame draws by it and a layer's
 * room check finds the frame size that gives it room by it (`./refusal/viewRoom.tsx`).
 */
function frameLayout(props: VizFrameProps, guides: readonly LayerGuide[], width: number, height: number, captionRoom: number) {
  const { layers, words } = props;
  // THE MARGIN UNION, with a right pad only when a right axis is drawn and a caption strip only when
  // there are words — so a frame with neither keeps the plot rectangle it always had
  const union = unionPads(layers.map((layer, i) => layerPad(layer, guides[i]!)));
  // the caption strip is BELOW the margin: the guide's floor is its top, so the x label and slant room stay above it
  const floor = words === undefined ? height : height - captionRoom;
  const captionPad = words === undefined ? union : { ...union, b: union.b + captionRoom };
  const dateLayout = dateOrderLayout(props.dateOrderNotes ?? [], width - union.l - union.r, height - captionPad.t - captionPad.b - 40);
  const pad = dateLayout.height === 0 ? captionPad : { ...captionPad, t: captionPad.t + dateLayout.height };
  return { union, floor, dateLayout, plot: framePlotBox(pad, width, height) };
}

/**
 * The stack. One box, the guide (when it is the frame's — merged, or the x of
 * a two-axis frame), then every layer in declaration order — later layers
 * paint over earlier ones, which is the paint order the def declared — and the
 * caption strip beneath when the frame has words.
 */
export function VizFrame(props: VizFrameProps): JSX.Element {
  // mounted, the frame's own zero-guide sentences are entries of its warning collection, not words in its name
  const collected = useMountedFrame();
  const { layers, width = 520, height = 340, guide = 'merged', words } = props;
  // a mark this frame knows no margin for cannot be placed on the frame's plot box: said, never guessed
  const unplaced = layers.find((layer) => padOf(layer) === undefined);
  const domainFor = frameTarget(props.domain, layers, guide);
  const guides = layerGuides(layers, guide, words);
  const caption = useCaptionRoom(words, width, height);
  const layout = unplaced || typeof domainFor === 'string' ? undefined : frameLayout(props, guides, width, height, caption.room);
  const dateRefusal = layout && layout.dateLayout.height > 0 && layout.plot.bottom - layout.plot.top < 40;
  useChartDescription(() => {
    const axis = (side: 'x' | 'y') => {
      const spec = props[side];
      if (!spec || guide === 'per-layer' && layers.length === 1) return undefined;
      const span = props.domain?.[side];
      const curve = curveOf(spec, props.domain?.transform?.[side]);
      return {
        field: spec.field, label: spec.label, scale: curve ?? spec.scale,
        domain: spec.scale === 'categorical' ? props.domain?.categories
          : span?.every(Number.isFinite) ? scaleFor(curve)(...drawnSpan(layers, side)(span, curve), 0, 1).domain : undefined,
      };
    };
    return {
      viewId: props.viewId ?? 'frame', kind: 'frame', title: props.ariaLabel,
      unavailable: unplaced ? 'Unknown layer margin' : typeof domainFor === 'string' ? domainFor : dateRefusal ? 'No room for the date-order notes and plot' : undefined,
      channels: { x: axis('x'), y: axis('y') },
      details: { layers: layers.length, guide, ...(guide === 'per-layer' && scaleDetails(layers, words)) },
    };
  });
  if (unplaced !== undefined) return <p className="vzf-chart-refusal" role="status">{`layer "${unplaced.layerId}" is a ${unplaced.kind}, a mark this frame keeps no margin for — give the layer its pad.`}</p>;
  if (typeof domainFor === 'string') return <p className="vzf-chart-refusal" role="status">{domainFor}</p>;
  const dateWords = props.dateOrderNotes ?? [];
  const { union, floor, dateLayout, plot } = layout!;
  // the frame's own guide is drawn whenever it has one to draw: merged, or a two-or-more-layer stack whose x it draws once
  const frameGuide = guide === 'merged' || layers.length > 1;
  // the zero guides of the axes THIS frame draws (law 12) — decided once, drawn in the guide and said in
  // the label; a frame drawing no guide has no axis of its own, so it has no zero of its own either
  const zeroes = frameGuide ? frameZeroes(props, plot) : {};
  const formatY = frameGuide && props.y?.scale === 'quantitative'
    ? frameTargetFormat(props.domain, FRAME_TICK_TARGET, plot, curveOf(props.y, props.domain?.transform?.y), drawnSpan(layers, 'y')) : undefined;
  const name = props.ariaLabel ?? `${String(layers.length)} layers on one frame`;
  if (dateRefusal) return <DateOrderRefusal words={dateWords.map(note => note.full)} />;
  return (
    <FrameWarnings layers={props.overlay === undefined ? layers : [...layers, props.overlay]} width={width} height={height} className={props.className} placement={props.warningPlacement}
      plot={plot} own={collected ? zeroGuideNotes(zeroes.x, zeroes.y) : []}
      afterPlot={frameKeys(layers, guides.map(g => 'scaleHue' in g ? g.scaleHue : undefined))}
      label={(words === undefined ? name : `${name} — ${words}`) + (collected ? [] : zeroGuideNotes(zeroes.x, zeroes.y)).map((note) => ` — ${note}`).join('') + dateWords.map(note => ` — ${note.full}`).join('')}>
      {frameGuide ? <FrameGuide frame={props} plot={plot} width={width} height={height} floor={floor} zeroes={zeroes} /> : null}
      <FrameYFormat.Provider value={formatY}>{layers.map((layer, i) => {
        const decided = guides[i]!;
        const box = frameLayerBox(layerPad(layer, decided), plot);
        return (
          // the BOTTOM layer keeps the pointer over its whole box (nothing is beneath it to reach), and every
          // layer above it takes the pointer only where it drew a mark — so a click on blank canvas lands on
          // the marks below instead of being swallowed by whichever layer is on top (styles.css).
          <div
            key={layer.layerId}
            className={`vzf-frame-layer ${i === 0 ? 'vzf-frame-base' : 'vzf-frame-over'}`}
            data-layer={layer.layerId}
            style={{ position: 'absolute', left: box.left, top: box.top, width: box.width, height: box.height }}
          >
            <MarkWarningLayer layer={layer.layerId}>
              <FrameLegendActions.Provider value={layer.seriesKey?.actions}>
                {/* the layer's box at any frame size, by the frame's own layout: so a layer refused for its size names the frame's */}
                <ViewRoomLayer size={{ width, height }} chartAt={(view) => { const at = frameLayerBox(layerPad(layer, decided), frameLayout(props, guides, view.width, view.height, caption.room).plot); return { width: at.width, height: at.height }; }}>
                  {layer.render({ width: box.width, height: box.height, domain: domainFor(layer), ...decided })}
                </ViewRoomLayer>
              </FrameLegendActions.Provider>
            </MarkWarningLayer>
          </div>
        );
      })}</FrameYFormat.Provider>
      {props.guides && (
        <svg className="vzf-frame-references" width={plot.right - plot.left} height={plot.bottom - plot.top}
          style={{ position: 'absolute', left: plot.left, top: plot.top, pointerEvents: 'none', overflow: 'visible' }}>
          {props.guides(referencePlot(props, overlayDraw(props, layers, plot)))}
        </svg>
      )}
      {props.overlay === undefined ? null : (
        // Only data layers get vzf-frame-over, which makes their marks interactive.
        <div className="vzf-frame-layer vzf-frame-overlay" data-layer={props.overlay.layerId} style={{ position: 'absolute', left: plot.left, top: plot.top, width: plot.right - plot.left, height: plot.bottom - plot.top, pointerEvents: 'none' }}>
          <MarkWarningLayer layer={props.overlay.layerId}>{props.overlay.render(overlayDraw(props, layers, plot))}</MarkWarningLayer>
        </div>
      )}
      {dateLayout.height > 0 && <svg aria-hidden="true" viewBox={`0 0 ${width} ${height}`} style={{ position: 'absolute', inset: 0, width, height, pointerEvents: 'none' }}><DateOrderNotes layout={dateLayout} left={plot.left} top={union.t} /></svg>}
      {words === undefined ? null : (
        // the caption strip: inside the frame's height, beneath the x axis label, spanning the plot — the
        // words a sighted reader meets; the accessible label above carries the same sentence
        <p className="vzf-frame-caption vzf-chart-caption" role="note" tabIndex={caption.scrolls ? 0 : undefined}
          style={{ position: 'absolute', left: plot.left, width: plot.right - plot.left, bottom: 0, height: caption.room, margin: 0, overflow: 'auto', lineHeight: 1.35, whiteSpace: 'normal', overflowWrap: 'anywhere' }}>
          <span ref={caption.ref} style={{ display: 'block' }}>{words}</span>
        </p>
      )}
    </FrameWarnings>
  );
}
