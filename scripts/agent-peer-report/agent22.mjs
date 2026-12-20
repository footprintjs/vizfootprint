// Exercise only the demo in an extracted CI tree. The normal package gates
// continue to require stable releases, including the committed demo lock.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { owner } from '../native-cohort/installed.mjs';

const agent = '22.0.0-rc.0';
const reader = '3.4.0';
const sri = {
  agentfootprint: 'sha512-CcIAMSk35Crtus8TRR6qOlD6dvDolFqD4Lqh2VTdZmNUnq+i8BW6FqBbV7VG8nr+63BeVoMUu4bgvoUgbNM1Fg==',
  foottrace: 'sha512-HUUTXCnESWKVMQxYGnYEqWeHVU74+yRiSqdo9ql3e2S3VLhjufxNommS8FrdzK7KZnCt68Pr/Hbn/cucXAxtlg==',
};
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const rootLock = 'package-lock.json';
const manifest = 'demo-agent/package.json';
const demoLock = 'demo-agent/package-lock.json';
function pin(name, version) {
  return {version, resolved: 'https://registry.npmjs.org/' + name + '/-/' + name + '-' + version + '.tgz',
    integrity: sri[name]};
}

export function candidate(core, demo, app) {
  assert.equal(app.private, true);
  assert.deepEqual(demo.packages[''].dependencies, app.dependencies);
  const trace = core.packages['node_modules/foottrace'];
  const previous = demo.packages['node_modules/agentfootprint'];
  const link = demo.packages['../node_modules/foottrace'];
  assert.equal(trace.version, '3.3.1');
  assert.equal(link.version, trace.version);
  assert.equal(previous.version, '21.3.0');
  assert.equal(app.dependencies.agentfootprint, previous.version);
  assert.equal(core.packages['node_modules/footprintjs'].version, '14.11.0');
  assert.equal(previous.dependencies.foottrace, '^3.1.0');
  assert.equal(previous.peerDependencies.footprintjs, '^14.11.0');
  Object.assign(trace, pin('foottrace', reader));
  link.version = reader;
  Object.assign(previous, pin('agentfootprint', agent));
  previous.dependencies.foottrace = '^3.4.0 || ^4.0.0';
  previous.peerDependencies.footprintjs = '^14.11.0 || ^15.0.0';
  app.dependencies.agentfootprint = demo.packages[''].dependencies.agentfootprint = agent;
  return [core, demo, app];
}

function installed(root) {
  const demo = join(root, 'demo-agent');
  const paths = { agentfootprint: agent, footprintjs: '14.11.0', foottrace: reader, contextfootprint: '0.1.1' };
  const folder = id => join(id === 'agentfootprint' ? demo : root, 'node_modules', id);
  for (const [name, expected] of Object.entries(paths)) {
    const target = realpathSync(folder(name));
    assert.equal(read(join(target, 'package.json')).version, expected);
    const users = [demo];
    if (name !== 'agentfootprint') users.push(folder('agentfootprint'));
    if (name === 'foottrace') users.push(folder('footprintjs'));
    for (const location of users) {
      const local = createRequire(join(location, 'package.json'));
      assert.equal(owner(local.resolve(name), name, JSON.parse), target);
    }
  }
  const loaded = read(join(folder('agentfootprint'), 'package.json'));
  const locked = read(demoLock).packages['node_modules/agentfootprint'];
  for (const key of ['dependencies', 'peerDependencies', 'peerDependenciesMeta', 'engines', 'bin'])
    assert.deepEqual(loaded[key], locked[key], key);
  console.log('Shared runtime verified', paths);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assert.equal(process.cwd(), realpathSync(join(process.env.RUNNER_TEMP, 'viz-agent22')));
  if (process.argv[2] === 'stage') {
    const paths = [rootLock, demoLock, manifest];
    candidate(...paths.map(read)).forEach((obj, i) => writeFileSync(paths[i], JSON.stringify(obj, null, 2) + '\n'));
  } else {
    assert.equal(process.argv[2], 'verify');
    installed(process.cwd());
  }
}
