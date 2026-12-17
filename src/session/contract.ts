import type { SessionPaths } from './contract/paths.js';
import type { SessionActions } from './contract/actions.js';
import type { SessionQueries } from './contract/queries.js';
import type { SessionBookmarks } from './contract/bookmarks.js';

/** Commands, reads and saved evidence all refer to one session and cursor. */
export interface InteractionSession extends SessionPaths, SessionActions, SessionQueries, SessionBookmarks {}
