import type { SessionView } from '../session/contract.js';
import type { ActionContext } from './context.js';

type BookmarkActions = Pick<SessionView, 'bookmark' | 'tryBookmark'>;

export function bookmarkActions(context: ActionContext): BookmarkActions {
  const { source, options, as, endpoints, cause, dispatch, postForOutcome, postJson, afterAction } = context;

  return {
    ...(source.kind === 'session' || options.bookmarkReplies ? {
      async tryBookmark(label: string) {
        if (source.kind === 'session') return dispatch({ verb: 'bookmark', label, cause: cause(`bookmark ${label}`) }, { label });
        const result = await postForOutcome(endpoints.bookmark, { label });
        await afterAction();
        return result;
      },
    } : {}),
    async bookmark(label) {
      // NOT routed through the generic dispatch() helper: for a poll source that
      // helper always POSTs to endpoints.dispatch, but the demo's bookmark
      // route is its OWN endpoint (endpoints.bookmark = '/api/bookmark',
      // matching seek's own-endpoint pattern below) — bug found dogfooding UI-2
      // (the bookmark composer silently no-opped over a polled session; only
      // the in-process `sessionSource` path, which never used this helper's poll
      // branch, was ever exercised before).
      if (source.kind === 'session') await Promise.resolve(source.session.dispatch({ verb: 'bookmark', label, cause: cause(`bookmark ${label}`) }, { as }));
      else await postJson(endpoints.bookmark, { label });
      await afterAction();
    },
  };
}
