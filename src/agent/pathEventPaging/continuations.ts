/**
 * The continuations one registration holds.
 *
 * A cut copies no event, so what a registration keeps is this store and
 * nothing else: per cut, one continuation for each page position it issued.
 * The store is bounded whatever the number of events in a cut. It holds the
 * newest {@link cutsHeld} cuts and, of each, the newest
 * {@link continuationsPerCut} continuations. At a bound the oldest is dropped.
 * Serving a page makes its own continuation and the one it hands out the two
 * newest of their cut ({@link continuationStore} `renew`, and `hold` for one
 * not issued before), so a retry of the page just served finds both.
 */
export const cutsHeld = 4;
export const continuationsPerCut = 1024;

export interface HeldPosition<Cut> {
  readonly cut: Cut;
  readonly from: number;
}

export function continuationStore<Cut extends object>() {
  // Both maps keep insertion order, so the first entry is the oldest.
  const cuts = new Map<Cut, Map<number, string>>();
  const held = new Map<string, HeldPosition<Cut>>();

  return {
    /** Start holding a cut. */
    open(cut: Cut): void {
      if (cuts.size === cutsHeld) {
        const [oldest, positions] = cuts.entries().next().value!;
        for (const continuation of positions.values()) held.delete(continuation);
        cuts.delete(oldest);
      }
      cuts.set(cut, new Map());
    },

    /** The continuation already issued for a position, so a retried page names the same one. */
    issuedAt(cut: Cut, from: number): string | undefined {
      return cuts.get(cut)?.get(from);
    },

    /** Make a position's continuation the newest of its cut: the page it opens was just served. */
    renew(cut: Cut, from: number): void {
      const positions = cuts.get(cut);
      const continuation = positions?.get(from);
      if (!positions || continuation === undefined) return;
      positions.delete(from);
      positions.set(from, continuation);
    },

    /** Hold a new continuation for a position of a held cut. A cut that is no longer held takes none. */
    hold(cut: Cut, from: number, continuation: string): void {
      const positions = cuts.get(cut);
      if (!positions) return;
      if (positions.size === continuationsPerCut) {
        const [oldest, dropped] = positions.entries().next().value!;
        positions.delete(oldest);
        held.delete(dropped);
      }
      positions.set(from, continuation);
      held.set(continuation, { cut, from });
    },

    /** Where a continuation points, while it is held. */
    at(continuation: string): HeldPosition<Cut> | undefined {
      return held.get(continuation);
    },

    clear(): void {
      cuts.clear();
      held.clear();
    },

    /** What is held now: the registration's whole memory. */
    size(): { readonly cuts: number; readonly continuations: number } {
      return { cuts: cuts.size, continuations: held.size };
    },
  };
}
