import { listed, quoted } from '../quoted.js';
import type { Refused } from './admit.js';

/** The place, in listed names only: they are the schema's words, not the caller's. */
const inside = (at: readonly string[]): string => (at.length === 0 ? '' : ` inside ${at.join('.')}`);

const REFUSED = 'The call was refused and nothing was changed.';

/**
 * The refusal, in words. Every sentence is true for every input that reaches
 * it, and its length is bounded: the caller's names are printed by the one
 * owner of untrusted text in a sentence, `../quoted.ts`: at most its
 * `LISTED_ITEMS` names, each cut at its `QUOTED_CHARACTERS` UTF-16 code
 * units, no control or format character printed as itself. The schema's own
 * list follows.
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
      const shown = listed(refused.names.map(quoted));
      const named = refused.names.length === 1 ? `the argument ${shown}` : `the arguments ${shown}`;
      const takes = refused.takes.length === 0 ? 'no arguments' : `only: ${refused.takes.join(', ')}`;
      const taker = refused.at.length === 0 ? 'It' : refused.at.join('.');
      return `${tool} does not take ${named}${inside(refused.at)}. ${taker} takes ${takes}. ${REFUSED}`;
    }
  }
}
