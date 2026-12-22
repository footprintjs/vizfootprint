/**
 * THE MAP THE CHART DRAWS, AND WHAT IT TAKES TO DRAW ONE. `networkInside` says where a person is. This adds the parts the
 * chart needs for a map of boxes, so a page without one loads none of them: the words, the places, the path on top, and
 * how a gesture becomes one act. The rules are in `./README.md`, "Going inside a box".
 */
import type { ComponentType } from 'react';
import type { NetworkColumns, NetworkPicture } from 'vizfootprint/interaction';
import type { ChartEmission } from 'vizfootprint/selection';
import { bindNetwork, type NetworkAnswer, type NetworkGesture, type SelectionInfo } from 'vizfootprint/session';
import { networkInside, type NetworkInsideRequest, type NetworkInsideSessionLike, type NetworkInsideState } from '../../adapter/networkInside.js';
import type { SessionView } from '../../adapter/sessionView.js';
import { pathToRoot } from '../../adapter/stepNav.js';
import type { CommitView } from '../../adapter/types.js';
import { emissionOf, heard } from './emitted.js';
import { MapNetwork } from './MapNetwork.js';
import type { VizNetworkProps } from './types.js';

/** What a step selects, as text. The record holds the kind, the column and the value as the chart sent them. Only of a walk it names both ends, where the chart names one. */
const saying = ({ kind, field, fields, value }: { readonly kind: string; readonly field?: string; readonly fields?: readonly string[]; readonly value: unknown }): string =>
  JSON.stringify([kind, kind === 'neighbourhood' ? null : fields ?? field, value], (_, each: unknown) => (typeof each === 'bigint' ? String(each) : each));

/** Who speaks for each layer, as the chart was handed them last. */
export interface MapVoices {
  readonly nodes?: ((emission: ChartEmission) => unknown) | undefined;
  readonly edges?: ((emission: ChartEmission) => unknown) | undefined;
}
/** Answers undefined when the host does not say what became of a step. */
export type MapAct = (gesture: NetworkGesture, picture: NetworkPicture) => Promise<NetworkAnswer | undefined>;

/** Experimental. The parts the chart asks for a map. They may change. */
export interface NetworkMapDrawing {
  readonly Chart: ComponentType<VizNetworkProps & { readonly maps: NetworkMapsState }>;
  /** One for the life of a drawing. Without a voice for the edges a line takes no press. */
  readonly bind: (columns: NetworkColumns, withEdges: boolean, voices: () => MapVoices) => MapAct;
}

/** Experimental. Where a person is, with what the chart needs to draw it. Pass it on whole, also while it loads. */
export type NetworkMapsState = NetworkInsideState & { readonly drawing: NetworkMapDrawing };

/** Experimental. */
export interface NetworkMaps {
  /** The same object while nothing in it changed. */
  getState(): NetworkMapsState;
  /** Called after each change of the view, and when the rows arrive. */
  subscribe(listener: () => void): () => void;
  dispose(): void;
}

/**
 * Experimental. LET THE NETWORK CHART GO INSIDE A BOX. Make one for the life of the chart, beside the view, and pass its
 * state on in the render state, or as `<VizNetwork maps>`:
 *
 * ```ts
 * const maps = networkMaps(session, view, { views: { nodes: 'map~places', edges: 'map~asks' } });
 * mounted.update({ ...state, maps: maps.getState() }); // again after each `maps.subscribe`
 * ```
 *
 * Every step goes through the chart's own `emit`, so let that return what `view.emit` answers.
 */
export function networkMaps(session: NetworkInsideSessionLike, view: Pick<SessionView, 'getState' | 'subscribe'>, request: NetworkInsideRequest): NetworkMaps {
  const { views } = request;
  const inside = networkInside(session, view, request);
  /** An ordinary step in another chart, as a pick in a list. It leaves what is picked on the two layers here, and no table or column changes by it. */
  const isElsewhere = ({ viewId, clears = [], family = 'interaction' }: CommitView): boolean =>
    family === 'interaction' && [viewId, ...clears.map((each) => each.viewId)].every((address) => address !== views.nodes && address !== views.edges);
  const drawing: NetworkMapDrawing = {
    Chart: MapNetwork,
    bind: (columns, withEdges, voices) => {
      let ahead = 0; // how many gestures have no answer yet
      // the step this one waited for: where the view stood when it was sent, how long the record was, its layer, what it said, and its answer
      let before: { readonly from: string | null; readonly length: number; readonly viewId: string; readonly said: string; readonly ok?: boolean } | undefined;
      /**
       * `emit` answers late, and by then the dashboard may stand elsewhere. Is this map still as the step before left it?
       * It is when nothing but that step, and steps on other charts, lies between where it was sent and now.
       */
      const stands = (): boolean => {
        if (!before) return true;
        const { cursor, commits } = view.getState(), { from, length, viewId, said, ok } = before;
        const path = pathToRoot(commits, cursor), start = path.findIndex(({ id }) => id === from) + 1;
        if (from !== null && !start) return false; // on another path, or further back
        // no answer names its step, so it is the first one on this layer since that says what was sent
        const mine = ok === false ? undefined : commits.slice(length).find((step) => step.viewId === viewId && saying(step) === said);
        const way = path.slice(start);
        return (ok !== true || way.includes(mine!)) && way.every((step) => step === mine || isElsewhere(step));
      };
      const act = bindNetwork({
        async dispatch(action) {
          const { viewId, emission } = emissionOf(action);
          const say = voices()[viewId === views.nodes ? 'nodes' : 'edges'];
          if (!say) return heard({ ok: false, sentence: 'This chart records nothing, so it stays as it is.' });
          if (!stands()) return heard({ ok: false, sentence: 'The dashboard went to another step before this one was sent, so it was not recorded.' });
          const { cursor: from, commits: { length } } = view.getState();
          const sent = before = { from, length, viewId, said: saying({ ...emission.encoding, value: emission.rawValue }) };
          const answer = heard(await say(emission));
          before = { ...sent, ok: answer?.ok };
          return answer;
        },
      }, {
        views: withEdges ? views : { nodes: views.nodes }, columns,
        // the view holds a step before its `emit` answers, and the page may not have drawn it yet
        selections: () => view.getState().selections as readonly SelectionInfo[],
      });
      return async (gesture, picture) => {
        if (!ahead) before = undefined;
        ahead += 1;
        try {
          const answer = await act(gesture, picture, { requestedBy: 'user', computedBy: 'user' });
          return answer.kind === 'dispatched' && answer.result === undefined ? undefined : answer;
        } finally {
          ahead -= 1;
        }
      };
    },
  };
  let shown: { readonly of: NetworkInsideState; readonly is: NetworkMapsState } | undefined;
  return {
    getState() {
      const of = inside.getState();
      if (shown?.of !== of) shown = { of, is: { ...of, drawing } };
      return shown.is;
    },
    subscribe: inside.subscribe,
    dispose: inside.dispose,
  };
}
