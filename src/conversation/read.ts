import { deepFreeze } from '../detach/deepFreeze.js';
import { fromAnotherLoad } from './identity.js';
import { address, ResultIssue } from './input.js';
import { prepare } from './result.js';
import { current, storedPanel } from './storage.js';
import type { ConversationPanel, ConversationState, ConversationView, ResolveConversationResult } from './types.js';

export type PanelRead =
  | { readonly status: 'current' | 'historical'; readonly view: ConversationView }
  | { readonly status: 'invalid' | 'unavailable' | 'expired' | 'denied' | 'changed' | 'failed' | 'newer-unavailable' };

function lookup(panel: ConversationPanel, resolve: ResolveConversationResult, state?: ConversationState): PanelRead {
  try {
    const { id, snapshot, ...ref } = storedPanel(panel);
    // Names from two page loads differ even for equal results. That is no sign of a change.
    let unchecked = fromAnotherLoad({ id, snapshot });
    let historical = false;
    if (state) {
      const active = current(state);
      const head = active?.latest.find(item => item.resultId === ref.resultId);
      if (!head || head.conversation !== ref.conversation || head.revision < ref.revision) return { status: 'invalid' };
      if (head.id === null) return { status: 'newer-unavailable' };
      historical = head.revision > ref.revision;
      const known = historical
        ? active!.panels.find(p => p.resultId === ref.resultId && p.revision === ref.revision)
        : head;
      unchecked ||= known !== undefined && fromAnotherLoad(known);
      if (!unchecked) {
        if (!historical && head.id !== id) return { status: 'invalid' };
        if (known && (known.snapshot !== snapshot || known.id !== id)) return { status: 'changed' };
      }
    }
    const result = resolve(Object.freeze(ref));
    if (!result) return { status: 'unavailable' };
    if (result === 'expired' || result === 'denied') return { status: result };
    if (unchecked) return { status: 'unavailable' };
    const actual = address(result);
    if (actual.conversation !== ref.conversation || actual.resultId !== ref.resultId
      || actual.revision !== ref.revision) return { status: 'changed' };
    const checked = prepare(result, ref);
    if (checked.panel.id !== id || checked.panel.snapshot !== snapshot) return { status: 'changed' };
    return { status: historical ? 'historical' : 'current', view: deepFreeze(checked.view) };
  } catch (error) {
    return { status: error instanceof ResultIssue ? 'invalid' : 'failed' };
  }
}

/** Read a pin relative to the active dashboard. Never replace it with another revision. */
export function inspectPanel(state: ConversationState, panel: ConversationPanel, resolve: ResolveConversationResult): PanelRead {
  return state ? lookup(panel, resolve, state) : { status: 'invalid' };
}

/** Only checks the exact snapshot. Use inspectPanel to display freshness. */
export function readPanel(panel: ConversationPanel, resolve: ResolveConversationResult): ConversationView | undefined {
  const read = lookup(panel, resolve);
  return 'view' in read ? read.view : undefined;
}
