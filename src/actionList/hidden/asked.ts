/**
 * WHAT AN ASSISTANT ASKS FOR. A call that names a hidden column is refused before anything reads it. Otherwise the assistant
 * could guess a value and count the rows, sort by the column, or copy it into a new one under another name.
 */
import type { HiddenNames } from './names.js';

/** Words for people, ids and picked values: they can hold any word, and none of them names a column. */
const WORDS = new Set(['text', 'note', 'label', 'rationale', 'caption', 'title', 'description', 'intent', 'id', 'viewId', 'commitId', 'analysisId', 'value', 'values']);

/** Here an assistant writes something of its own, and a column can stand inside a text, as in `pay * 2`. */
const OWN_WORK = new Set(['def', 'spec']);

/** How a text is read: as one name, as something that can have a name in it, or not at all. */
const READINGS = {
  name: (text: string, hidden: HiddenNames) => hidden.has(text),
  work: (text: string, hidden: HiddenNames) => hidden.isIn(text),
  words: () => false,
};
type Reading = keyof typeof READINGS;

/** What stands under a name. A thing under one of the {@link WORDS} is no word, whatever is in it. */
function readingUnder(name: string, around: Reading): Reading {
  if (WORDS.has(name)) return 'words';
  return OWN_WORK.has(name) || around !== 'name' ? 'work' : 'name';
}

/** The names in these are channels of a chart, each with a column. None of them is one of the {@link WORDS}, though `text` is a channel too. */
const CHANNELS = new Map<string, Reading>([['bindings', 'name'], ['encoding', 'work']]);

interface Part {
  readonly part: unknown;
  readonly reading: Reading;
  /** How each thing in it is read, whatever its name. */
  readonly each?: Reading;
}

/** A thing that stands in two places is read in each, and once in one that comes again. */
class Seen {
  readonly #in = new Map<string, Set<unknown>>();

  isNew({ part, reading, each }: Part): boolean {
    const place = `${reading} ${each}`;
    const seen = this.#in.get(place) ?? new Set();
    this.#in.set(place, seen);
    return !seen.has(part) && seen.add(part).has(part);
  }
}

/** The walk keeps its own stack, so a call that is nested very deep is judged like any other. */
export function asksForHidden(call: unknown, hidden: HiddenNames): boolean {
  const seen = new Seen();
  const open: Part[] = [{ part: call, reading: 'name' }];
  for (let next = open.pop(); next !== undefined; next = open.pop()) {
    const { part, reading, each } = next;
    if (typeof part === 'string' && READINGS[reading](part, hidden)) return true;
    if (typeof part !== 'object' || part === null || !seen.isNew(next)) continue;
    if (Array.isArray(part)) part.forEach((one) => open.push({ part: one, reading, each }));
    else for (const [name, under] of Object.entries(part)) {
      if (hidden.has(name)) return true;
      open.push({ part: under, reading: each ?? readingUnder(name, reading), each: CHANNELS.get(name) });
    }
  }
  return false;
}
