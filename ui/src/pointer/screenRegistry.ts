import { MAX_BARS } from '../contract/locate.js';
import { readinessChanges } from './readiness.js';
import { mountBindings } from './screenBindings.js';
import { axisFields, type ScreenChart } from './screenFields.js';
import { text, type Binding } from './screenProjection.js';

/** Own the declared mark readers for one viewer. Preserve their ordinals even
 * while a chart is suspended. Only the host can change a registration. */
export function screenRegistry(
  charts: readonly ScreenChart[], pages: boolean, allowEmpty: boolean,
  { reset, changed, status }: { reset(): void; changed(): void; status(): unknown },
) {
  const bindings = new Map<string, Binding>();
  const events = readinessChanges(status);
  // The same elements and labels can reappear after a remount. Each new
  // renderer retires the previous picture, including remembered evidence.
  let version = 0;
  function retire() {
    version++;
    reset();
    events.notify(true);
  }
  function mount(viewId: string) {
    return mountBindings(bindings, viewId, pages, retire, changed, events.notify);
  }
  if ((!charts.length && !allowEmpty) || charts.length > MAX_BARS) throw new RangeError('Expected 1 to 24 charts');
  for (const { viewId, field, title, unit, shareField, xLabel, binned } of charts) {
    if (bindings.has(viewId) || ![viewId, field, title, unit].every(text)) throw new TypeError('Expected distinct views with a field, title and unit');
    const axis = axisFields({ field: shareField === true ? field : undefined, xLabel, binned });
    bindings.set(viewId, { viewId, field, title, unit, axis, ...mount(viewId) });
  }
  function bindingFor(viewId: string) {
    const binding = bindings.get(viewId);
    if (!binding) throw new RangeError('Unknown view');
    return binding;
  }
  function screenFor(viewId: string) {
    const binding = bindingFor(viewId);
    if (!binding.handed) {
      binding.handed = true;
      events.notify();
    }
    return binding.screen;
  }
  function setSuspended(viewId: string, suspended: boolean) {
    const binding = bindingFor(viewId);
    if (Boolean(binding.suspended) === suspended) return false;
    binding.suspended = suspended;
    retire();
    return true;
  }
  return {
    bindings, screenFor, setSuspended, subscribe: events.subscribe,
    get version() { return version; },
    enabled: () => Array.from(bindings.values()).some(binding => !binding.suspended),
    rebind(viewId: string) {
      const binding = bindingFor(viewId);
      const next = mount(viewId);
      bindings.set(viewId, { ...binding, ...next, handed: true });
      retire();
      return next.screen;
    },
    dispose() {
      events.dispose();
      bindings.clear();
    },
  };
}
