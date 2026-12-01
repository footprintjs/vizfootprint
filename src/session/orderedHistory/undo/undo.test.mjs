import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { it } from 'vitest';
import { nativeAndPages, actKindsWithUndo, byteBoundary, privateIssuerSurface } from './public.fixture.mjs';
import { receiverOrders, sendBinding, recoveryBinding, deliveryOrigin } from './receiver.fixture.mjs';
import { checkpointOrders, checkpointRollback } from './checkpoint.fixture.mjs';

it('keeps native undo issuance off the public JavaScript session surface', privateIssuerSurface);
it('reports genuine native undo across two trusted reopens and leaves ordinary and filtered pages intact', nativeAndPages);
it('retains the public ordered kinds and the native undo link together after reopening', actKindsWithUndo);
it('keeps the exact UTF-8 budget and prior adjacent disclosure', byteBoundary);
it.each([
  ['the receiving endpoint and durable acceptance', receiverOrders],
  ['the exact pending body and ID at enqueue', sendBinding],
  ['the bound origin for ordinary and protected delivery', deliveryOrigin],
  ['the exact application evidence on recovery', recoveryBinding],
  ['SQLite checkpoint rollback and a subsequent valid write', checkpointRollback],
  ['the authoritative checkpoint and already-open v2 writer', checkpointOrders],
])('qualifies %s', async (_, run) => {
  const temporary = await mkdtemp(join(tmpdir(), 'viz-undo-'));
  try { await run(temporary); }
  finally { await rm(temporary, {recursive:true, force:true}); }
});
