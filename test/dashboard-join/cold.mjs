import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = mkdtempSync(join(tmpdir(),'viz-dashboard-join-'));
const worker = fileURLToPath(new URL('./worker.mjs',import.meta.url));
function sequence(name, steps) {
  const path = join(dir, name + '.sqlite');
  return steps.map(step => {
    const result=spawnSync(process.execPath,[worker,path,step],
      {encoding:'utf8',timeout:10_000,stdio:['ignore','pipe','inherit']});
    if (result.error) throw result.error;
    const interrupted=step.startsWith('crash');
    assert.equal(result.status,interrupted?73:0,step);
    assert.equal(result.signal,null);
    return interrupted?{step,status:result.status}:JSON.parse(result.stdout);
  });
}
try {
  const normal = sequence('normal',['ordinary','first','drain','crashPublish','handoff','append','crashAccept','recover']);
  const pending = sequence('pending',['first','drain','crashPending','resolvePending']);
  const revoked = sequence('revoked',['first','drain','revoked','handoff']);
  const immediate = sequence('immediate',['first','drain','immediate','handoff']);
  const proof = sequence('proof',['first','drain','immediate','append','applySuccessor','crossFirst',
    'acceptSuccessor','crossRecover','recover']);
  const occupied = sequence('occupied',['first','drain','occupied']);
  const bound = sequence('bound',['first','drain','bound']);
  console.log(JSON.stringify({runtime:process.version,normal,pending,revoked,immediate,proof,occupied,bound},null,2));
} finally {
  rmSync(dir,{recursive:true,force:true});
}
