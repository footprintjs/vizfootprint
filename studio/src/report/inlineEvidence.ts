/** A finding is read where it was written. A chart never receives a session or an action port. */
import type { ReactNode } from 'react';
import { foldStateAt, PROSE_VIEW_PREFIX } from 'vizfootprint/branches';
import { isNoteSubject, type ProseRecord } from 'vizfootprint/prose';
import * as sessionApi from 'vizfootprint/session';
import type { InteractionSession } from 'vizfootprint/session';
import { noteByline, sameAuthor, slotsByline, type ProseRefView } from 'vizfootprint-ui/phrases';
import { reportSpans } from './reportSpans.js';

export interface ChartCitation {
  /** The paragraph and the exact original slot and reference in its saved words. */
  readonly noteCommitId: string;
  readonly slot: 'title' | 'caption';
  readonly refIndex: number;
  readonly viewId: string;
  readonly commitId: string;
}

export interface ParagraphLayout {
  /** Default: one figure alongside the paragraph, several underneath it. Narrow columns stack. */
  readonly layout?: 'auto' | 'beside' | 'below' | 'sticky';
  /** Space in pixels above pinned charts, for example for a host toolbar. */
  readonly stickyTop?: number;
  /** Maximum figures in each row. The actual count follows the available width. */
  readonly columns?: 1 | 2 | 3;
  /** One shared figure per view in this paragraph, or a separate copy for each cited phrase. */
  readonly repeat?: 'view' | 'citation';
}

export interface InlineChart {
  readonly table: string;
  readonly label: string;
  /** Stable keys for the individual marks this immutable frame actually draws. */
  readonly rowIds: readonly string[];
  /** Match the source stamps exactly. Immutable inline rows have neither stamp. */
  readonly version?: string | null;
  readonly extent?: number;
  /** Supply a read-only figure. Comparable charts should use the same domain and units. */
  render(frame: { readonly highlighted: readonly string[]; readonly citation: ChartCitation }): ReactNode;
}

// The story door also serves scrolling stories on older 6.x peers. Avoid
// requiring a new named export just to load that door, in JS or declarations.
// On a peer without the reader only the opt-in access type is unavailable.
type CitationAccess = typeof sessionApi extends { currentNoteCitationGrant(...args: infer Args): unknown } ? Args[1] : never;

export interface InlineStoryOptions extends ParagraphLayout {
  /** Full native view or layer address, never a series name or displayed number. */
  readonly charts: ReadonlyMap<string, InlineChart>;
  readonly access: CitationAccess;
  /** Optional name for agent bylines. Human and derived authors keep their own attribution. */
  readonly agentName?: string;
  /** Abort on revocation, replacement or close, including while reads are pending. */
  readonly signal?: AbortSignal;
}

export interface InlineFindingProps extends InlineStoryOptions {
  /** A stable anchor supplied by the host. */
  readonly id?: string;
  readonly session: Pick<InteractionSession, 'commits'>;
  /** The exact commit that wrote this finding. */
  readonly noteCommitId: string;
}

interface Evidence {
  readonly instance: string;
  readonly citation: ChartCitation;
  readonly chart: InlineChart;
  readonly ids: readonly string[];
}
interface Part {
  readonly text: string;
  readonly ref?: ProseRefView;
  readonly evidence?: Evidence;
  readonly gap?: string;
  readonly label?: string;
}
export interface Finding {
  readonly title: readonly Part[];
  readonly caption: readonly Part[];
  readonly byline: string;
  readonly figures: ReadonlyMap<string, Evidence>;
}

export function grantFor({ session, access }: InlineFindingProps): ReturnType<CitationAccess['currentGrant']> {
  return sessionApi.currentNoteCitationGrant?.(session, access);
}

export const observeNoteBookmarks = sessionApi.observeNoteBookmarks;
export const observeNoteSelections = sessionApi.observeNoteSelections;

export async function readFinding(session: InteractionSession, { noteCommitId, access, charts, repeat, agentName }: InlineFindingProps, bookmarks: Set<string>, saved: Set<string>): Promise<Finding | string> {
  const records = sessionApi.branchPathOf(session.commits('anywhere'), session.head);
  const written = records.find((r) => r.id === noteCommitId);
  const subject = written?.viewId.slice(PROSE_VIEW_PREFIX.length) ?? '';
  if (!written || !written.viewId.startsWith(PROSE_VIEW_PREFIX) || !isNoteSubject(subject) || !['title', 'caption'].includes(written.field)) {
    return 'The saved finding is unavailable.';
  }
  // The latest title may be newer than the caption. Read EACH slot's original
  // ref indices, even when the prose spans appear in a different order.
  const slots = new Map<string, { commitId: string; record: ProseRecord }>();
  for (const entry of foldStateAt(records, noteCommitId).values()) {
    if (entry.kind === 'prose' && entry.viewId === subject) {
      slots.set(entry.slot, { commitId: entry.commitId, record: entry.record as unknown as ProseRecord });
    }
  }
  const title = slots.get('title');
  const caption = slots.get('caption');
  const words = caption ?? title;
  if (!words) return 'The saved finding has been removed.';
  // Register the whole dependency set before the first grant callback or await.
  for (const slot of slots.values()) {
    for (const ref of slot.record.refs ?? []) {
      if (ref.bookmark !== undefined) bookmarks.add(ref.bookmark);
      if (ref.saved !== undefined) saved.add(ref.saved);
    }
  }
  const byline = title && !sameAuthor(title.record.author, words.record.author)
    ? slotsByline(title.record.author, words.record.author, agentName)
    : noteByline(words.record.author, agentName);

  // Validate an immutable figure inventory once, but authorize each reference independently.
  const inventories = new Map<InlineChart, Set<string>>();
  async function read(slot: typeof title, name: ChartCitation['slot']): Promise<readonly Part[]> {
    if (!slot) return [];
    return Promise.all(reportSpans(slot.record.text!, slot.record.refs).map(async (part): Promise<Part> => {
      const { ref, index } = part;
      if (!ref) return part;
      const result = await sessionApi.readNoteCitation(session, slot.commitId, index, access);
      if (!result.ok) return { ...part, gap: result.rejected };
      const { viewId, table, version, extent, rowIds } = result;
      const chart = charts.get(viewId);
      if (!chart || chart.table !== table) return { ...part, gap: 'The cited chart is unavailable.' };
      if ((chart.version ?? null) !== version || chart.extent !== extent) return { ...part, gap: 'The chart shows a different data snapshot.' };
      const keys = inventories.get(chart) ?? new Set(chart.rowIds);
      inventories.set(chart, keys);
      if (keys.size !== chart.rowIds.length || !rowIds.length || rowIds.some((id) => !keys.has(id))) {
        return { ...part, gap: 'The cited rows have no matching individual marks in this chart.' };
      }
      const citation = { noteCommitId, slot: name, refIndex: index, viewId, commitId: result.commitId };
      const instance = repeat === 'citation' ? JSON.stringify([name, index]) : viewId;
      return { ...part, evidence: { instance, citation, chart, ids: Object.freeze([...rowIds]) } };
    }));
  }
  const [heading, body] = await Promise.all([read(title, 'title'), read(caption, 'caption')]);
  const figures = new Map<string, Evidence>();
  for (const part of [...heading, ...body]) {
    if (part.evidence && !figures.has(part.evidence.instance)) figures.set(part.evidence.instance, part.evidence);
  }
  return { title: heading, caption: body, byline, figures };
}
