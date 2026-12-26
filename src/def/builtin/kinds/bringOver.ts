import { broughtColumnNames } from '../../../analysis/bringOver/columns.js';
import type { KindFacts } from '../kind.js';
import { joinsFor } from '../ties.js';
import type { BringOverDecl } from '../transforms.js';

/** Columns of the table that a relation points at, written beside the pointer. */
export const bringOver: KindFacts<BringOverDecl> = {
  builtin: 'bringOver',
  lands: 'columns',
  takes: {
    required: { table: 'string', from: 'string', columns: 'names' },
    // No `joins` option: which ties are followed is read off the declared
    // relations, never typed in. A record that could name its own join could
    // name one nobody declared, and the relation would stop being the permission.
    optional: { id: 'string' },
  },
  reads(record, { relations = [] }) {
    const joins = joinsFor(record, relations);
    return { own: joins.map(({ column }) => column), beside: { table: record.from, columns: [...new Set([...joins.map(({ key }) => key), ...record.columns])] } };
  },
  ownTable: 'edges',
  // the names of its columns come from the relations, so the record names none
  names: () => ({ columns: [], all: false }),
  columns: (record, relations) => broughtColumnNames(joinsFor(record, relations), record.columns),
};
