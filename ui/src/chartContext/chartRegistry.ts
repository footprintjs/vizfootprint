import { describe } from './describe.js';
import { storeFor, type DashboardContext } from './store.js';

// The provider owns the projection code. An unbound chart only reads the
// optional registry, and a headless context still needs no React adapter.
type ChartRegistry = ReturnType<typeof storeFor> & { readonly describe: typeof describe };
const registries = new WeakMap<DashboardContext, ChartRegistry>();

export function chartRegistry(context: DashboardContext): ChartRegistry | null {
  let registry = registries.get(context);
  if (!registry) {
    // A reader from another instance cannot accept local chart commits.
    const store = storeFor(context);
    if (!store) return null;
    registry = { ...store, describe };
    registries.set(context, registry);
  }
  return registry;
}
