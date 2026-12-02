import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import * as publicSession from 'vizfootprint/session';
import { ordinary, phase } from './dashboard-join/fixture.mjs';

it('offers the owned join only through the opt-in session entry', () => {
  expect(publicSession.openDashboardJoin).toBeTypeOf('function');
  expect(publicSession.openJoinedValueOmissionReader).toBeUndefined();
});
it('reopens the exact applied prefix and joined suffix without duplicate application', async () => {
  const dir=mkdtempSync(join(tmpdir(),'viz-public-join-'));
  try {
    const path=join(dir,'main.sqlite');
    await ordinary();
    for (const stage of ['first','drain','publish','handoff','append','send','recover']) await phase(path,stage);
    const pending=join(dir,'pending.sqlite');
    for (const stage of ['first','drain','pending','resolvePending']) await phase(pending,stage);
    const revoked=join(dir,'revoked.sqlite');
    for (const stage of ['first','drain','revoked','handoff']) await phase(revoked,stage);
    const success=join(dir,'immediate.sqlite');
    for (const stage of ['first','drain','immediate','handoff']) await phase(success,stage);
  } finally {rmSync(dir,{recursive:true,force:true});}
});
