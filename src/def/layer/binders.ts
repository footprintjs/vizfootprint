import { wellFormedLayer } from './surfaces.js';
import type { LayerDecl } from '../types.js';
import { nonEmpty } from './guards.js';
import { isObject } from '../record.js';

/**
 * WHO A MARK LAW IS JUDGED AGAINST — the declared layers, or the view as its
 * own one implicit layer. ONE expression, asked by {@link validateFrame} and
 * by {@link validateDeclaredGestures}, so the frame's laws and the gesture law
 * can never disagree about which marks a view draws.
 */
export function bindersOf(viewId: string, layersRaw: unknown, view: FrameView): readonly FrameBinder[] {
  return Array.isArray(layersRaw) && layersRaw.length > 0
    ? layersRaw.map(wellFormedLayer).filter((layer): layer is LayerDecl => layer !== undefined).map(binderOfLayer)
    : [binderOfView(viewId, view)];
}

/**
 * THE VIEW ITSELF, for a frame declared on a view with no layers — its mark,
 * its channels, its bindings and the table its columns are declared under
 * (the def's `defaultTable`, resolved by the caller so the rule lives in one
 * expression). Every field is `unknown`: a malformed one was refused on its own
 * line, and the frame's laws simply find nothing to judge.
 */
export interface FrameView {
  readonly chartKind: unknown;
  readonly channels: unknown;
  readonly initial: unknown;
  readonly table: string | undefined;
}

/**
 * WHAT ONE FRAME LAW IS JUDGED AGAINST: a layer, or — on a view with no layers
 * — the view as its own one implicit layer. The two differ only in how a
 * refusal NAMES them, which is why every sentence below reads the same for
 * both and no law is written twice.
 */
export interface FrameBinder {
  /** How a sentence names it: `layer "edges"`, or `view "mass-radius"`. */
  readonly subject: string;
  /** Its bare id, for a sentence that quotes it beside another. */
  readonly name: string;
  readonly chartKind: string;
  readonly channels: readonly string[];
  readonly initial?: Readonly<Record<string, string>>;
  /** The table whose DECLARED columns judge its bindings — the layer's own, or the def's default table. */
  readonly table: string | undefined;
  /**
   * CAN ITS BINDINGS CHANGE AFTER THE BUILD? A layer's cannot: the session
   * refuses a re-encode of a layer, so what it binds is its `initial`. A
   * plain view's can: a `reencode` binds any channel it declares. A law about
   * what a mark binds is therefore judged by `initial` on a layer and by
   * `channels` on a view ({@link mayBind}).
   */
  readonly rebindable: boolean;
}

/** May this binder come to bind the channel, at the build or by an act after it? */
export function mayBind(binder: FrameBinder, channel: string): boolean {
  return binder.rebindable ? binder.channels.includes(channel) : binder.initial?.[channel] !== undefined;
}

function binderOfLayer(layer: LayerDecl): FrameBinder {
  return { subject: `layer "${layer.layerId}"`, name: layer.layerId, chartKind: layer.chartKind, channels: layer.channels, ...(layer.initial !== undefined ? { initial: layer.initial } : {}), table: layer.table, rebindable: false };
}

function binderOfView(viewId: string, view: FrameView): FrameBinder {
  return {
    subject: `view "${viewId}"`,
    name: viewId,
    chartKind: nonEmpty(view.chartKind) ? view.chartKind : '',
    channels: Array.isArray(view.channels) ? view.channels.filter(nonEmpty) : [],
    ...(isObject(view.initial) ? { initial: view.initial as Record<string, string> } : {}),
    table: view.table,
    rebindable: true,
  };
}

/** Every channel anything on this frame can bind, in declaration order, first-seen wins — what a frame may name, and the list its refusal spells. */
export function channelsOfBinders(binders: readonly FrameBinder[]): readonly string[] {
  const seen: string[] = [];
  for (const binder of binders) for (const channel of binder.channels) if (!seen.includes(channel)) seen.push(channel);
  return seen;
}
