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
  check(typeof value === 'string' && /^r-sha256:[0-9a-f]{64}$/.test(value), invalid);
  return value;
}

/** Check the whole stored address before asking the host for any measurement. */
export function storedPanel(value: unknown): ConversationPanel {
  record(value);
  const ref = address(value);
  const id = panelId(read(value, 'id'));
  const snapshot = read(value, 'snapshot');
  check(typeof snapshot === 'string' && /^data-sha256:[0-9a-f]{64}$/.test(snapshot), invalid);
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
    check(Reflect.ownKeys(input).length === 4, invalid);
    const latest = list(read(input, 'latest'), entry => {
      record(entry);
      const ref = address(entry);
      check(ref.conversation === conversation && Reflect.ownKeys(entry).length === 3, invalid);
      return ref;
    });
    const streams = new Map(latest.map(ref => [ref.resultId, ref.revision]));
    check(streams.size === latest.length, invalid);
    const dismissed = list(read(input, 'dismissed'), panelId);
    const panels = list(read(input, 'panels'), storedPanel);
    check(!dismissed.length || latest.length > 0, invalid);
    const ids = new Set([...dismissed, ...panels.map(p => p.id)]);
    check(ids.size === panels.length + dismissed.length, invalid);

    const revisions = new Set<string>();
    for (const panel of panels) {
      const high = streams.get(panel.resultId);
      check(panel.conversation === conversation && high !== undefined && panel.revision <= high, invalid);
      revisions.add(JSON.stringify([panel.resultId, panel.revision]));
    }
    check(revisions.size === panels.length, invalid);
    // Every stream's last revision was either displayed or dismissed. A
    // single dismissal cannot explain two missing latest snapshots.
    const missing = latest.filter(ref => !revisions.has(JSON.stringify([ref.resultId, ref.revision])));
    check(missing.length <= dismissed.length, invalid);
    return seal({ conversation, panels, dismissed, latest });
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
