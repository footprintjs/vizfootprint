import { readsOf, readsOfColumn } from '../../../derive/reads.js';
import { isObject } from '../../record.js';
import { absenceRead } from '../context.js';
import type { KindFacts } from '../kind.js';
import type { DeriveDecl } from '../transforms.js';
import { onItsTable, withStates } from './shared.js';

/** A column written as a tree of operations. */
export const derive: KindFacts<DeriveDecl> = {
  builtin: 'derive',
  lands: 'columns',
  takes: {
    // No `absence` option, for `bringOver`'s reason: the absence vocabulary is
    // the def's, and a record that could name its own would name one nobody
    // declared. The TREE is checked for shape here and judged against the
    // table's columns at the session's door, where the columns are known.
    // `column` carries the whole declaration, `over` included: the group is part
    // of what a column IS, not a second option beside it.
    required: { name: 'string', column: 'tree' },
    optional: { table: 'string', id: 'string', receipt: 'receipt' },
  },
  reads: (record, context) => ({ own: withStates(readsOfColumn(record.column).reads, absenceRead(record, context)) }),
  names: ({ name }) => ({ columns: [name], all: true }),
  settled: onItsTable,
  keepsAbsence: true,
  madeOf({ column }, say) {
    const reads = readsOf(isObject(column) ? column['expr'] : undefined, []);
    return `${reads.length === 0 ? '' : ` from ${say.list(reads.map((read) => say.text(read)))}`}${say.receipt()}`;
  },
};
