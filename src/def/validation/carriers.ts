import type { HostDeclarations } from '../hostLocator/admission.js';
import { isObject } from '../record.js';
import { SOURCE_FORMATS, SOURCE_VIAS, SOURCE_ARRIVALS, RESOURCE_FORMATS } from '../../source/index.js';
import { validateCarrierLocator } from '../carrierLocator.js';

/** `data[t].source` — three tags and a locator; the laws each carrier adds are the adapter's, at open. */
export function validateSourceDecl(raw: unknown, where: string, problems: string[], admitted?: HostDeclarations): void {
  if (!isObject(raw)) {
    problems.push(`${where} must be an object { format, via, at?, options? }`);
    return;
  }
  for (const key of Object.keys(raw)) if (!['format', 'via', 'at', 'options', 'arrival'].includes(key)) problems.push(`${where}.${key} is not a source key`);
  if (!(SOURCE_FORMATS as readonly unknown[]).includes(raw.format)) problems.push(`${where}.format must be one of ${SOURCE_FORMATS.join('|')}`);
  if (!(SOURCE_VIAS as readonly unknown[]).includes(raw.via)) problems.push(`${where}.via must be one of ${SOURCE_VIAS.join('|')}`);
  // …and the fourth tag, which is not a transport detail: whether a PARTIAL reading of
  // this source is a usable answer (`../../source/types.ts` · SOURCE_ARRIVALS). Absent is
  // `whole`, so a def written before the tag existed is judged exactly as it was.
  if (raw.arrival !== undefined && !(SOURCE_ARRIVALS as readonly unknown[]).includes(raw.arrival)) {
    problems.push(`${where}.arrival must be one of ${SOURCE_ARRIVALS.join('|')} — is a partial answer a usable answer?`);
  }
  validateCarrierLocator(raw, where, problems, admitted);
  if (raw.options !== undefined && !isObject(raw.options)) problems.push(`${where}.options, if present, must be an object`);
}

/**
 * `resources[name]` — THE SAME SHAPE, one tag along: a resource declares which
 * of the two landings it wants (`bytes` | `text`) instead of which row format,
 * travels the SAME `via` vocabulary, and is judged here in the same words, so a
 * reader who has read one refusal has read both.
 *
 * `via: 'inline'` differs in ONE way, and it is the format's doing: a `bytes`
 * payload carried by the def itself is a `Uint8Array`, which is the only place a
 * def holds one — refused here rather than coerced, because coercing would
 * invent a payload the author did not write.
 */
export function validateResourceDecl(raw: unknown, where: string, problems: string[], admitted?: HostDeclarations): void {
  if (!isObject(raw)) {
    problems.push(`${where} must be an object { format, via, at?, options? }`);
    return;
  }
  for (const key of Object.keys(raw)) if (!['format', 'via', 'at', 'options'].includes(key)) problems.push(`${where}.${key} is not a resource key`);
  if (!(RESOURCE_FORMATS as readonly unknown[]).includes(raw.format)) problems.push(`${where}.format must be one of ${RESOURCE_FORMATS.join('|')} — a resource lands as bytes, never as rows`);
  if (!(SOURCE_VIAS as readonly unknown[]).includes(raw.via)) problems.push(`${where}.via must be one of ${SOURCE_VIAS.join('|')}`);
  validateCarrierLocator(raw, where, problems, admitted);
  if (raw.options !== undefined && !isObject(raw.options)) problems.push(`${where}.options, if present, must be an object`);
}
