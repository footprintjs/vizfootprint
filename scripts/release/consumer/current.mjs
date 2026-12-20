/** Run without checkout dependencies. The five fresh apps use the same verified archive. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inHost, pins } from './current-host.mjs';
import { checkHistory, checkReact, checkRuntime, checkVega, history, runExample } from './current-chart.mjs';
import { registryEntry } from '../../native-cohort/registry-lock.mjs';
import { noExtras } from './isolated.mjs';
import { checkOptional } from './current-optional.mjs';

const archives = process.env.VIZ_ARCHIVES;
assert(archives, 'Set VIZ_ARCHIVES to the tested release directory.');
const online = process.argv.includes('--online');
assert.deepEqual(process.argv.slice(2), online ? ['--online'] : []);
const options = { archives, online };

inHost(options, host => {
  // Let npm choose the peers first. A hidden toolchain dependency would surface here.
  const lock = host.install([host.archive]);
  noExtras(lock);
  host.verify(lock, { defaults: true });
  runExample(host, 'reader.mjs');
  host.run(process.execPath, ['-e',
    "require('node:assert/strict').equal(typeof require('vizfootprint/dashboard-charts').buildChart, 'function')",
  ]);
  const react = host.install(['react', 'react-dom']);
  noExtras(react, { react: true });
  host.verify(react, { defaults: true });
  checkRuntime(host);
  runExample(host, 'missing-addons.mjs');
  host.verify(host.install(host.vegaPeers), { defaults: true });
  runExample(host, 'vega.mjs');
  console.log('Headless install, then React and optional Vega peers, both module formats passed.');
});

// Keep the first 4.x reader working even when a bare install resolves newer versions.
inHost(options, host => {
  const engine = { version: '15.2.0', integrity: 'sha512-8vy7dofTWc/ck3s7JjGCRoEZfdjJwJHZ6yYf2zsURsuliswIF/y8czI6fzOgizzCcaWUNLG0ZhNuAGua/9HRBQ==' };
  const reader = { version: '4.0.0', integrity: 'sha512-5zfq0c60PGxWjFX2yq3BXMnTMntf0giqpNZUNGNavhANw2V51upMFBmgff/DVJZRpQLw3zBU2SoDl2ZqkBufYA==' };
  const lock = host.install([host.archive, 'footprintjs@' + engine.version, 'foottrace@' + reader.version]);
  noExtras(lock);
  host.verify(lock, { defaults: true });
  registryEntry(lock, 'footprintjs', engine);
  registryEntry(lock, 'foottrace', reader);
  runExample(host, 'reader.mjs');
  console.log('FootPrintJS 15.2.0 and one shared Foottrace 4.0.0 passed.');
});

// Reproduce an application with the current Vega pair *before* it adds Viz.
// Optional peers must not displace the app's compatible engines.
inHost(options, host => {
  const before = host.install(['vega', 'vega-lite', 'react', 'react-dom'], { fresh: true });
  const after = host.install([host.archive]);
  host.verify(after, { defaults: true });
  for (const name of ['vega', 'vega-lite']) {
    const path = 'node_modules/' + name;
    assert.equal(after.packages[path].integrity, before.packages[path].integrity);
    console.log('Kept ' + name + '@' + before.packages[path].version);
  }
  runExample(host, 'vega.mjs');
});

const apps = [
  { react: '18.3.1', types: '18.3.31', domTypes: '18.3.7' },
  { react: '19.3.1', types: '19.3.4', domTypes: '19.3.0', quickStart: true },
];
for (const { react, types, domTypes, quickStart } of apps) {
  inHost(options, host => {
    const peers = ['footprintjs@' + pins.footprintjs.version, 'foottrace@' + pins.foottrace.version,
      'react@' + react, 'react-dom@' + react];
    const initial = host.install([host.archive, ...peers]);
    noExtras(initial, { react: true });
    host.verify(initial);
    if (quickStart) {
      // Only package names are substituted by archive paths until publication.
      const readme = readFileSync(join(host.scratch, 'node_modules/vizfootprint/README.md'), 'utf8');
      const command = 'npm install vizfootprint ' + peers.join(' ');
      assert(readme.includes(command + '\nnode ' + history + '\n'), 'Keep the tested install in sync with the README');
      checkHistory(host);
    }

    const typed = host.install(['typescript@5.9.3',
      '@types/node@22.20.1', '@types/react@' + types, '@types/react-dom@' + domTypes]);
    noExtras(typed, { react: true });
    host.verify(typed);
    checkReact(host);
    checkRuntime(host);
    checkVega(host);
    console.log('React ' + react + ' strict NodeNext, bundler, README chart, history and reader passed.');

    if (quickStart) {
      const agent = host.install(['agentfootprint@' + pins.agentfootprint.version]);
      host.verify(agent, { agent: true });
      runExample(host, 'agent.mjs');
      const checkpoint = 'node_modules/vizfootprint/skills/vizfootprint/examples/agent.mjs';
      assert.match(host.run(process.execPath, [checkpoint]), /previous dialogue retained, two independent reads/);
      checkOptional(host);
      host.verify(JSON.parse(readFileSync(join(host.scratch, 'package-lock.json'), 'utf8')), { agent: true });
      console.log('AgentFootprint ' + pins.agentfootprint.version + ', Story and native Mosaic runtime passed.');
    }
  });
}
