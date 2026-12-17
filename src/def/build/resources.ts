import type { ResourceDecl, ResourceInfo, ResourceSnapshot } from '../../source/index.js';
import { resourceInfoFromCarrier } from '../../source/resource.js';

/**
 * A declared resource as a build HOLDS it: what to re-open it with, and what
 * landed for it — held TOGETHER, which is the whole point. A declared resource
 * always lands (either builder raises anything else), so pairing the two makes
 * "a name to re-read with nothing landed for it" UNREPRESENTABLE instead of a
 * branch nothing can reach: the refresh door routes off this map and is handed
 * both, so `runResource` has no absent-landing arm to guard.
 */
export interface LandedResource {
  readonly decl: ResourceDecl;
  readonly info: ResourceInfo;
}

/**
 * Where a build keeps its declared resources: the pair per name, the FACTS
 * record the runtime reads, and the BODIES only `Dashboard.resource` hands out.
 * Three views of one landing, written at one place ({@link landResource}) so no
 * caller can write one and forget another.
 */
export interface ResourceStore {
  readonly landed: Map<string, LandedResource>;
  readonly info: Record<string, ResourceInfo>;
  readonly bodies: Map<string, ResourceSnapshot>;
}

export const resourceStore = (): ResourceStore => ({ landed: new Map(), info: {}, bodies: new Map() });

/** THE ONE WRITE — both builders' first landing and the refresh door's re-landing go through here. */
export function landResource(store: ResourceStore, name: string, decl: ResourceDecl, snap: ResourceSnapshot, via = decl.via): void {
  const info = resourceInfoFromCarrier(decl, snap, via);
  store.landed.set(name, { decl, info });
  store.info[name] = info;
  store.bodies.set(name, snap);
}

/**
 * SAY THAT BYTES ARE ARRIVING, and hand back the act that stops saying it.
 *
 * The facts record is what every session's overview reads (`../types.ts` ·
 * `DashboardRuntime.resources`), so a word written here reaches a reader while
 * a 169 MB body is still on the wire — the difference between a row that looks
 * settled and one that says it is moving. Everything else on the row is
 * untouched, because everything else is still true: those ARE the bytes this
 * dashboard holds, and they stay held whether or not the read arrives.
 *
 * The ending act takes whatever is held THEN — the new landing if it arrived,
 * the old one if it did not — and drops the word, which restores the row to the
 * shape it has when nothing is in flight, key for key.
 */
export function markArriving(store: ResourceStore, name: string): () => void {
  const held = store.info[name]!;
  store.info[name] = { ...held, state: 'arriving' };
  return () => {
    const now = store.info[name]!;
    // a landing that ARRIVED already replaced the row with a fresh one that has no word on it
    // (`landResource`); anything else left ours standing, so ours is the one to take back
    if ('state' in now) {
      const { state: _arriving, ...settled } = now;
      store.info[name] = settled;
    }
  };
}
