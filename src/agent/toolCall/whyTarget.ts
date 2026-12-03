import { PROSE_SLOTS } from '../../prose/index.js';
import type { ProseSlot } from '../../prose/index.js';
import type { WhyTarget } from '../../session/index.js';

/** Coerce a raw tool `target` into a typed {@link WhyTarget} (Mode B fire-time validation). */
export function coerceWhyTarget(raw: unknown): WhyTarget | { error: string } {
  if (typeof raw === 'string') return { kind: 'column', column: raw };
  if (raw !== null && typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    if (typeof o['column'] === 'string') return { kind: 'column', column: o['column'] };
    if (typeof o['analysisId'] === 'string') return { kind: 'hypothesis', analysisId: o['analysisId'] };
    if (typeof o['viewId'] === 'string' && typeof o['slot'] === 'string' && (PROSE_SLOTS as readonly string[]).includes(o['slot'])) {
      return { kind: 'prose', viewId: o['viewId'], slot: o['slot'] as ProseSlot };
    }
    // the two view-shaped kinds name themselves: a bare { viewId } is ambiguous
    // between what a view HOLDS and what it SHOWS, and a door does not guess
    if (typeof o['viewId'] === 'string' && (o['kind'] === 'selection' || o['kind'] === 'chart')) {
      return { kind: o['kind'], viewId: o['viewId'] };
    }
  }
  return {
    error:
      'why requires target: a column name (string), { column }, { analysisId }, { viewId, slot } for a view\'s words, ' +
      '{ kind: "selection", viewId } for what a view holds, or { kind: "chart", viewId } for what a view shows',
  };
}
