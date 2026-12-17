import type { RenderRow } from './types.js';
import type { NearbyInput } from '../charts/nearby/types.js';
import { rowIdOf } from '../charts/hover/index.js';
import { bindRowKey, pickField } from '../charts/nearby/selection.js';
import { cellOf } from './rowValues.js';

/** Preserve the declared key type. A hover id that names two cells cannot authorize a selection. */
export function bindPickCells(options: NearbyInput | undefined, rows: readonly RenderRow[], idField = 'id') {
  if (!options?.field) return options;
  const bound = bindRowKey(options, idField);
  return {
    ...bound,
    cells(ids: readonly string[]) {
      if (!pickField(bound)) return;
      const cells = new Map<string, string | number | undefined>();
      for (const row of rows) {
        const cell = cellOf(row, idField);
        const id = rowIdOf(cell);
        if (id !== undefined)
          cells.set(
            id,
            cells.has(id) || (typeof cell !== 'string' && typeof cell !== 'number') ? undefined : cell,
          );
      }
      const result = ids.map((id) => cells.get(id));
      return result.every((v): v is string | number => v !== undefined) ? result : undefined;
    },
  };
}
