import { encodingKey } from '../../branches/keys.js';
import { defaultChannelPairs } from '../../links/materialize.js';
import { ENCODING_KIND } from '../../links/types.js';
import { axisBrought, otherAxis } from '../unknown.js';
import type { Used } from './used.js';

/** A column on an axis, and the keys under which that stands. */
interface Axis {
  readonly column: string;
  readonly keys: readonly string[];
}

/** THE AXIS THAT WORDS WERE WRITTEN AGAINST. A chart shows its own column there, or the one that a link brings it from another chart. */
export function readAxis(used: Used, viewId: string, channel: string, column: string): void {
  const own = ownAxis(used, viewId, channel);
  const brought = broughtAxis(used, viewId, channel);
  const seen = [brought, own].find((axis) => axis?.column === column);
  if (seen === undefined) return used.open(otherAxis(channel, column), 'silent');
  for (const key of seen.keys) used.key(key);
  // its own rules decide whether a chart takes the column of another one, and no step says how they did
  if (brought !== undefined && seen !== brought) used.open(axisBrought(channel, column, brought.column), 'silent');
}

function ownAxis({ standing }: Used, viewId: string, channel: string): Axis | undefined {
  const key = encodingKey(viewId, channel);
  const axis = standing.at(key);
  return axis?.kind === 'encoding' ? { column: axis.field, keys: [key] } : undefined;
}

/** The own column of another chart, never one that it follows itself. Where several links bring one, the last of them counts, as in `../../session/effectiveEncodings.ts`. */
function broughtAxis(used: Used, viewId: string, channel: string): Axis | undefined {
  const { dashboard: { views }, standing: { links } } = used;
  const surface = views.get(viewId)?.encoding;
  if (surface === undefined) return undefined; // a layer follows no chart
  let last: Axis | undefined;
  for (const [key, { source, kind, target, response, channels }] of links) {
    if (kind !== ENCODING_KIND || target !== viewId || response !== 'follow') continue;
    for (const { from, to } of channels ?? defaultChannelPairs(views.get(source)?.encoding, surface)) {
      const theirs = to === channel ? ownAxis(used, source, from) : undefined;
      if (theirs !== undefined) last = { column: theirs.column, keys: [key, ...theirs.keys] };
    }
  }
  return last;
}
