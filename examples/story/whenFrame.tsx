/**
 * THE `when` VIEW — every loan as a point on a frame, with the definition's notes.
 *
 * A frame is drawn through the renderer contract, the way the library says a
 * host draws one: mount `layeredRenderer` once with `bindRenderer`, then push a
 * `RenderState` at every update — the layer's rows, the selection folded at the
 * LAYER's address, the shared scales from `frameFor` (the session's own fold of
 * the table at the cursor, so a filter dims points and never moves the axes),
 * the label and unit declared for the layer's fields (`renderFieldLabelsOn`,
 * read off the session's columns for the layer's table) and the view's notes
 * exactly as the overview serves them. The frame draws the
 * notes above the points; this file never places one.
 *
 * The frame is drawn under the page's one dashboard hover, read on the layer's
 * table (`renderHoverOn`: the wholly hovered ids, and those hovered only in
 * part), and its `hover` verb sets that hover with the same table
 * (`hoverPortOn`), so a point pointed at marks the phrases about its row.
 */
import { useEffect, useRef, useState } from 'react';
import { bindRenderer, frameFor, hoverPortOn, layerAddress, layeredRenderer, renderFieldLabelsOn, renderHoverOn, selectionForView, useDashboardHover } from 'vizfootprint-ui';
import type { BoundRenderer, ChartEmission, DashboardHover, FrameSessionLike, HoverState, RenderLayer, RenderState, RendererCallbacks, SessionView, SessionViewState } from 'vizfootprint-ui';
import type { Row } from 'vizfootprint/data';
import { TABLE } from './def.mjs';

/** The session door the frame fold reads — the live session the page opened. */
export type FrameSession = FrameSessionLike;

const VIEW = 'when';
const LAYER = 'loans';
const ENCODINGS = { x: 'day', y: 'days' } as const;

export interface WhenFrameProps {
  readonly view: SessionView;
  readonly state: SessionViewState;
  readonly session: FrameSession;
  readonly rows: readonly Row[];
  readonly size: { readonly width: number; readonly height: number };
  /** The page's one dashboard hover. */
  readonly hover: DashboardHover;
}

export function WhenFrame({ view, state, session, rows, size, hover }: WhenFrameProps): JSX.Element {
  const host = useRef<HTMLDivElement | null>(null);
  const bound = useRef<BoundRenderer | null>(null);
  // a refused bind is said in its own words, never left as an empty box
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    const el = host.current;
    if (el === null) return;
    const { say } = hoverPortOn(null, TABLE, hover.set);
    const verbs = (address: string): RendererCallbacks => ({
      emit: (emission: ChartEmission) => void view.emit(address, emission, 'brush the loans by day and days kept'),
      // a point says its row's id, and the page's hover names the layer's table with it
      hover: (keys) => say?.(keys),
      reencodeRequest: () => {},
      navigate: () => {},
    });
    // a frame's warning list stands above its plot and the plot keeps the host's whole height, so the
    // frame's box scrolls (the library's frame law: a layer's warnings may depend on its height, so the
    // plot is never resized by them). A panel of fixed height would show the list and cut the plot; the
    // badge — the library's choice for a dense dashboard — keeps every warning one press away and the
    // whole plot in the box
    const result = bindRenderer(layeredRenderer({ layers: { [LAYER]: { kind: 'point' } }, xLabel: 'day of 2025 it went out', yLabel: 'days kept', warningPlacement: 'badge' }), el, {
      viewId: VIEW,
      callbacks: verbs(VIEW),
      layers: { layerIds: [LAYER], callbacksFor: verbs },
    });
    if (!result.ok) {
      setFailure(result.gap.detail ?? result.gap.code);
      return;
    }
    bound.current = result.view;
    return () => {
      result.view.unmount();
      bound.current = null;
    };
  }, [view, hover, setFailure]);

  const shownView = state.views.find((v) => v.viewId === VIEW);
  const notes = shownView?.notes, annotations = shownView?.annotations;
  // what was last drawn, but the hover: a hover pushes it again with other rows lit, never asking the session again
  const drawn = useRef<Omit<RenderState, 'hover' | 'hoverPartly'> | null>(null);
  const draw = (base: Omit<RenderState, 'hover' | 'hoverPartly'>, lit: HoverState): void => void bound.current?.update({ ...base, ...renderHoverOn(lit, TABLE) });
  useEffect(() => {
    let live = true;
    const layer: RenderLayer = {
      layerId: LAYER,
      table: TABLE,
      rows,
      encodings: ENCODINGS,
      selection: selectionForView(state.selections, layerAddress(VIEW, LAYER), 'intersect', state.links, state.cleared),
      // what a person declared for the fields this layer draws, against its own table
      ...renderFieldLabelsOn(state.columns, TABLE, ENCODINGS),
    };
    void frameFor(session, { viewId: VIEW, columns: state.columns, layers: [{ layerId: LAYER, table: TABLE, chartKind: 'point', encodings: ENCODINGS }] }).then((frame) => {
      if (!live) return;
      drawn.current = {
        rows: [],
        encodings: {},
        selection: selectionForView(state.selections, VIEW),
        theme: {},
        size,
        layers: [layer],
        ...(Object.keys(frame).length > 0 ? { frame } : {}),
        ...(notes === undefined ? {} : { notes }),
        ...(annotations === undefined ? {} : { annotations, removeAnnotation: (id: string) => { void view.removeAnnotation?.(VIEW, id); } }),
      };
      draw(drawn.current, hover.get());
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `draw` reads the bound renderer through its ref
  }, [state, session, rows, size, notes, annotations, view, hover]);

  const hovered = useDashboardHover(hover);
  useEffect(() => {
    if (drawn.current !== null) draw(drawn.current, hovered);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
  }, [hovered]);

  return (
    <div className="story-frame">
      {/* the renderer owns this element's children; React never renders into it */}
      <div ref={host} style={{ width: size.width, height: size.height }} />
      {failure === null ? null : <p className="story-refusal">{failure}</p>}
    </div>
  );
}

