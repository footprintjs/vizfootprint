import { deepFreeze } from '../detach/deepFreeze.js';
import { address, check, read, record, text } from './input.js';
import type { ConversationPanel, ConversationState } from './types.js';

const invalid = 'Invalid conversation dashboard.';
const ownStates = new WeakSet<ConversationState>();

/** Only new or detached records may enter here. Never freeze a caller's parsed data. */
export function seal(state: ConversationState): ConversationState {
  ownStates.add(deepFreeze(state));
  return state;
}

function panelId(value: unknown): string {
  check(typeof value === 'string' && /^panel:[a-zA-Z0-9_-]{16,128}$/.test(value), invalid);
  return value;
}

/** Check the whole stored address before asking the host for any measurement. */
export function storedPanel(value: unknown): ConversationPanel {
  record(value);
  const ref = address(value);
  const id = panelId(read(value, 'id'));
  const snapshot = read(value, 'snapshot');
  check(typeof snapshot === 'string' && /^snapshot:[a-zA-Z0-9_-]{16,128}$/.test(snapshot), invalid);
  check(Reflect.ownKeys(value).length === 5, invalid);
  return { ...ref, id, snapshot };
}

function list<T>(value: unknown, parse: (entry: unknown) => T): T[] {
  check(Array.isArray(value) && Reflect.ownKeys(value).length === value.length + 1, invalid);
  return Array.from({ length: value.length }, (_, i) => parse(read(value, i)));
}

function parse(input: unknown, expected?: string): ConversationState | undefined {
  try {
    record(input);
    const conversation = text(read(input, 'conversation'));
    check(expected === undefined || conversation === expected, invalid);
    check(read(input, 'format') === 2 && Reflect.ownKeys(input).length === 5, invalid);
    const latest = list(read(input, 'latest'), entry => {
      record(entry);
      const ref = address(entry);
      check(ref.conversation === conversation && Reflect.ownKeys(entry).length === 5, invalid);
      if (read(entry, 'id') !== null) return storedPanel(entry);
      check(read(entry, 'snapshot') === null, invalid);
      return { ...ref, id: null, snapshot: null };
    });
    const streams = new Map(latest.map(ref => [ref.resultId, ref]));
    check(streams.size === latest.length, invalid);
    const dismissed = list(read(input, 'dismissed'), panelId);
    const panels = list(read(input, 'panels'), storedPanel);
    check(!dismissed.length || latest.length > 0, invalid);
    const ids = new Set([...dismissed, ...panels.map(p => p.id)]);
    check(ids.size === panels.length + dismissed.length, invalid);

    const revisions = new Set<string>();
    const visible = new Set<string>();
    for (const panel of panels) {
      const high = streams.get(panel.resultId);
      check(panel.conversation === conversation && high !== undefined && panel.revision <= high.revision, invalid);
      if (panel.revision === high.revision) {
        check(panel.id === high.id && panel.snapshot === high.snapshot, invalid);
        visible.add(panel.id);
      }
      revisions.add(JSON.stringify([panel.resultId, panel.revision]));
    }
    check(revisions.size === panels.length, invalid);
    // A dismissal only accounts for its own stream head.
    const hidden = new Set(dismissed);
    const heads = new Set<string>();
    for (const { id } of latest) {
      if (id === null) continue;
      check(!heads.has(id) && (visible.has(id) || hidden.has(id)), invalid);
      heads.add(id);
    }
    return seal({ format: 2, conversation, panels, dismissed, latest });
  } catch {
    return undefined;
  }
}

/**
 * Reopen a private, host-owned JSON document or its parsed value. Structural
 * validity is separate from access. A chart still requires readPanel.
 */
export function restoreConversationDashboard(conversation: string, saved: unknown): ConversationState | undefined {
  try {
    if (ownStates.has(saved as ConversationState)) {
      const state = saved as ConversationState;
      return state.conversation === conversation ? state : undefined;
    }
    return parse(typeof saved === 'string' ? JSON.parse(saved) : saved, text(conversation));
  } catch {
    return undefined;
  }
}

/** Reducers accept a JSON round trip too. Only states we froze can skip validation. */
export function current(state: ConversationState): ConversationState | undefined {
  return ownStates.has(state) ? state : parse(state);
}
