import { text } from './screenRows.js';

const guidance = 'The pointer only shows where to look. Verify the subject and scope. Use authorized analysis tools for the requested calculation. Include all verified ties. Preserve displayed intervals when reporting frequencies. Never infer member identities from bin counts. Clarify ambiguity or state what evidence is missing.';

function record(value: unknown): value is object {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

// Read only the fixed data fields used by turn.finding. Never copy any of
// the chart data into the model's instructions or invoke a property getter.
function own(value: object, key: string): unknown {
  return Object.getOwnPropertyDescriptor(value, key)?.value;
}

function shown(point: unknown) {
  return record(point) && own(point, 'display') === 'shown';
}

function measuredLabel(row: unknown) {
  if (!record(row) || !Number.isFinite(own(row, 'measure'))) return;
  const label = own(row, 'label');
  return text(label) ? label : undefined;
}

/** Optional guidance after a confirmed finding. The host authenticates the
 * receipt and checks that its turn, snapshot and viewing grant are current. */
export function screenFindingHandoff(receipt: unknown): string | undefined {
  try {
    if (!record(receipt) || own(receipt, 'ok') !== true || own(receipt, 'action') !== 'point_only' ||
        !shown(receipt) || Object.hasOwn(receipt, 'reason')) return;
    const mark = own(receipt, 'mark');
    const facts = own(receipt, 'facts');
    if (!text(mark) || !record(facts) || !text(own(facts, 'unit'))) return;
    const rows = own(facts, 'values');
    if (!Array.isArray(rows)) return;
    const count = own(rows, 'length');
    const first = measuredLabel(own(rows, '0'));
    if (!first) return;
    if (count === 1 && !Object.hasOwn(receipt, 'secondMark') && !Object.hasOwn(receipt, 'points')) return guidance;
    const second = own(receipt, 'secondMark');
    const points = own(receipt, 'points');
    if (count !== 2 || !text(second) || mark === second || !Array.isArray(points) ||
        own(points, 'length') !== 2 || !shown(own(points, '0')) || !shown(own(points, '1'))) return;
    const peer = measuredLabel(own(rows, '1'));
    if (peer && peer !== first) return guidance;
  } catch {
    return;
  }
}

/** Display next to an answer when a requested highlight cannot be confirmed.
 * Call only for a visual finding. Replace a stale receipt with undefined. */
export function screenFindingNotice(receipt: unknown): string | undefined {
  const missing = 'I couldn’t confirm that the chart highlight was shown.';
  if (screenFindingHandoff(receipt)) return;
  try {
    if (!record(receipt)) return missing;
    if (own(receipt, 'ok') === true && own(receipt, 'action') === 'none' &&
        own(receipt, 'display') === 'not_attempted') return;
    const points = own(receipt, 'points');
    if (Array.isArray(points) && own(points, 'length') === 2 && shown(own(points, '0')) &&
        !shown(own(points, '1'))) return 'I could only confirm the first chart highlight.';
  } catch {
    return missing;
  }
  return missing;
}
