/**
 * THE VERSION-1 RECEIVER PROJECTION, as released: what a `native-match`,
 * `native-undo` or `native-link` receiver at version 1 is handed for one act.
 *
 * This file is version 1 as released. It changes only with the number in
 * `../../formatNames.ts · RECEIVER_FORMATS`: a later shape is a later version,
 * in its own file, chosen by `../reader.ts` from the receiver's own version.
 *
 * A receiver gets only the shapes the release that introduced these formats
 * could give it: the same fields, value kinds and reason words. The fields
 * `history.at()` has gained since (`fields`, `correlationId`, `approvedBy`,
 * and a declined act's `declinedBy`, `reason` and `what`) are not handed out; nothing
 * is named in `omitted`. An act version 1 has no shape for is
 * refused with the same body and reason as then (`unsupported-value`,
 * `entry-too-large`): a clear of several selections in one commit (`clears`) is one.
 */
import type { OrderedHistory } from '../journal.js';
import { linkNeedsProof, projectNativeLink } from '../link/projection.js';
import { flatValueIssue, recordAt, type Act, type Issue } from './carry.js';
import { byteLimit, tooLarge, unsupported } from './bodies.js';

const refusal = (issue: Issue): string => issue === 'too-large' ? tooLarge : unsupported;

/** The act as version 1 knew it: the fields `history.at()` added later are not part of it. */
function asReleased(given: Act): Act {
  const { fields: _pair, correlationId: _label, approvedBy: _approver, declinedBy: _decliner, reason: _why, what: _declined, ...act } =
    given as Act & { fields?: unknown; correlationId?: unknown; approvedBy?: unknown; declinedBy?: unknown; reason?: unknown; what?: unknown };
  return act as Act;
}

export function projectVersionOne(history: OrderedHistory, position: number, given: Act, matchEnabled: boolean, linkEnabled: boolean): Act | string {
  // a clear of several selections in one commit has no version-1 shape: said without what it cleared it would read as a
  // clear of one selection on a view that does not exist, so it is refused as any act version 1 cannot carry
  if ('clears' in given) return unsupported;
  const act = asReleased(given);
  if (linkEnabled && linkNeedsProof(act)) {
    const link = projectNativeLink(history, position, act, byteLimit);
    if (link === undefined) return unsupported;
    if (link === 'too-large') return tooLarge;
    // The native projection supplies fixed commit metadata and has already bounded the edge ID.
    return { ...act, value: link };
  }
  let projected = act;
  for (const [key, value] of Object.entries(act)) {
    if (key === 'value' && value !== null && typeof value === 'object' && !Array.isArray(value)) {
      if (!matchEnabled || act.kind !== 'select') return unsupported;
      const record = recordAt(history, position, act);
      if (record?.kind !== 'match' || record.value !== value) return unsupported;
      const items: unknown = Object.getOwnPropertyDescriptor(value, 'values')?.value;
      if (!Array.isArray(items)) return unsupported;
      const issue = flatValueIssue(items);
      if (issue) return refusal(issue);
      const polarity = Object.getOwnPropertyDescriptor(value, 'exclude');
      if (polarity && typeof polarity.value !== 'boolean') return unsupported;
      // Build the typed wire body explicitly. Never serialize extra properties of the input object.
      projected = { ...act, value: { values: [...items], ...(polarity && { exclude: polarity.value }) } } as Act;
    } else {
      const issue = flatValueIssue(value);
      if (issue) return refusal(issue);
    }
  }
  return projected;
}

/** What the ordinary reader carries and version 1 never did. */
const LATER_KEYS: ReadonlySet<string> = new Set(['omitted', 'fields', 'correlationId', 'approvedBy', 'declinedBy', 'reason', 'what', 'clears']);

const plainObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** Whether a stored page body holds only what version 1 could give this receiver. A page made by the ordinary
 * reader can hold more (`omitted`, `fields`, `correlationId`, who approved or declined, a cell or a walk); it is never
 * handed to a receiver. */
export function versionOneHolds(body: string, matchEnabled: boolean): boolean {
  let page: unknown;
  try { page = JSON.parse(body); } catch { return false; }
  if (!plainObject(page) || !Array.isArray(page.acts)) return false;
  return page.acts.every((act: unknown) => plainObject(act) && Object.entries(act).every(([key, value]) => {
    if (LATER_KEYS.has(key)) return false;
    if (key !== 'value' || !plainObject(value)) return flatValueIssue(value) === undefined;
    return matchEnabled && act.kind === 'select' && Object.keys(value).every((name) => name === 'values' || name === 'exclude') &&
      Array.isArray(value.values) && flatValueIssue(value.values) === undefined &&
      (!('exclude' in value) || typeof value.exclude === 'boolean');
  }));
}
