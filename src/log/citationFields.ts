import { isPlainContainer } from '../detach/index.js';
import type { CommitInput } from './log.js';

type CitationFields = Pick<CommitInput, 'pointSource' | 'bookmarkTargets' | 'savedSources'>;

/**
 * Read the portable stamps once, before either a commit or a rebuild.
 * Only the session can interpret a point source or resolve a bookmark.
 * An explicit empty map is distinct from an older record with no map.
 */
export function citationFields(raw: object, authoring: boolean): CitationFields | string {
  const fields: CitationFields = {};
  try {
    for (const name of ['pointSource', 'bookmarkTargets', 'savedSources'] as const) {
      const entry = Object.getOwnPropertyDescriptor(raw, name);
      if (!entry) continue;
      if (!('value' in entry) || !entry.enumerable) return `${name} must be plain data`;
      const value: unknown = entry.value;
      if (authoring && value === undefined) continue;
      if (name === 'pointSource') {
        if (typeof value !== 'string' || value.length === 0) return 'pointSource must be a non-empty string';
        fields.pointSource = value;
      } else {
        if (!isPlainContainer(value) || Array.isArray(value)) return `${name} must be a plain object`;
        const targets: [string, string][] = [];
        for (const id of Reflect.ownKeys(value)) {
          const target = Object.getOwnPropertyDescriptor(value, id);
          if (typeof id !== 'string' || !target?.enumerable || typeof target.value !== 'string') {
            return `${name} must map ids to strings`;
          }
          if (name === 'savedSources' && !/^data-sha256:[0-9a-f]{64}$/.test(target.value)) return 'savedSources needs a condition digest';
          targets.push([id, target.value]);
        }
        // "__proto__" is a possible data key, never an assignment to a prototype.
        fields[name] = Object.fromEntries(targets);
      }
    }
    return fields;
  } catch {
    return 'pointSource, bookmarkTargets or savedSources could not be read as plain data';
  }
}
