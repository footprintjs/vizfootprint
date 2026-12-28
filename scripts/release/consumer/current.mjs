/** Run without checkout dependencies. The four fresh apps use the same verified archive. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inHost, pins } from './current-host.mjs';
import { checkCharts, checkHistory, checkPlainTypes, checkReact, checkRuntime, checkVega, history, runExample } from './current-chart.mjs';
import { noExtras } from './isolated.mjs';
import { checkOptional } from './current-optional.mjs';

const archives = process.env.VIZ_ARCHIVES;
assert(archives, 'Set VIZ_ARCHIVES to the tested release directory.');
const online = process.argv.includes('--online');
assert.deepEqual(process.argv.slice(2), online ? ['--online'] : []);
const options = { archives, online };

inHost(options, host => {
  // The archive alone. A hidden dependency on the engine or on a toolchain would surface here.
  const lock = host.install([host.archive]);
  noExtras(lock);
  host.verify(lock, { defaults: true, engine: false });
  runExample(host, 'plain.mjs');
  host.run(process.execPath, ['-e',
    "require('node:assert/strict').equal(typeof require('vizfootprint/dashboard-charts').buildChart, 'function')",
  ]);
  const react = host.install(['react', 'react-dom']);
  noExtras(react, { react: true });
  host.verify(react, { defaults: true, engine: false });
  checkCharts(host);
  runExample(host, 'plain-react.mjs');
  checkPlainTypes(host);
  // The first calculation of a page asks for the engine. Let npm choose which.
  const engine = host.install(['footprintjs']);
  noExtras(engine, { react: true });
  host.verify(engine, { defaults: true });
  runExample(host, 'reader.mjs');
  runExample(host, 'missing-addons.mjs');
  host.verify(host.install(host.vegaPeers), { defaults: true });
  runExample(host, 'vega.mjs');
  console.log('The archive alone, then React, the engine and the optional Vega peers, both module formats passed.');
});

// Reproduce an application with the current Vega pair *before* it adds Viz.
// Optional peers must not displace the app's compatible engines.
inHost(options, host => {
  const before = host.install(['vega', 'vega-lite', 'react', 'react-dom'], { fresh: true });
  const after = host.install([host.archive]);
  host.verify(after, { defaults: true, engine: false });
  for (const name of ['vega', 'vega-lite']) {
    const path = 'node_modules/' + name;
    assert.equal(after.packages[path].integrity, before.packages[path].integrity);
    console.log('Kept ' + name + '@' + before.packages[path].version);
  }
  runExample(host, 'vega.mjs');
  // npm chose the newest engine here. Desk, Make and Story need a StoryDeck that shares it.
  const story = host.install(['storydeck@npm:footprint-storydeck@0.45.0']);
  host.verify(story, { defaults: true });
  runExample(host, 'story-runtime.mjs');
  console.log('Story passed on footprintjs@' + story.packages['node_modules/footprintjs'].version);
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
      // Only the package name is substituted by the archive path until publication.
      const core = join(host.scratch, 'node_modules/vizfootprint');
      const guide = readFileSync(join(core, 'docs/guide/install.md'), 'utf8');
      const major = parseInt(JSON.parse(readFileSync(join(core, 'package.json'), 'utf8')).version, 10);
      const command = 'npm install vizfootprint@' + major + ' ' + peers.join(' ');
      assert(guide.includes(command + '\nnode ' + history + '\n'), 'Keep the tested install in sync with docs/guide/install.md');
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
