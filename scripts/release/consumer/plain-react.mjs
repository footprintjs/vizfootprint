// Run in an app with the archive and React, and without FootPrintJS.
import assert from 'node:assert/strict';
import manifest from 'vizfootprint/package.json' with { type: 'json' };

await assert.rejects(import('footprintjs'), { code: 'ERR_MODULE_NOT_FOUND' });

// Desk and story ask for StoryDeck, and make for the calculations. Everything else opens.
const asks = new Map([['./studio/desk', /npm install storydeck@/], ['./studio/story', /npm install storydeck@/], ['./studio/make', /Cannot find package 'footprintjs'/]]);
const browserOnly = './ui/umd';
const doors = Object.keys(manifest.exports).filter(door => /^\.\/(ui|studio)(\/|$)/.test(door) && !door.endsWith('.css') && door !== browserOnly);
assert(doors.length > 40, 'Few doors were tried: ' + doors.length);
for (const door of doors) {
  const opened = import('vizfootprint' + door.slice(1));
  if (asks.has(door)) await assert.rejects(opened, asks.get(door), door);
  else await opened;
}
console.log('PASS the entries of the charts and of Studio without FootPrintJS: ' + (doors.length - asks.size));
