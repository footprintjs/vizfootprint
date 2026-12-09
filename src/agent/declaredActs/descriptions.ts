/**
 * The two sentences a menu gains when the port holds the app's meaning table:
 * authored constants (never runtime data, Q8), each appended to the end of
 * its tool's description, and nothing else changes. See `./README.md`.
 */
import type { VizTool } from '../port.js';

/** Appended to `whats_here`: what the part `meanings` is, and that it is the app's statement. */
export const WHATS_HERE_MEANINGS_SENTENCE =
  ' This answer has a part `meanings`: for each view that can be acted on, one entry per kind of selection it can ' +
  'make, in order, with the meaning the app declared for it (`means`, and `phrases` a person might use, marked ' +
  '`from: app`) or `declared: false` where the app declared none; a meaning is the app\'s statement of what the act ' +
  'does to the data, not something the record shows. It is the last part, the first a byte budget leaves out.';

/** Appended to `dispatch`: how words become an act, and what the answer adds. */
export const DISPATCH_MEANINGS_SENTENCE =
  ' When a person asks in the words of the domain, find the entry of the whats_here part `meanings` whose `means` ' +
  'or `phrases` match and make that kind of act here, on its view; a selection that lands answers `declared`, the ' +
  'app\'s meaning of that act (`from: app`), when the app declared one.';

const ADDED: Readonly<Record<string, string>> = { whats_here: WHATS_HERE_MEANINGS_SENTENCE, dispatch: DISPATCH_MEANINGS_SENTENCE };

/** The descriptors with the two sentences appended; every other descriptor is the same object. */
export function withMeaningsDescriptions(tools: readonly VizTool[]): readonly VizTool[] {
  return tools.map((tool) => Object.hasOwn(ADDED, tool.name) ? { ...tool, description: tool.description + ADDED[tool.name]! } : tool);
}
