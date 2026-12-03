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
it('requires the entire applied successor page on first acknowledgement and recovery', async () => {
  const dir=mkdtempSync(join(tmpdir(),'viz-join-application-'));
  try {
    const path=join(dir,'crossed.sqlite');
    for (const stage of ['first','drain','immediate','append','applySuccessor','crossFirst',
      'acceptSuccessor','crossRecover','recover']) await phase(path,stage);
  } finally {rmSync(dir,{recursive:true,force:true});}
});
it('requires a fresh inbox across reader keys even when there are no deliveries', async () => {
  const dir=mkdtempSync(join(tmpdir(),'viz-join-inbox-'));
  try {
    for (const mode of ['occupied','bound']) {
      const path=join(dir,mode+'.sqlite');
      for (const stage of ['first','drain',mode]) await phase(path,stage);
    }
  } finally {rmSync(dir,{recursive:true,force:true});}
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

it('holds a durable state written before the public-name change until the host says its keys were respelled, then continues it', async () => {
  const dir=mkdtempSync(join(tmpdir(),'viz-join-earlier-keys-'));
  try {
    // A source: refused in words, then respelled and continued, and its join published.
    const path=join(dir,'earlier.sqlite');
    for (const stage of ['first','drain','earlierSource','handoff','append','send','recover']) await phase(path,stage);
    // A published successor: the same, and the rest of its life needs no statement.
    const published=join(dir,'earlier-successor.sqlite');
    for (const stage of ['first','drain','immediate','earlierSuccessor','append','send','recover']) await phase(published,stage);
  } finally {rmSync(dir,{recursive:true,force:true});}
});

it('says in words what the door can know before it reads custody', async () => {
  const dir=mkdtempSync(join(tmpdir(),'viz-join-words-'));
  try {
    const path=join(dir,'words.sqlite');
    for (const stage of ['first','refuseInWords']) await phase(path,stage);
  } finally {rmSync(dir,{recursive:true,force:true});}
});

it.each([
  ['unproved enrollment', ['refuseEnrollment']],
  ['unproved application', ['first','refuseApplication']],
  ['stale publication', ['first','drain','refusePublication']],
  ['crossed successor', ['first','drain','immediate','refuseSuccessor']],
  ['missing publication fence', ['first','drain','missingFence']],
  ['unresolved publication refusal', ['first','drain','unresolvedRefusal']],
])('withholds %s at the public door', async (_case, stages) => {
  const dir=mkdtempSync(join(tmpdir(),'viz-join-refusals-'));
  try {
    const path=join(dir,'case.sqlite');
    for (const stage of stages) await phase(path,stage);
  } finally {rmSync(dir,{recursive:true,force:true});}
});
