/** Run without checkout dependencies. The three fresh apps use the same verified archives. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inHost, noExtras, pins } from './current-host.mjs';
import { checkHistory, checkReact, checkRuntime, history, runExample } from './current-chart.mjs';
import { checkOptional } from './current-optional.mjs';

const archives = process.env.VIZ_ARCHIVES;
assert(archives, 'Set VIZ_ARCHIVES to the tested release directory.');
const online = process.argv.includes('--online');
assert.deepEqual(process.argv.slice(2), online ? ['--online'] : []);
const options = { archives, online };

inHost(options, host => {
  // Let npm choose the peers first. A hidden toolchain dependency would surface here.
  const lock = host.install(Object.values(host.files));
  noExtras(lock);
  host.verify(lock, { defaults: true });
  checkRuntime(host);
  console.log('Default peers, no agent or StoryDeck, both module formats passed.');
});

const apps = [
  { react: '18.3.1', types: '18.3.31', domTypes: '18.3.7' },
  { react: '19.3.1', types: '19.3.4', domTypes: '19.3.0', quickStart: true },
];
for (const { react, types, domTypes, quickStart } of apps) {
  inHost(options, host => {
    const peers = ['footprintjs@' + pins.footprintjs.version, 'foottrace@' + pins.foottrace.version,
      'react@' + react, 'react-dom@' + react];
    const names = ['vizfootprint', 'vizfootprint-ui', 'vizfootprint-studio'];
    const initial = host.install([...names.map(name => host.files[name]), ...peers]);
    noExtras(initial);
    host.verify(initial, { libraries: names });
    if (quickStart) {
      // Only package names are substituted by archive paths until publication.
      const readme = readFileSync(join(host.scratch, 'node_modules/vizfootprint/README.md'), 'utf8');
      const command = 'npm install ' + [...names, ...peers].join(' ');
      assert(readme.includes(command + '\nnode ' + history + '\n'), 'Keep the tested install in sync with the README');
      checkHistory(host);
    }

    const typed = host.install([host.files['vizfootprint-vega-lite'], 'typescript@5.9.3',
      '@types/node@22.20.1', '@types/react@' + types, '@types/react-dom@' + domTypes]);
    noExtras(typed);
    host.verify(typed);
    checkReact(host);
    checkRuntime(host);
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
