import type { Refused } from './admit.js';

/** How many of the caller's names one refusal prints. The rest are counted. */
export const NAMES_SHOWN = 3;
/** How much of one of the caller's names a refusal prints, in UTF-16 code units. */
export const NAME_UNITS = 32;

/**
 * One of the caller's own strings, quoted and escaped as JSON and cut at
 * {@link NAME_UNITS}. JSON escapes the quote, the backslash, U+0000 to U+001F
 * and half of a surrogate pair. It prints every other character as it is:
 * U+007F to U+009F, the line and paragraph separators U+2028 and U+2029, and
 * format characters such as U+202E and U+200B among them. So this is NOT yet
 * safe for a terminal or a screen. The rule that escapes those too has one
 * owner, `../quoted.ts`, which is not on this branch's base; this function is
 * to be replaced by it, not grown.
 */
function quoted(name: string): string {
  if (name.length <= NAME_UNITS) return JSON.stringify(name);
  return `${JSON.stringify(name.slice(0, NAME_UNITS))} (cut at ${NAME_UNITS} UTF-16 code units; the name is longer)`;
}

/** The place, in listed names only: they are the schema's words, not the caller's. */
const inside = (at: readonly string[]): string => (at.length === 0 ? '' : ` inside ${at.join('.')}`);

const REFUSED = 'The call was refused and nothing was changed.';

/**
 * The refusal, in words. Every sentence is true for every input that reaches
 * it, and its length is bounded: at most {@link NAMES_SHOWN} of the caller's
 * names, each cut at {@link NAME_UNITS} code units, and the schema's own list.
 */
export function refusalSentence(tool: string, refused: Refused): string {
  switch (refused.why) {
    case 'not-plain':
      return refused.at.length === 0
        ? `${tool} takes its arguments as one plain object and received ${refused.received}. ${REFUSED}`
        : `${tool} takes ${refused.at.join('.')} as a plain object and received ${refused.received}. ${REFUSED}`;
    case 'unreadable':
      return refused.name === undefined
        ? `${tool} could not read its arguments: reading them threw an error. ${REFUSED} Send plain data.`
        : `${tool} did not read the argument ${quoted(refused.name)}${inside(refused.at)}: it does not hold a plain value (it is a getter, for example). ${REFUSED} Send plain data.`;
    case 'unlisted': {
      const shown = refused.names.slice(0, NAMES_SHOWN).map(quoted).join(', ');
      const rest = refused.names.length - NAMES_SHOWN;
      const named = refused.names.length === 1 ? `the argument ${shown}` : `the arguments ${shown}${rest > 0 ? ` and ${rest} more` : ''}`;
      const takes = refused.takes.length === 0 ? 'no arguments' : `only: ${refused.takes.join(', ')}`;
      const taker = refused.at.length === 0 ? 'It' : refused.at.join('.');
      return `${tool} does not take ${named}${inside(refused.at)}. ${taker} takes ${takes}. ${REFUSED}`;
    }
  }
}
