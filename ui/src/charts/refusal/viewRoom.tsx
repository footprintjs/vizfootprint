/**
 * THE SIZE A HOST CONTROLS, and how much of it a chart gets. A chart used directly is drawn at the size
 * it is given, so the size it names in a refusal is its own. A chart inside a view is not: a plain
 * view's warning list takes its room from the chart (`ViewWarnings`), and a frame hands each layer a box
 * of its own around the frame's plot (`VizFrame`). A refusal that named the chart's own size there named
 * a box the host never set ("70 px wide" in a 60 px view), and a floor the host could follow and still
 * be refused, because the list took its room again.
 *
 * So whatever lays a chart out inside a view says so here, once: the size the host gave it (`size`), and
 * `chartAt`, the chart's size when the view is a given size and the chart keeps a given number of entries
 * in the view's warning list, computed by the SAME layout that draws it.
 * The room check (`plotRoom.ts`) names the view's size, and searches the view sizes through `chartAt`
 * for the least one that draws. Layers of layout compose: an inner one is asked with what the outer one
 * hands it, and the sentence names the outermost size, the one the host set.
 */
import { createContext, useContext, type JSX, type ReactNode } from 'react';

/** A width and a height, in pixels. */
export interface Size {
  readonly width: number;
  readonly height: number;
}

/** A view's layout, as the room check asks it. */
export interface ViewRoom {
  /** The size the host gave the view: what a refusal names. */
  readonly size: Size;
  /**
   * The chart's size when the view is `view` and the chart keeps `entries` entries in the view's warning
   * list (a layout whose list takes no room ignores them): the layout that draws it, so a size found
   * through it draws.
   */
  readonly chartAt: (view: Size, entries: number) => Size;
}

const Room = createContext<ViewRoom | undefined>(undefined);

/** The layout the chart is drawn inside, or `undefined` for a chart used directly (its size is the host's). */
export function useViewRoom(): ViewRoom | undefined {
  return useContext(Room);
}

/**
 * Lay a chart out inside this box: the box is `size` when its own host gives it that, and its chart is
 * `chartAt(box)`. Inside another layout, the outer one's size is what is named, and the box is what the
 * outer one hands it at a size.
 */
export function ViewRoomLayer({ size, chartAt, children }: ViewRoom & { readonly children: ReactNode }): JSX.Element {
  const outer = useContext(Room);
  const room: ViewRoom = outer === undefined ? { size, chartAt } : { size: outer.size, chartAt: (view, entries) => chartAt(outer.chartAt(view, entries), entries) };
  return <Room.Provider value={room}>{children}</Room.Provider>;
}
