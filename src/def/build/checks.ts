import type { DataProvider } from '../../data/index.js';
import { frameLint, type FrameNote } from '../../encoding/index.js';
import type { ViewDecl, DashboardRuntime } from '../types.js';
import type { Dashboard } from './contract.js';

/**
 * Every view's FRAME linted: the notes `frameLint` gives a stack, each under the
 * view it is about. A view with no layers has no frame and no notes.
 *
 * The one owner of the sentence is `frameLint` (`../../encoding/frame.ts`) — this
 * only says which stack it was asked about, so the def door and a host that
 * folds its own frame read the same advice.
 */
function frameNotesOf(views: ReadonlyMap<string, ViewDecl>): readonly FrameNote[] {
  const out: FrameNote[] = [];
  for (const view of views.values()) {
    for (const sentence of frameLint(view.layers ?? [])) out.push({ viewId: view.viewId, sentence });
  }
  return Object.freeze(out);
}

/** Frame notes are synchronous. Load the provider checks only on a request to inspect data. */
export function dashboardChecks(runtime: DashboardRuntime, providers: ReadonlyMap<string, DataProvider>):
  Pick<Dashboard, 'lint' | 'lintData' | 'lintFrames' | 'lintProse'> {
  const load = async () => (await import('./lint.js')).providerChecks(runtime, providers);
  return {
    lintFrames: () => frameNotesOf(runtime.views),
    lint: async () => (await load()).lint(),
    lintData: async () => (await load()).lintData(),
    lintProse: async () => (await load()).lintProse(),
  };
}
