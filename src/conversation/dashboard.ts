import { deepFreeze } from '../detach/deepFreeze.js';
import { address, text } from './input.js';
import { prepare } from './result.js';
import { current, seal, storedPanel } from './storage.js';
import type {
  ConversationPanel, ConversationResult, ConversationState, ConversationView, ResolveConversationResult,
} from './types.js';

/** Start an empty preview. Persist this state only for its owner and conversation. */
export function createConversationDashboard(conversation: string): ConversationState {
  return seal({ conversation: text(conversation), panels: [], dismissed: [], latest: [] });
}

/**
 * Deliver a completed snapshot. Reject late or repeated deliveries before reading
 * a single cell. A new window, grouping or measurement is a separate comparison.
 */
export function addResult(state: ConversationState, result: ConversationResult): ConversationState {
  try {
    const base = current(state);
    const ref = address(result);
    if (ref.conversation !== base?.conversation) return state;
    const latest = [...base.latest];
    const stream = latest.findIndex(item => item.resultId === ref.resultId);
    if (stream >= 0 && latest[stream]!.revision >= ref.revision) return state;
    const { panel } = prepare(result, ref);
    latest[stream < 0 ? latest.length : stream] = ref;
    // Advance even a dismissed stream. A late comparison cannot then reappear.
    const panels = [...base.panels];
    if (!base.dismissed.includes(panel.id)) {
      const at = panels.findIndex(item => item.id === panel.id);
      panels[at < 0 ? panels.length : at] = panel;
    }
    return seal({ ...base, latest, panels });
  } catch {
    return state;
  }
}

/** Dismiss this panel across future refreshes. Leave independent comparisons intact. */
export function dismissPanel(state: ConversationState, id: string): ConversationState {
  const base = current(state);
  if (!base) return state;
  const panels = base.panels.filter(item => item.id !== id);
  if (panels.length === base.panels.length) return state;
  return seal({ ...base, panels, dismissed: [...base.dismissed, id] });
}

/** Move one panel to a zero-based position without reordering the other panels. */
export function movePanel(state: ConversationState, id: string, zeroBasedIndex: number): ConversationState {
  const base = current(state);
  if (!base) return state;
  const from = base.panels.findIndex(item => item.id === id);
  if (from < 0 || from === zeroBasedIndex || !Number.isInteger(zeroBasedIndex)
    || zeroBasedIndex < 0 || zeroBasedIndex >= base.panels.length) return state;
  const panels = [...base.panels];
  panels.splice(zeroBasedIndex, 0, ...panels.splice(from, 1));
  return seal({ ...base, panels });
}

/**
 * Resolve the saved address exactly, including after reopening a conversation.
 * A missing grant, expired snapshot, changed projection or failure yields no view.
 * Never substitute the newest data or a previously resolved title.
 */
export function readPanel(panel: ConversationPanel, resolve: ResolveConversationResult): ConversationView | undefined {
  try {
    const { id, snapshot, ...ref } = storedPanel(panel);
    const result = resolve(Object.freeze(ref));
    if (!result) return undefined;
    const current = address(result);
    if (current.conversation !== ref.conversation || current.resultId !== ref.resultId
      || current.revision !== ref.revision) return undefined;
    const checked = prepare(result, ref);
    if (checked.panel.id !== id || checked.panel.snapshot !== snapshot) return undefined;
    return deepFreeze(checked.view);
  } catch {
    return undefined;
  }
}
