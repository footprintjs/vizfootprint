import { SURFACE_PARTS, SURFACE_PART_NAMES } from '../surfaceParts.js';

/** What the reader asked for: the parts, and the position they already hold. */
type LensArgs = { readonly of?: ReadonlySet<string>; readonly since?: string } | { readonly error: string };

/** The parts, named, for a refusal sentence — authored constants, in the table's own order. */
const PART_LIST = SURFACE_PARTS.map((p) => p.part).join(', ');

/**
 * Read `of` and `since` off the wire (Mode B fire-time validation). An unknown
 * part name is REFUSED — the reader can fix it, and the sentence names the
 * parts that exist, so the refusal is also the answer to the question they
 * were really asking.
 */
export function readLensArgs(args: Record<string, unknown>, added?: ReadonlySet<string>): LensArgs {
  // a part this port adds (`meanings`) is a part here too, named last
  const partList = added === undefined ? PART_LIST : [PART_LIST, ...added].join(', ');
  const isPart = (name: string): boolean => SURFACE_PART_NAMES.has(name) || added?.has(name) === true;
  const of = args['of'];
  const since = args['since'];
  if (since !== undefined && typeof since !== 'string') {
    return { error: 'whats_here `since` must be a string: an `asOf` from an earlier whats_here answer' };
  }
  if (of === undefined) return since === undefined ? {} : { since };
  if (!Array.isArray(of) || !of.every((name) => typeof name === 'string')) {
    return { error: `whats_here \`of\` must be an array of part names — the parts are ${partList}` };
  }
  const unknown = of.find((name) => !isPart(name as string));
  if (unknown !== undefined) {
    return { error: `whats_here \`of\` names "${String(unknown)}", which is not a part of this answer — the parts are ${partList}` };
  }
  return { of: new Set(of as string[]), ...(since === undefined ? {} : { since }) };
}
