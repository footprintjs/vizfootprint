// Run from an isolated React application with neither optional integration.
import assert from 'node:assert/strict';

import manifest from 'vizfootprint/package.json' with { type: 'json' };

const peers = manifest.peerDependencies;
await assert.rejects(import('vizfootprint/vega-lite'), error => {
  assert.ok(error.message.includes(`npm install vega@${peers.vega} vega-lite@${peers['vega-lite']}`));
  return true;
});
for (const entry of ['desk', 'make', 'story']) {
  await assert.rejects(import('vizfootprint/studio/' + entry), error => {
    for (const range of peers.storydeck.split(' || ')) {
      assert.ok(range.startsWith('^'), 'Specify the supported minimum for each StoryDeck line');
      assert.ok(error.message.includes('npm install storydeck@npm:footprint-storydeck@' + range.slice(1)));
    }
    return true;
  });
}
