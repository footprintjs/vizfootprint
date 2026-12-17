import assert from 'node:assert/strict';
import { Selection } from '@uwdata/mosaic-core';
import { causeOf, mosaicSelection } from 'vizfootprint/mosaic';
import { SourceRegistry, isRejection } from 'vizfootprint/selection';

const selection = Selection.crossfilter();
const port = mosaicSelection(selection);
assert.equal(port.native().selection, selection);
const source = new SourceRegistry().register('sales', { actor: 'user' });
const cause = { requestedBy: 'user', computedBy: 'user' };
const clause = port.clause({ kind: 'interval', source, field: 'amount', value: [10, 20], cause });
assert(!isRejection(clause), clause.detail);
port.update(clause);
assert.equal(selection.clauses.length, 1);
assert.deepEqual(causeOf(selection.active), cause);
assert.equal(String(selection.active.predicate), '("amount" BETWEEN 10 AND 20)');
assert.equal(selection.skip(port.client(source), selection.active), true);
