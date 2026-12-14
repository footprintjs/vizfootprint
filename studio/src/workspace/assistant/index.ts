import { bindSheet } from './binding.js';
import type { WorkspaceAssistant } from './types.js';

export type {
  WorkspaceAssistant, WorkspaceAssistantOptions, WorkspaceLease,
  WorkspaceMeasuredTurn, WorkspaceSheetAssistant, WorkspaceTurn,
} from './types.js';

/** One active assistant per workspace, even with several visible comparison panes. */
export function createWorkspaceAssistant(): WorkspaceAssistant {
  const sheets = new Map<string, ReturnType<typeof bindSheet>>();
  const mounted = new WeakSet<object>();
  let active: string | null = null;
  let closed = false;

  function check(id: string) {
    if (closed || typeof id !== 'string' || !id.trim()) throw Error('Sheet unavailable');
  }

  return {
    activate(id) {
      if (id !== null) check(id);
      if (id === active) return;
      const previous = active;
      active = id;
      if (previous !== null) sheets.get(previous)?.assistant.reset();
    },
    bind(id, dashboard, options) {
      check(id);
      if (sheets.has(id)) throw Error('Sheet already bound');
      if (mounted.has(dashboard)) throw Error('Dashboard already bound');
      const binding = bindSheet(dashboard, options, () => active === id, () => {
        sheets.delete(id);
        mounted.delete(dashboard);
      });
      mounted.add(dashboard);
      sheets.set(id, binding);
      return binding.assistant;
    },
    lease: id => sheets.get(id)?.lease() ?? null,
    reset: id => sheets.get(id)?.assistant.reset(),
    dispose() {
      closed = true;
      active = null;
      for (const { assistant } of sheets.values()) assistant.dispose();
    },
  };
}
