import { NOTE_PROSE_PREFIX } from '../../../prose/index.js';
import type { LiveSession } from '../state.js';

/** The notes on screen whose words link a saved selection by its id — forgetting it would break their links. */
export function notesLinking(session: LiveSession, id: string): string[] {
  return wordsLinking(session, 'saved', id);
}

/** The words on screen (notes, the dashboard's, a view's) whose refs link a record by `field` and id — forgetting it would break their links. */
export function wordsLinking(session: LiveSession, field: 'saved' | 'bookmark', id: string): string[] {
  const out: string[] = [];
  for (const [subject, slots] of session.activeProse) {
    for (const record of slots.values()) {
      if (record.refs?.some((r) => r[field] === id)) {
        out.push(subject.startsWith(NOTE_PROSE_PREFIX) ? `note ${subject.slice(NOTE_PROSE_PREFIX.length)}` : subject);
        break;
      }
    }
  }
  return out;
}

/** The saved names, for a refusal sentence — or "none" when nothing is saved. */
export function savedNames(session: LiveSession): string {
  const names = session.saved().map((c) => `"${c.name}"`);
  return names.length === 0 ? 'none' : names.join(', ');
}
