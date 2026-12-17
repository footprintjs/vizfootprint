import type { JSX } from 'react';
import type { HostHandshake, RenderState, TitledColumn } from '../types.js';
import type { MarkDraw } from '../markDraw.js';
import { GROUP_CHANNEL, groupFieldOf } from '../../charts/groups/groups.js';
import type { LayeredLayerSpec } from '../layers/spec.js';
import type { LayerAdapter } from '../layers/types.js';
import type { FramedLayer } from '../layers/framed.js';
import type { ChartDomain } from '../../primitives/scales.js';
import { ViewWarnings } from '../../charts/frameWarnings/WarningList.js';
import type { WarningPlacement } from '../../charts/frameWarnings/WarningNotes.js';
import { framePlotBox } from '../../charts/VizFrame.js';
import { layerRefusal } from '../layers/layerRefusal.js';
import { AXES } from '../layers/channels.js';
import { fullBandOrder } from '../layers/axes.js';
import { layerDomain, groupDomain } from '../layers/domains.js';

/** The ids hovered only in part (protocol 2.2), when the host pushed any — absent otherwise, so a 2.1 host's draw is unchanged. */
export function partlyOf(state: RenderState): { readonly hoverPartly?: readonly string[] } {
  return state.hoverPartly === undefined || state.hoverPartly === null ? {} : { hoverPartly: state.hoverPartly };
}

/** A whole view as one mark's material: its rows, its voice, its own guide, and the scales it was declared (`{}` = its own extents). */
function viewDraw(state: RenderState, handshake: HostHandshake, domain: ChartDomain): MarkDraw {
  return {
    viewId: handshake.viewId,
    rows: state.rows,
    encodings: state.encodings,
    selection: state.selection,
    hover: state.hover,
    ...partlyOf(state),
    width: state.size.width,
    height: state.size.height,
    callbacks: handshake.callbacks,
    domain,
    axes: true,
    frame: state.frame,
    ...labelsOf(state.fieldLabels),
    ...(state.window === undefined ? {} : { window: state.window }),
    ...(state.windowNote === undefined ? {} : { windowNote: state.windowNote }),
  };
}

/** The declared words for the drawn fields (protocol 2.3), when the host pushed any — absent otherwise, so a 2.2 host's draw is unchanged. */
export function labelsOf(fieldLabels: readonly TitledColumn[] | undefined): { readonly fieldLabels?: readonly TitledColumn[] } {
  return fieldLabels === undefined ? {} : { fieldLabels };
}

/**
 * A VIEW DRAWN ALONE IS A STACK OF ONE, wherever its definition said anything
 * about an axis.
 *
 * A view with no layers may declare things about an axis: the curve it is
 * drawn on, a line at zero, what the quantity can be, that the axis reaches
 * zero, which rows it is measured over. The host folds them onto
 * `RenderState.frame`, per channel. This door used to hand every plain view
 * `{}`, so a view that declared any of them was drawn exactly as one that
 * declared nothing, and nothing said so. A stack of layers always honoured
 * them.
 *
 * ONE RULE, not a second copy of the stack's: the view is described as the one
 * layer it is and asked the stack's own questions ({@link layerDomain} for the
 * scales, {@link layerRefusal} for what its mark cannot honour: every refusal
 * that judges a layer by itself, in one list both doors run). So a declaration
 * means the same thing on a plain view and on a stack, and a new axis setting
 * or a new per-layer refusal reaches both or neither.
 *
 * WHAT IT COSTS, on purpose: an axis the definition declared something about
 * is drawn on the span the fold gives it, as a layer's is, and that span has
 * no empty margin at its ends. A chart on its own extent leaves one. A
 * declared axis is drawn as declared.
 *
 * PER AXIS, and only where declared: a channel this mark binds to x or y with
 * an entry on the frame. A view that declared nothing gets `{}` and is the
 * chart it always was; one that declared only its y keeps its own x.
 *
 * The stack's other refusals judge one layer against another (a band under a
 * run, two bands, two scales, a count beside a line) or a layer's place in a
 * shared box (a split line with its default legend), and a view alone has neither.
 */
export function plainView(state: RenderState, handshake: HostHandshake, adapter: LayerAdapter<LayeredLayerSpec>, mark: (draw: MarkDraw) => JSX.Element, placement?: WarningPlacement): JSX.Element {
  // the view as the one layer it is, asked the stack's questions through its kind's adapter. Its table is
  // not known at this door and no question asked here reads it.
  const spec = { kind: adapter.kind };
  const self: FramedLayer = { layer: { layerId: handshake.viewId, table: '', rows: state.rows, encodings: state.encodings }, kind: adapter.kind, spec, adapter, facts: adapter.facts(spec, state.rows, state.encodings), description: adapter.describe(spec, state.rows, state.encodings) };
  // the view's warnings go to the one collection, like a frame's: never drawn over its plot or axes. A list
  // takes its room from the chart's height, so the view stays inside the size its host gave it
  const collected = (domain: ChartDomain): JSX.Element => (
    <ViewWarnings viewId={handshake.viewId} width={state.size.width} height={state.size.height} placement={placement}
      plot={framePlotBox(self.facts.pad, state.size.width, state.size.height)}>
      {(height) => mark(viewDraw(height === state.size.height ? state : { ...state, size: { ...state.size, height } }, handshake, domain))}
    </ViewWarnings>
  );
  const declared = AXES.some((axis) => state.encodings[self.facts.channels[axis]] !== undefined && state.frame?.[self.facts.channels[axis]] !== undefined);
  // a view bound on `group` with the group channel folded takes the frame's order of its groups, axes declared or not
  if (!declared) return collected(groupFieldOf(state.encodings) !== undefined && state.frame?.[GROUP_CHANNEL] !== undefined ? { groups: groupDomain([self], state.frame) } : {});
  const named = (): string => `view "${handshake.viewId}"`;
  const boundY = state.encodings.y === undefined ? undefined : state.frame?.y;
  const refused = layerRefusal([self], state.frame, boundY, named, '');
  if (refused !== null) return frameRefusal(refused);
  // nothing else draws this view's axes, so it is asked for all of its own furniture
  const domain = layerDomain(self, [self], state.frame, fullBandOrder([self], state.frame), { x: false, y: false });
  return collected(boundY?.target === undefined ? domain : { ...domain, yTarget: boundY.target });
}

/** A stack this renderer will not draw, said in words in the space the frame would have filled (the `layersRefusal` grammar). */
export function frameRefusal(sentence: string): JSX.Element {
  return (
    <p className="vzf-chart-refusal" role="status">
      {sentence}
    </p>
  );
}
