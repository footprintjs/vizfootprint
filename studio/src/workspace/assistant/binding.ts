import type { DashboardContext } from 'vizfootprint/ui/context';
import { createVizDashboardAssistant } from 'vizfootprint/ui/pointer';
import { guard } from './lease.js';
import type { WorkspaceAssistantOptions, WorkspaceSheetAssistant } from './types.js';

function read(get: () => string | null) {
  try {
    const value = get();
    return typeof value === 'string' && value.length ? value : null;
  } catch {
    return null;
  }
}

/** Preserve the native chart registrations across activations. Retire only the evidence chain. */
export function bindSheet(
  dashboard: DashboardContext, options: WorkspaceAssistantOptions,
  isActive: () => boolean, release: () => void,
) {
  let disposed = false;
  let activity = new AbortController();
  let grant: string | null = null;
  let epoch = 0;

  // A scope change must also invalidate non-chart proposals. Include the epoch
  // so observing grant loss via a proposal retires prior screen turns too.
  function scope() {
    if (disposed || !isActive()) return null;
    const next = read(options.scope);
    if (next !== grant) {
      grant = next;
      epoch++;
    }
    return next === null ? null : String(epoch);
  }
  function revision() {
    return disposed || !isActive() ? null : read(options.revision);
  }
  const native = createVizDashboardAssistant(dashboard, { ...options, revision, scope });

  function lease() {
    const { signal } = activity;
    const access = scope();
    const picture = revision();
    if (access === null || picture === null) return null;
    let snapshot;
    try {
      snapshot = dashboard.read();
    } catch {
      return null;
    }
    const result = guard(signal, () =>
      dashboard.read() === snapshot && revision() === picture && scope() === access);
    return result.current() ? result : null;
  }

  function cancelProposals() {
    const prior = activity;
    activity = new AbortController();
    prior.abort();
  }

  // The native assistant retires its evidence on a change, but its
  // suspend/resume methods return void. Keep repeated calls idempotent.
  const suspended = new Set<string>();

  function dispose() {
    if (disposed) return;
    disposed = true;
    release();
    native.dispose();
    activity.abort();
  }

  const assistant: WorkspaceSheetAssistant = {
    ...native, dispose,
    reset() {
      native.reset();
      cancelProposals();
    },
    reconfigure(next) {
      // Revoke old proposals before the new description grant is read.
      epoch++;
      try {
        native.reconfigure(next);
      } finally {
        cancelProposals();
      }
    },
    suspend(id) {
      native.suspend(id);
      if (suspended.has(id)) return;
      suspended.add(id);
      cancelProposals();
    },
    resume(id) {
      native.resume(id);
      if (suspended.delete(id)) cancelProposals();
    },
    rebind(id) {
      const screen = native.rebind(id);
      cancelProposals();
      return screen;
    },
    prepare(...args) {
      const { signal } = activity;
      const turn = native.prepare(...args);
      return { ...turn, ...guard(signal, turn.current) };
    },
    async prepareWithMeasurements(...args) {
      const { signal } = activity;
      const turn = await native.prepareWithMeasurements(...args);
      const live = guard(signal, turn.current);
      if (!live.current()) throw Error('View unavailable');
      return { ...turn, ...live };
    },
  };
  return { assistant, lease };
}
