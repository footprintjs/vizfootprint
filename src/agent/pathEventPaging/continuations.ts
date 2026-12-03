/**
 * The continuations one registration holds.
 *
 * Per cut, one continuation for each page position it issued. The store holds
 * the newest {@link cutsHeld} cuts; opening one more drops the oldest cut and
 * every continuation of it.
 */
export const cutsHeld = 4;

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

    /** Hold a new continuation for a position of a held cut (the pager asks only for one it holds). */
    hold(cut: Cut, from: number, continuation: string): void {
      cuts.get(cut)!.set(from, continuation);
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
  };
}
