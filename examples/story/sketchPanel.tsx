/**
 * THE `sketch` VIEW — the picture panel, drawn by the library's `imageRenderer`.
 *
 * The definition declares the picture (its resource, type, alt and source) and
 * the dashboard holds the bytes; this binds the renderer with both, as the
 * contract says a host does, and pushes the box it was measured into. The
 * panel draws an `<img alt>` from a `data:` URL (an SVG is never put into the
 * page as markup) with the source line as its caption. It makes no selection.
 *
 * It is drawn under the page's one dashboard hover like every other panel, read
 * by the same rule (`renderHoverOn`) on the table it draws — and a picture draws
 * none, so no phrase lights it, honestly, rather than by a `null` written here.
 * It says no hover: it holds no rows to name.
 */
import { useEffect, useRef, useState } from 'react';
import { bindRenderer, emptySelection, imageRenderer, renderHoverOn, useDashboardHover } from 'vizfootprint-ui';
import type { BoundRenderer, DashboardHover, RenderResource, RendererCallbacks } from 'vizfootprint-ui';
import type { PictureDecl } from 'vizfootprint/def';

/** What the panel needs from the opened dashboard: the declaration and its bytes. */
export interface Sketch {
  readonly picture: PictureDecl;
  readonly resource: RenderResource | undefined;
}

/** The table a picture draws: none, so the hover's rows are on none of its marks. */
const NO_TABLE = undefined;

/**
 * A picture makes no selection, asks for no encoding and moves nobody. It holds no rows either, so it has no ids to
 * say on the hover: the picture renderer speaks none of these verbs (its capabilities are all false).
 */
const PICTURE: RendererCallbacks = { emit: () => {}, hover: () => {}, reencodeRequest: () => {}, navigate: () => {} };

export interface SketchPanelProps {
  readonly sketch: Sketch;
  readonly size: { readonly width: number; readonly height: number };
  /** The page's one dashboard hover. */
  readonly hover: DashboardHover;
}

export function SketchPanel({ sketch, size, hover }: SketchPanelProps): JSX.Element {
  const host = useRef<HTMLDivElement | null>(null);
  const bound = useRef<BoundRenderer | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    const el = host.current;
    if (el === null) return;
    const result = bindRenderer(imageRenderer({ picture: sketch.picture }), el, {
      viewId: sketch.picture.viewId,
      callbacks: PICTURE,
      ...(sketch.resource === undefined ? {} : { resources: { [sketch.picture.resource]: sketch.resource } }),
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
  }, [sketch]);

  const hovered = useDashboardHover(hover);
  useEffect(() => {
    bound.current?.update({ rows: [], encodings: {}, selection: emptySelection(sketch.picture.viewId), ...renderHoverOn(hovered, NO_TABLE), theme: {}, size });
  }, [sketch, size, hovered]);

  return (
    <div className="story-frame">
      {/* the renderer owns this element's children; React never renders into it */}
      <div ref={host} style={{ width: size.width, height: size.height }} />
      {failure === null ? null : <p className="story-refusal">{failure}</p>}
    </div>
  );
}
