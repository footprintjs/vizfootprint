import { isPlainContainer } from '../detach/index.js';
import type { CommitInput } from './log.js';

type CitationFields = Pick<CommitInput, 'pointSource' | 'bookmarkTargets'>;

/**
 * Read the two portable stamps once, before either a commit or a rebuild.
 * Only the session can interpret a point source or resolve a bookmark.
 * An explicit empty map is distinct from an older record with no map.
 */
export function citationFields(raw: object, authoring: boolean): CitationFields | string {
  const fields: CitationFields = {};
  try {
    for (const name of ['pointSource', 'bookmarkTargets'] as const) {
      const entry = Object.getOwnPropertyDescriptor(raw, name);
      if (!entry) continue;
      if (!('value' in entry) || !entry.enumerable) return `${name} must be plain data`;
      const value: unknown = entry.value;
      if (authoring && value === undefined) continue;
      if (name === 'pointSource') {
        if (typeof value !== 'string' || value.length === 0) return 'pointSource must be a non-empty string';
        fields.pointSource = value;
      } else {
        if (!isPlainContainer(value) || Array.isArray(value)) return 'bookmarkTargets must be a plain object';
        const targets: [string, string][] = [];
        for (const id of Reflect.ownKeys(value)) {
          const target = Object.getOwnPropertyDescriptor(value, id);
          if (typeof id !== 'string' || !target?.enumerable || typeof target.value !== 'string') {
            return 'bookmarkTargets must map bookmark ids to commit id strings';
          }
          targets.push([id, target.value]);
        }
        // "__proto__" is a possible data key, never an assignment to a prototype.
        fields.bookmarkTargets = Object.fromEntries(targets);
      }
    }
    return fields;
  } catch {
    return 'pointSource or bookmarkTargets could not be read as plain data';
  }
}
