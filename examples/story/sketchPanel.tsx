/**
 * THE `sketch` VIEW — the picture panel, drawn by the library's `imageRenderer`.
 *
 * The definition declares the picture (its resource, type, alt and source) and
 * the dashboard holds the bytes; this binds the renderer with both, as the
 * contract says a host does, and pushes the box it was measured into. The
 * panel draws an `<img alt>` from a `data:` URL (an SVG is never put into the
 * page as markup) with the source line as its caption. It makes no selection.
 */
import { useEffect, useRef, useState } from 'react';
import { bindRenderer, emptySelection, imageRenderer } from 'vizfootprint-ui';
import type { BoundRenderer, RenderResource } from 'vizfootprint-ui';
import type { PictureDecl } from 'vizfootprint/def';

/** What the panel needs from the opened dashboard: the declaration and its bytes. */
export interface Sketch {
  readonly picture: PictureDecl;
  readonly resource: RenderResource | undefined;
}

const QUIET = { emit: () => {}, hover: () => {}, reencodeRequest: () => {}, navigate: () => {} };

export function SketchPanel({ sketch, size }: { readonly sketch: Sketch; readonly size: { readonly width: number; readonly height: number } }): JSX.Element {
  const host = useRef<HTMLDivElement | null>(null);
  const bound = useRef<BoundRenderer | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    const el = host.current;
    if (el === null) return;
    const result = bindRenderer(imageRenderer({ picture: sketch.picture }), el, {
      viewId: sketch.picture.viewId,
      callbacks: QUIET,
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

  useEffect(() => {
    bound.current?.update({ rows: [], encodings: {}, selection: emptySelection(sketch.picture.viewId), hover: null, theme: {}, size });
  }, [sketch, size]);

  return (
    <div className="story-frame">
      {/* the renderer owns this element's children; React never renders into it */}
      <div ref={host} style={{ width: size.width, height: size.height }} />
      {failure === null ? null : <p className="story-refusal">{failure}</p>}
    </div>
  );
}
