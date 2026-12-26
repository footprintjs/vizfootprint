const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Every table this definition declares WITH NO CARRIER, and the act that fills
 * each — by table name, `data[name].filledBy`.
 *
 * THE ONE OWNER of "which declared table an act fills", so the def door, the
 * build door, the session's landing and the overview can never disagree about
 * what the same definition says. The twin of `mintedTables` (`./builtin/outputs.ts`), which
 * answers the other door's version of the question (which table an act MINTS).
 *
 * Total over `unknown`, like every reader on this boundary: a malformed entry
 * is refused on its own line (`./actFilled.ts` · `validateActFilled`), and is read here for
 * whatever it does state.
 *
 * ```ts
 * actFilledTables({ data: { nodes: { rows: [] }, edges: { filledBy: 'buildEdges', columns: { id: {} } } } });
 * // Map { 'edges' => 'buildEdges' }
 * ```
 */
export function actFilledTables(def: unknown): ReadonlyMap<string, string> {
  const out = new Map<string, string>();
  if (!isObject(def) || !isObject(def['data'])) return out;
  for (const [table, decl] of Object.entries(def['data'])) {
    if (isObject(decl) && typeof decl['filledBy'] === 'string' && decl['filledBy'].length > 0) out.set(table, decl['filledBy']);
  }
  return out;
}

/**
 * The declared table one ACT fills, by analysis id — the reverse reading, for
 * the session: a commit names the act, and what the act lands is a fact about
 * the def.
 *
 * A scan and not a second index, for `mintedTables`' reason: two maps of
 * the same declaration are two things that can disagree, and an analysis fills
 * at most one table (judged at the door), so the first hit is the answer.
 */
export function tableFilledBy(def: unknown, analysisId: string): string | undefined {
  for (const [table, act] of actFilledTables(def)) if (act === analysisId) return table;
  return undefined;
}
