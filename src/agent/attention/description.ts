/**
 * The one sentence group a menu gains when the port reads the person's
 * pointer: an authored constant (never runtime data), appended to the end of
 * the `whats_here` description, and nothing else changes. See `./README.md`.
 */
import type { VizTool } from '../port.js';
import { ATTENTION_IDS_LISTED, ATTENTION_READ_LIMIT } from './read.js';

/** Appended to `whats_here`: what `attention` is, and what it is not. */
export const WHATS_HERE_ATTENTION_SENTENCE =
  ' This answer carries `attention`: where the person\'s pointer is now, as the host reports it at this call. ' +
  '`attention.hover` is `null` when nothing is hovered, else `{ table, rows, ids, more }`: the rows under the pointer, ' +
  `at most ${ATTENTION_IDS_LISTED} of their ids, and \`more\` counting the rest. \`partly\`, present only when there are any, counts ` +
  'those of the rows hovered only in part (a row that stands for more than the mark under the pointer covers). ' +
  `Past ${ATTENTION_READ_LIMIT} ids a count says "at least" a number, in words. ` +
  'It says what is under the pointer, never why. It is not a decision: nothing is ' +
  'selected or filtered by it, nothing is recorded, and it may have moved since. `of` and `since` do not leave it out. When it could not be read, `attention` is ' +
  '`{ unread, note }`; a reply with no `attention` says nothing about the pointer.';

/** The descriptors with the sentence appended to `whats_here`; every other descriptor is the same object. */
export function withAttentionDescription(tools: readonly VizTool[]): readonly VizTool[] {
  return tools.map((tool) => tool.name === 'whats_here' ? { ...tool, description: tool.description + WHATS_HERE_ATTENTION_SENTENCE } : tool);
}
