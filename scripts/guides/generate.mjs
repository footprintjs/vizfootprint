import { readdirSync } from 'node:fs';
import { deepStrictEqual } from 'node:assert/strict';
import { checkedFile, document, read, snippet } from './document.mjs';
import { foundationSummary } from './foundations.mjs';
import { libraryIndex, releaseTag } from './library.mjs';
import { atRelease, guideFiles } from './release-links.mjs';

const write = process.argv.length === 2;
if (!write) deepStrictEqual(process.argv.slice(2), ['--check']);
const programs = readdirSync(new URL('../../examples/', import.meta.url))
  .filter(file => file.endsWith('.mjs')).sort();
const { files, version, workspaces } = JSON.parse(read('package.json'));
const shipped = files.filter(name => /^examples\/[^/]+\.mjs$/.test(name)).sort();
deepStrictEqual(shipped, programs.map(file => 'examples/' + file));
const rows = programs.map(file => {
  const title = read('examples/' + file).match(/^\/\/ @example (.+)$/m)?.[1];
  if (!title) throw Error('Add a one-line // @example to ' + file);
  return '| [' + file + '](' + file + ') | ' + title + ' |';
});

const calculating = programs.filter(file => read('examples/' + file).includes("'vizfootprint/calculations'")).map(file => '`' + file + '`');

// Retag feature guides in the checkout even when only their links ship.
const TASKS = 'docs/dashboard-tasks.md'; // stays in the checkout, and the contributing links lead to it
const guides = new Set(guideFiles('', [...files, TASKS, 'src', ...workspaces.map(dir => dir + '/src')]));
const generated = ['src/library.md', 'examples/README.md', 'skills/vizfootprint/README.md', 'skills/vizfootprint/references/comparison.md'];
for (const file of guides) {
  if (generated.includes(file)) continue;
  const original = read(file);
  const text = file === TASKS ? foundationSummary(original) : original;
  const tagged = atRelease(text, version);
  if (tagged !== original) checkedFile(file, tagged, write);
}
document('src/library.md', libraryIndex(), write);
const exampleSource = `https://github.com/footprintjs/vizfootprint/blob/${releaseTag}/examples/`;
document('examples/README.md', [
  '# Runnable examples', '',
  'Find a [public import, source file or feature guide](../src/library.md) in VizFootprint.', '',
  'Run a file with Node 22 or 24 from a built checkout or an installed package. For example, run `node examples/selection-history.mjs` from the package root.', '',
  'These calculate, so they also need `npm install footprintjs` in your app: ' + calculating.join(', ') + '.', '',
  '| Program | What to look for |', '| --- | --- |', ...rows, '',
  'For the two-turn assistant, see the [agent example](../skills/vizfootprint/README.md).', '',
  '[Run the complete browser walkthrough](' + exampleSource + 'host-walkthrough/README.md) from the source checkout with the release archive. Follow two turns, decline a change, approve another and reopen a saved citation.', '',
  '[Compose measured marks](' + exampleSource + 'composition/README.md) from the source checkout. Load a custom forecast diamond beside a stock bar and check the evidence after a value changes.', '',
  '[Check responsive charts and overlays](' + exampleSource + 'frame-foundations/README.md) against an installed package. In a built checkout run `node test/native-mark-browser/lazy.mjs` to exercise a delayed chart beside a main-entry chart.', '',
  '[Renderer comparison](' + exampleSource + 'renderer-bridge/README.md) (source checkout only). Run `node examples/renderer-bridge/smoke.mjs <vizfootprint.tgz>` with the release archive. It checks the same two charts in VizBar, visx and Highcharts, including keyboard selection, temporary pointing and revoked access.',
].join('\n'), write);

const dir = 'skills/vizfootprint/';
const example = snippet(read(dir + 'examples/agent.mjs'), 'continue');
const template = atRelease(read('scripts/guides/quickstart.md'), version);
deepStrictEqual(template.split('<!-- continue -->').length, 2);
document(dir + 'README.md', template.replace('<!-- continue -->', () => example), write);
