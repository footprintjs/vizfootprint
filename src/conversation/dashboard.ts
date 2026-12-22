import { fromAnotherLoad } from './identity.js';
import { address, check, ResultIssue, text } from './input.js';
import { prepare } from './result.js';
import { current, seal } from './storage.js';
import type {
  ConversationHead, ConversationPanel, ConversationResult, ConversationState,
} from './types.js';

/** Start an empty preview. Persist this state only for its owner and conversation. */
export function createConversationDashboard(conversation: string): ConversationState {
  return seal({ format: 2, conversation: text(conversation), panels: [], dismissed: [], latest: [] });
}

/**
 * Deliver a completed snapshot. Reject late or repeated deliveries before reading
 * a single cell. A new window, grouping or measurement is a separate comparison.
 * A page reload loses the default names. Then the latest revision may be delivered
 * again, and its panel takes the place of the one saved under the old name.
 */
export function addResult(state: ConversationState, result: ConversationResult): ConversationState {
  const base = current(state);
  if (!base) return state;
  let ref;
  try {
    ref = address(result);
  } catch (error) {
    if (error instanceof ResultIssue) return state;
    throw error;
  }
  if (ref.conversation !== base.conversation) return state;
  const latest = [...base.latest];
  const stream = latest.findIndex(item => item.resultId === ref.resultId);
  const head = latest[stream];
  const again = head?.revision === ref.revision && fromAnotherLoad(head);
  if (head && head.revision >= ref.revision && !again) return state;
  let panel: ConversationPanel | undefined;
  try {
    const { panel: named } = prepare(result, ref);
    check(!belongsToAnother(base, named), 'This panel name already belongs to another result.');
    panel = named;
  } catch (error) {
    if (!(error instanceof ResultIssue)) throw error;
  }
  if (again) return panel ? rename(base, latest, head, panel) : state;
  // A completed, authorized delivery advances the stream even if the body
  // cannot be plotted. A null head retires old panels without dismissing them.
  latest[stream < 0 ? latest.length : stream] = panel ?? { ...ref, id: null, snapshot: null };
  const panels = [...base.panels];
  if (panel && !base.dismissed.includes(panel.id)) {
    const id = panel.id;
    const at = panels.findIndex(item => item.id === id);
    panels[at < 0 ? panels.length : at] = panel;
  }
  return seal({ ...base, latest, panels });
}

/**
 * One name, one result stream. A host that repeats a name must not take the place of another result. A dismissed name
 * does not say whose it was, but nobody can have dismissed a result that was never delivered before.
 */
function belongsToAnother({ latest, panels, dismissed }: ConversationState, { id, resultId }: ConversationPanel) {
  return [...latest, ...panels].some(item => item.id === id && item.resultId !== resultId)
    || (dismissed.includes(id) && !latest.some(item => item.resultId === resultId));
}

/** Put one panel under the name this page load gives it. Keep its position and its dismissal. */
function rename(base: ConversationState, latest: readonly ConversationHead[], head: ConversationHead, panel: ConversationPanel) {
  const dismissed = [...new Set(base.dismissed.map(id => id === head.id ? panel.id : id))];
  const panels = base.panels
    .filter(item => item.id !== panel.id)
    .map(item => item.id === head.id ? panel : item)
    .filter(item => !dismissed.includes(item.id));
  return seal({ ...base, dismissed, panels, latest: latest.map(item => item === head ? panel : item) });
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
