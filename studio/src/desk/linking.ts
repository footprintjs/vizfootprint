/**
 * THE NOTES' PHRASES, LINKED TO THE CHARTS — what the desk hands its notes.
 *
 * The library owns the rule (`vizfootprint-ui` · `linkedPhrases`); this only
 * says which saved selections the notes on screen cite, and asks again when
 * the library says their rows may have moved (`savedRowsWhen`). Without a
 * source (`DeskProps.savedRows`) no row is ever read, so no phrase lights or
 * is marked: the words link by click only, as they did before.
 */
import { savedRowsWhen, usePhraseLinking, type DashboardHover, type PhraseLinking, type SavedRowsSource, type SessionViewState } from 'vizfootprint-ui';

export function useDeskLinking(input: { readonly hover: DashboardHover; readonly source: SavedRowsSource | undefined; readonly state: SessionViewState }): PhraseLinking {
  const { hover, source, state } = input;
  const cited = (state.notes ?? []).flatMap((n) => n.prose.flatMap((p) => (p.refs ?? []).flatMap((r) => (r.saved === undefined ? [] : [r.saved]))));
  return usePhraseLinking(hover, source, cited, savedRowsWhen(state));
}
