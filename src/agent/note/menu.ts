/**
 * THE `note` TOOL ON THE MENU — offered only when the host asks
 * (`VizToolsOptions.notes`). Every text here is an authored constant: runtime
 * content rides results only.
 */
import type { VizTool } from '../port.js';
import { OPTIONAL_INTENT } from '../toolMenu/schemas.js';
import { NOTE_REFS_LIMIT } from './words.js';

export const NOTE_DESCRIPTION =
  'Write a finding down in the dashboard\'s notes, citing the steps it rests on; it changes no chart. Use it when the ' +
  'person asks you to note something, or a finding is worth keeping for them. The note is a record: you are its author, ' +
  'and its basis is the selections in force now, so it reads stale when they move. Cite in the words: [words](#<commit ' +
  'id>) ties the words to a commit on this path, [words](@[name]) to a bookmark or a saved selection by its name; a bare ' +
  '#<commit id> or @name is a link too, and a backslash keeps one as words (\\#1). Or send refs: spans of the text as ' +
  'sent, each with exactly one of commit, bookmark (its id) or saved (its id); then nothing in the text is read as a ' +
  'link. A ref to a commit the log does not hold, or to a bookmark or saved selection that does not exist, is refused ' +
  'and nothing is written. Send id to write again a note you wrote (its words are replaced; its title stays, whoever ' +
  'wrote it); words another actor wrote are refused (NEEDS_APPROVAL) unless the host lands the call with that actor\'s yes. The answer ' +
  'names the note (note) and the commit; whats_here lists the notes (part notes), so you can read them back.';

export const NOTE_SCHEMA = {
  type: 'object',
  properties: {
    text: { type: 'string', description: 'The words of the note, with any links typed in them as [words](target).' },
    refs: {
      type: 'array',
      maxItems: NOTE_REFS_LIMIT,
      description: 'Instead of typed links: spans of text as sent. [start, end) counts UTF-16 code units.',
      items: {
        type: 'object',
        properties: {
          span: { type: 'array', items: { type: 'integer', minimum: 0 }, minItems: 2, maxItems: 2, description: '[start, end) of the words the ref cites.' },
          commit: { type: 'string', description: 'A commit id.' },
          bookmark: { type: 'string', description: 'A bookmark id (b1, …), as whats_here.bookmarks lists it.' },
          saved: { type: 'string', description: 'A saved selection id (p1, …), as whats_here.saved lists it.' },
        },
        required: ['span'],
      },
    },
    id: { type: 'string', description: 'The id of a note you wrote, to write its words again. Omit it to write a new note.' },
    ...OPTIONAL_INTENT,
  },
  required: ['text'],
  additionalProperties: false,
} as const;

export const NOTE_TOOL: VizTool = { name: 'note', description: NOTE_DESCRIPTION, inputSchema: NOTE_SCHEMA };
