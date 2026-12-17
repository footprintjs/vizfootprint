/** The visible projection an arrangement makes of one table's columns, and what it names that the table does not have. */
export interface ArrangedColumns {
  /** The columns to ask for and to draw, in order: the key first, then the names `order` leads with, then the engine's own. */
  readonly columns: readonly string[];
  /** The columns actually hidden — present in this table, and not the key. What the readout counts and "show all" clears. */
  readonly hidden: readonly string[];
  /** Names the arrangement holds that this table does not have — said once, never a silent rewrite of the trace (R6). */
  readonly missing: readonly string[];
}

/**
 * THE ARRANGEMENT APPLIED — the one owner of what a sheet asks for and what it
 * draws.
 *
 * Two laws live here and nowhere else:
 *
 * **The key is never hidden and always first (R3).** It is the row's identity:
 * a row click selects on it, the window names it, and a grid whose identity
 * column had been taken away could still be scrolled but no longer read. So a
 * `hidden` list naming the key does not hide it, and an `order` list that puts
 * it second does not move it. (The refusal a person SEES for trying is the
 * grid's — `Sheet.tsx` — because only the grid has a status line.)
 *
 * **A name the table does not have is IGNORED, not repaired (R6).** A branch
 * without the derived column, or a refreshed schema that dropped one, leaves
 * the trace holding a name that no longer resolves. Rewriting the trace to
 * match would be forging the record of an act; refusing to draw would be a
 * broken grid. So the name is skipped and RETURNED in `missing`, for the grid
 * to say once in words.
 *
 * Called TWICE per render, deliberately: over the columns the sheet knows
 * about (what the next window ASKS for — a hidden column is never read, R4)
 * and over the columns the engine ANSWERED (what the grid draws). Same law
 * both times.
 */
export function arrangeColumns(engineColumns: readonly string[], key: string | undefined, arrangement: { readonly order?: readonly string[]; readonly hidden?: readonly string[] }): ArrangedColumns {
  const has = new Set(engineColumns);
  const named = [...(arrangement.order ?? []), ...(arrangement.hidden ?? [])];
  const hidden = (arrangement.hidden ?? []).filter((name) => has.has(name) && name !== key);
  const away = new Set(hidden);
  // the leading order, minus what is hidden (an arrangement that both hides and
  // leads with a column is not a contradiction: hiding it wins, and the order
  // keeps the name for when it comes back)
  const leading = (arrangement.order ?? []).filter((name) => has.has(name) && !away.has(name) && name !== key);
  const led = new Set(leading);
  const rest = engineColumns.filter((name) => !away.has(name) && !led.has(name) && name !== key);
  const body = [...leading, ...rest];
  return {
    columns: key !== undefined && has.has(key) ? [key, ...body] : body,
    hidden,
    missing: [...new Set(named.filter((name) => !has.has(name)))],
  };
}
