import { keyOf } from '../context.js';
import type { KindFacts } from '../kind.js';
import type { KeyedColumnDecl } from '../transforms.js';

/** A column of values that the host computed, one per key. */
export const keyedColumn: KindFacts<KeyedColumnDecl> = {
  builtin: 'keyedColumn',
  lands: 'columns',
  takes: {
    // The derive record's twin, and it names no key for `bringOver`'s reason: the
    // join column is the def's to declare (`data[table].key`). The pairs are judged
    // whole here, as data — they need no table to be judged. The table is
    // REQUIRED: the key is declared per table, so the record names which.
    required: { name: 'string', values: 'pairs', table: 'string' },
    optional: { id: 'string', receipt: 'receipt' },
  },
  reads({ table }, context) {
    const key = keyOf(context, table);
    return { own: key === undefined ? [] : [key] };
  },
  names: ({ name }) => ({ columns: [name], all: true }),
  tooLarge: ({ table, values }, rows) =>
    values.length <= rows ? undefined : `a keyed column has at most one value per row, and table "${table}" has ${String(rows)} row${rows === 1 ? '' : 's'} — this one brings ${String(values.length)} pairs`,
  madeOf: (_, say) => say.receipt(),
};
