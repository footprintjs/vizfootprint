/**
 * WHAT WAS ASKED, by its names alone: which act, and on what. A picked value, a note, a formula and everything else stay out.
 * A name can come from an assistant all the same, where it makes something new and names it, such as a calculation.
 */
import { ANALYSIS_VIEW_PREFIX, ENCODING_VIEW_PREFIX, LAYOUT_VIEW_PREFIX, PROSE_VIEW_PREFIX, verbOf } from '../branches/index.js';
import type { CommitRecord } from '../log/index.js';

/** The one argument that says on what an act is done. Nothing else is written down, as an act can carry arguments that it does not use. */
const PLACES: ReadonlyMap<unknown, string | undefined> = new Map([
  ...['select', 'filter', 'navigate', 'reencode', 'describe', 'open'].map((act) => [act, 'viewId'] as const),
  ...['analyze', 'declare_analysis'].map((act) => [act, 'analysisId'] as const),
  ...['annotate', 'link', 'fork', 'bookmark'].map((act) => [act, undefined] as const),
  ['paths', 'action'],
  ['step', 'to'],
]);

/** Only what stands there in plain sight: no code of the caller runs. */
export function plainText(input: unknown, name: string): string | undefined {
  try {
    const value: unknown = Object.getOwnPropertyDescriptor(input, name)?.value;
    return typeof value === 'string' ? value : undefined;
  } catch {
    return undefined;
  }
}

/** Whether it says these words and nothing beside them. */
export function saysOnly(input: object, words: Readonly<Record<string, string>>): boolean {
  try {
    return Reflect.ownKeys(input).length === Object.keys(words).length && Object.entries(words).every(([name, value]) => plainText(input, name) === value);
  } catch {
    return false;
  }
}

/** A layout can have any name, and nobody holds it against anything, so it is left out. */
const placed = (key: string | undefined, place: string | undefined): Record<string, string> => (key && place && !place.startsWith(LAYOUT_VIEW_PREFIX) ? { [key]: place } : {});

/** The names in what somebody handed to a tool. */
export function namesIn(tool: string, input: unknown): Record<string, string> {
  const verb = tool === 'dispatch' ? plainText(input, 'verb') : undefined;
  const key = PLACES.get(verb ?? tool);
  return { ...(verb && PLACES.has(verb) && { verb }), ...placed(key, key && plainText(input, key)) };
}

const OWN_PREFIX = [ENCODING_VIEW_PREFIX, PROSE_VIEW_PREFIX, ANALYSIS_VIEW_PREFIX];

/** The same names, read from a commit that nobody handed to a tool. */
export function namesOf({ viewId, kind }: CommitRecord): Record<string, string> {
  const verb = verbOf({ viewId, kind });
  const prefix = OWN_PREFIX.find((each) => viewId.startsWith(each)) ?? '';
  return { ...(verb && { verb }), ...placed(PLACES.get(verb), viewId.slice(prefix.length)) };
}
