/** The hooks of an adapter the frame calls, each of which may throw. */
export type LayerHook = 'check' | 'facts' | 'describe' | 'seriesKey' | 'mount' | 'update';

/** What a thrown value says, read without trusting it: a message, a value as text, or the fact that it cannot be read. */
export function thrownWords(thrown: unknown): string {
  try {
    const text = thrown instanceof Error ? thrown.message : String(thrown);
    return text === '' ? 'with no message' : `"${text}"`;
  } catch {
    return 'a value that cannot be read as text';
  }
}

/**
 * THE SENTENCE A FAILED LAYER IS REPLACED BY, one owner. An adapter's hook
 * threw, so that layer alone is not drawn: this sentence stands in its place
 * and in the frame's warning collection, and every other layer still draws.
 */
export function layerThrew(layerId: string, kind: string, hook: LayerHook, thrown: unknown): string {
  return `layer "${layerId}" is not drawn: the ${kind} adapter's ${hook} threw ${thrownWords(thrown)}.`;
}

/** A layer refused alone, for what only it got wrong (no words for a reader, a channel it does not bind). */
export function layerRefused(layerId: string, why: string): string {
  return `layer "${layerId}" is not drawn: ${why}`;
}

/** Calls one hook, and hands back its answer or the sentence that replaces the layer. */
export function attempt<T>(layerId: string, kind: string, hook: LayerHook, call: () => T): { readonly value: T } | { readonly failed: string } {
  try {
    return { value: call() };
  } catch (thrown) {
    return { failed: layerThrew(layerId, kind, hook, thrown) };
  }
}
