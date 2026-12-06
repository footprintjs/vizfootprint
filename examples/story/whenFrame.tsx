/**
 * THE `when` VIEW — every loan as a point on a frame, with the definition's notes.
 *
 * A frame is drawn through the renderer contract, the way the library says a
 * host draws one: mount `layeredRenderer` once with `bindRenderer`, then push a
 * `RenderState` at every update — the layer's rows, the selection folded at the
 * LAYER's address, the shared scales from `frameFor` (the session's own fold of
 * the table at the cursor, so a filter dims points and never moves the axes)
 * and the view's notes exactly as the overview serves them. The frame draws the
 * notes above the points; this file never places one.
 */
import { useEffect, useRef, useState } from 'react';
import { bindRenderer, frameFor, layerAddress, layeredRenderer, selectionForView } from 'vizfootprint-ui';
import type { BoundRenderer, ChartEmission, FrameSessionLike, RenderLayer, RendererCallbacks, SessionView, SessionViewState } from 'vizfootprint-ui';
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
}

export function WhenFrame({ view, state, session, rows, size }: WhenFrameProps): JSX.Element {
  const host = useRef<HTMLDivElement | null>(null);
  const bound = useRef<BoundRenderer | null>(null);
  // a refused bind is said in its own words, never left as an empty box
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    const el = host.current;
    if (el === null) return;
    const verbs = (address: string): RendererCallbacks => ({
      emit: (emission: ChartEmission) => void view.emit(address, emission, 'brush the loans by day and days kept'),
      hover: () => {},
      reencodeRequest: () => {},
      navigate: () => {},
    });
    const result = bindRenderer(layeredRenderer({ layers: { [LAYER]: { kind: 'point' } }, xLabel: 'day of 2025 it went out', yLabel: 'days kept' }), el, {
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
  }, [view, setFailure]);

  const notes = state.views.find((v) => v.viewId === VIEW)?.notes;
  useEffect(() => {
    let live = true;
    const layer: RenderLayer = {
      layerId: LAYER,
      table: TABLE,
      rows,
      encodings: ENCODINGS,
      selection: selectionForView(state.selections, layerAddress(VIEW, LAYER), 'intersect', state.links, state.cleared),
    };
    void frameFor(session, { viewId: VIEW, columns: state.columns, layers: [{ layerId: LAYER, table: TABLE, chartKind: 'point', encodings: ENCODINGS }] }).then((frame) => {
      if (!live) return;
      bound.current?.update({
        rows: [],
        encodings: {},
        selection: selectionForView(state.selections, VIEW),
        hover: null,
        theme: {},
        size,
        layers: [layer],
        ...(Object.keys(frame).length > 0 ? { frame } : {}),
        ...(notes === undefined ? {} : { notes }),
      });
    });
    return () => {
      live = false;
    };
  }, [state, session, rows, size, notes]);

  return (
    <div className="story-frame">
      {/* the renderer owns this element's children; React never renders into it */}
      <div ref={host} style={{ width: size.width, height: size.height }} />
      {failure === null ? null : <p className="story-refusal">{failure}</p>}
    </div>
  );
}

