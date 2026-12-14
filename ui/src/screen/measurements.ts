import { MAX_BARS } from '../contract/locate.js';
import { axisFields } from '../pointer/screenFields.js';
import { packetBytes, type Chart, type Delta, type Full, type Mark, type ScreenContextResult } from '../pointer/screenPacket.js';
import { invalidRows, MAX_BYTES, text } from '../pointer/screenProjection.js';

const name = (value: string) => text(value) && value.length <= MAX_BYTES;
const bounded = (items: readonly unknown[]) => Array.isArray(items) && items.length <= MAX_BARS;

// Check the reconstructed picture too. Two small packets can combine into
// an oversized picture. Copy only the fields the chart reader publishes.
function picture(input: Full): Full | undefined {
  if (input.ok !== true || input.kind !== 'full' || !name(input.snapshot) ||
      'base' in input || 'changes' in input || 'markIds' in input ||
      !bounded(input.charts) || !input.charts.length || !bounded(input.marks) ||
      packetBytes(input) > MAX_BYTES) return;

  const groups = new Map<string, Mark[]>();
  const charts: Chart[] = [];
  for (const entry of input.charts) {
    const { chart, title, unit, omitted } = entry;
    if (!name(chart) || groups.has(chart) || !name(title) || !name(unit) ||
        'offset' in entry || 'total' in entry || 'nextOffset' in entry ||
        !Number.isSafeInteger(omitted) || omitted < 0) return;
    charts.push({ chart, title, unit, ...axisFields(entry), omitted });
    groups.set(chart, []);
  }

  const ids = new Set<string>();
  const marks: Mark[] = [];
  for (const { chart, mark, label, measure, outline } of input.marks) {
    const group = groups.get(chart);
    if (!group || !name(mark) || ids.has(mark) || !name(label)) return;
    ids.add(mark);
    const row = { mark, chart, label, measure, outline };
    marks.push(row);
    group.push(row);
  }
  for (const rows of groups.values()) if (invalidRows(rows)) return;
  return { ok: true, kind: 'full', snapshot: input.snapshot, charts, marks };
}

function advance(prior: Full, delta: Delta): Full | undefined {
  if (delta.base !== prior.snapshot || delta.snapshot === prior.snapshot ||
      'charts' in delta || 'marks' in delta || !bounded(delta.markIds) ||
      !bounded(delta.changes) || packetBytes(delta) > MAX_BYTES) return;
  const rows: Array<Omit<Mark, 'mark'>> = prior.marks.slice(0, delta.markIds.length);
  let last = -1;
  for (const { index, chart, label, measure, outline } of delta.changes) {
    if (!Number.isInteger(index) || index <= last || index >= delta.markIds.length || index > rows.length) return;
    rows[index] = { chart, label, measure, outline };
    last = index;
  }
  if (rows.length !== delta.markIds.length) return;
  // Every pointing address belongs to this read, including unchanged slots.
  const marks = rows.map((row, i) => ({ ...row, mark: delta.markIds[i]! }));
  return picture({ ...prior, snapshot: delta.snapshot, marks });
}

/**
 * Rebuild a full measurement packet from an authorized JSON chain.
 * Keep one base per viewer, session, sheet, dataset and grant. On undefined,
 * discard the base and request a fresh full read. The host verifies provenance
 * and the browser still checks authority and freshness when pointing.
 */
export function applyMeasurementUpdate(
  prior: Full | undefined, packet: ScreenContextResult,
): Full | undefined {
  try {
    if (packet.ok !== true) return;
    if (packet.kind === 'full') return picture(packet);
    const base = prior && picture(prior);
    if (base && packet.kind === 'delta') return advance(base, packet);
  } catch {
    // A malformed row or unsupported axis must not revive a previous read.
    return;
  }
}
