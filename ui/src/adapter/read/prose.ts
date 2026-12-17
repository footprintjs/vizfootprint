import type { ProseStatusView, ProposalView, DashboardWordsView, NoteView } from '../model/prose.js';
import { mapServedRefs } from '../proseRefs.js';

/** The prose slots the wire serves — a slot with the shape src/prose serves; anything malformed is dropped, never invented. */
export function mapProse(raw: unknown): readonly ProseStatusView[] {
  if (!Array.isArray(raw)) return [];
  const SLOTS = ['title', 'caption', 'altShort', 'altLong', 'howToRead'];
  const STATUS = ['current', 'stale', 'derived'];
  const KINDS = ['human', 'agent', 'derived', 'humanEdited'];
  return raw.flatMap((p) => {
    if (typeof p !== 'object' || p === null) return [];
    const x = p as { slot?: unknown; text?: unknown; status?: unknown; changed?: unknown; refs?: unknown; record?: { author?: { kind?: unknown; by?: unknown; model?: unknown; at?: unknown }; levels?: unknown; basis?: unknown } };
    const kind = x.record?.author?.kind;
    if (typeof x.slot !== 'string' || !SLOTS.includes(x.slot) || typeof x.status !== 'string' || !STATUS.includes(x.status) || typeof kind !== 'string' || !KINDS.includes(kind)) return [];
    const a = x.record!.author!;
    return [
      {
        slot: x.slot as ProseStatusView['slot'],
        text: typeof x.text === 'string' ? x.text : '',
        status: x.status as ProseStatusView['status'],
        changed: Array.isArray(x.changed) ? x.changed.filter((c): c is string => typeof c === 'string') : [],
        author: { kind: kind as ProseStatusView['author']['kind'], ...(typeof a.by === 'string' ? { by: a.by } : {}), ...(typeof a.model === 'string' ? { model: a.model } : {}), ...(typeof a.at === 'string' ? { at: a.at } : {}) },
        levels: Array.isArray(x.record!.levels) ? x.record!.levels.filter((l): l is string => typeof l === 'string') : [],
        ...(typeof x.record!.basis === 'object' && x.record!.basis !== null && !Array.isArray(x.record!.basis) ? { basis: x.record!.basis as Record<string, unknown> } : {}),
        ...(mapServedRefs(x.refs).length > 0 ? { refs: mapServedRefs(x.refs) } : {}),
      },
    ];
  });
}

/** The notes off the wire — an entry without a string id is dropped; each note's words go through the same mappers a view's do. */
export function mapNotes(raw: unknown): readonly NoteView[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((n) => {
    const o = n as { id?: unknown; prose?: unknown; proposals?: unknown };
    if (typeof o.id !== 'string' || o.id.length === 0) return [];
    return [{ id: o.id, prose: mapProse(o.prose), proposals: mapProposals(o.proposals) }];
  });
}

/** The dashboard's own words: the same two lists a view carries, mapped by the same two mappers; a malformed wire yields empty lists, never invented words. */
export function mapDashboard(raw: unknown): DashboardWordsView {
  const o = typeof raw === 'object' && raw !== null ? (raw as { prose?: unknown; proposals?: unknown }) : {};
  return { prose: mapProse(o.prose), proposals: mapProposals(o.proposals) };
}

export function mapProposals(raw: unknown): ProposalView[] {
  if (!Array.isArray(raw)) return [];
  const SLOTS = ['title', 'caption', 'altShort', 'altLong', 'howToRead'];
  const STATUS = ['open', 'accepted', 'declined'];
  const KINDS = ['human', 'agent', 'derived', 'humanEdited'];
  return raw.flatMap((p) => {
    const x = p as { slot?: unknown; proposal?: unknown; status?: unknown; by?: unknown; reason?: unknown; record?: { text?: unknown; author?: { kind?: unknown; by?: unknown; model?: unknown; at?: unknown }; levels?: unknown; basis?: unknown } } | null;
    const kind = x?.record?.author?.kind;
    if (typeof x !== 'object' || x === null || typeof x.slot !== 'string' || !SLOTS.includes(x.slot) || typeof x.proposal !== 'string' || typeof x.status !== 'string' || !STATUS.includes(x.status) || typeof kind !== 'string' || !KINDS.includes(kind)) return [];
    const a = x.record!.author!;
    return [
      {
        slot: x.slot as ProposalView['slot'],
        proposal: x.proposal,
        text: typeof x.record!.text === 'string' ? x.record!.text : '',
        status: x.status as ProposalView['status'],
        author: { kind: kind as ProposalView['author']['kind'], ...(typeof a.by === 'string' ? { by: a.by } : {}), ...(typeof a.model === 'string' ? { model: a.model } : {}), ...(typeof a.at === 'string' ? { at: a.at } : {}) },
        levels: Array.isArray(x.record!.levels) ? x.record!.levels.filter((l): l is string => typeof l === 'string') : [],
        ...(typeof x.record!.basis === 'object' && x.record!.basis !== null && !Array.isArray(x.record!.basis) ? { basis: x.record!.basis as Record<string, unknown> } : {}),
        ...(typeof x.by === 'string' ? { by: x.by } : {}),
        ...(typeof x.reason === 'string' ? { reason: x.reason } : {}),
      },
    ];
  });
}
