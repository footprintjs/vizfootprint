import assert from 'node:assert/strict';
import { registryEntry } from '../../native-cohort/registry-lock.mjs';

// The candidate is an explicit consumer of the archives. It never participates
// in the checkout install, release lock or the stable registry checker.
const stable = { agentfootprint: '20.23.0', footprintjs: '14.6.0', foottrace: '2.3.2' };
const candidate = { agentfootprint: '21.0.0-rc.0', footprintjs: '14.11.0', foottrace: '3.3.1' };
export const candidateIntegrity = Object.freeze({
  agentfootprint: 'sha512-Yodwt66mRDBmi5DOQ4iJU+5bETHmocNPuDyUDa2fB3D3A6jUo20E26g1MKE37DnPk937I30UcO4WzE+ktPlc5A==',
  footprintjs: 'sha512-3Hevi/cxaCJx0b4gsULJ7qbJM9+Fpu5YS/T5t477H50jYbJOT9bTtLJg71yVTMuBtYb0U0O+dNt+T8WYEiImGg==',
  foottrace: 'sha512-EeGa+UoCLFe7Jx89YHE/vGSKvTNQgIl8BbCR7M4QY6zrb84I7Ue709lqPVqVemrADgQEejeQf5nFjeHt2lOPlA==',
});

export function readerDependencies({ full, agent21RC }) {
  assert(!agent21RC || full, '--agent21-rc requires --full');
  const { agentfootprint, ...readers } = agent21RC ? candidate : stable;
  return full ? { ...readers, agentfootprint } : readers;
}

export function verifyReaderGraph(lock, options) {
  const selected = readerDependencies(options);
  const agents = Object.entries(lock.packages).filter(([path, item]) =>
    /(^|\/)node_modules\/agentfootprint$/.test(path) || item.name === 'agentfootprint');
  if (!options.full) assert.equal(agents.length, 0, 'base consumer must not install AgentFootprint');
  for (const [name, version] of Object.entries(selected)) {
    if (options.agent21RC && name === 'agentfootprint') {
      assert.equal(agents.length, 1, 'one candidate agent required');
      const [[path, item]] = agents;
      assert.equal(path, 'node_modules/agentfootprint');
      assert.equal(item.version, version);
      assert.equal(item.resolved, `https://registry.npmjs.org/agentfootprint/-/agentfootprint-${version}.tgz`);
      assert.equal(item.integrity, candidateIntegrity.agentfootprint, 'wrong candidate integrity');
    } else {
      const pin = options.agent21RC ? { version, integrity: candidateIntegrity[name] } : undefined;
      assert.equal(registryEntry(lock, name, pin).version, version);
    }
  }
}
