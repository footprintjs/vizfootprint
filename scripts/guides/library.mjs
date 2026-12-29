import { deepStrictEqual, ok } from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path/posix';
import { read } from './document.mjs';
import { typedEntries } from './entries.mjs';

// The root manifest owns import names and entry paths. Keep just the task, first
// symbol and optional runnable example here. A new public import needs a task.
const tasks = {
  'vizfootprint': ['Build a dashboard', 'buildDashboard', 'skills/vizfootprint/examples/agent.mjs'],
  'vizfootprint/action-list': ['Share one list of actions with the rest of the page', 'joinActionList', 'examples/action-list.mjs'],
  'vizfootprint/agent': ['Serve session tools', 'vizAsTools', 'examples/selection-history.mjs'],
  'vizfootprint/analysis': ['Lay out a network', 'layered'],
  'vizfootprint/branches': ['Compare paths', 'commonAncestor'],
  'vizfootprint/browser': ['Register browser reads', 'registerVizFrontendTools'],
  'vizfootprint/calculations': ['Calculate, with the library\'s calculations or your own', 'formula', 'examples/bring-calculations.mjs'],
  'vizfootprint/cause': ['Validate authorship', 'parseCause'],
  'vizfootprint/conversation': ['Collect authorized results by conversation', 'createConversationDashboard', 'examples/conversation.mjs'],
  'vizfootprint/dashboard-charts': ['Propose a chart change', 'dashboardChartTools', 'skills/vizfootprint/examples/history.mjs'],
  'vizfootprint/data': ['Profile a table', 'profileData', 'examples/profile-data.mjs'],
  'vizfootprint/def': ['Load a definition', 'parseDashboardDef'],
  'vizfootprint/dense': ['Prepare dense plots without a renderer', 'prepareDensePlot', 'examples/dense.mjs'],
  'vizfootprint/execution': ['Limit work and choose an adapter', 'createExecution', 'examples/execution.mjs'],
  'vizfootprint/execution/browser': ['Run jobs in a browser worker', 'createBrowserExecution'],
  'vizfootprint/execution/dense': ['Project numeric observations', 'runDense'],
  'vizfootprint/execution/points': ['Prepare a spatial index', 'preparePointIndex', 'examples/execution.mjs'],
  'vizfootprint/log': ['Serialize a session log', 'serializeLog'],
  'vizfootprint/mcp': ['Serve tools over MCP', 'mcpServer'],
  'vizfootprint/meaning': ['Explain an interaction', 'readMeanings'],
  'vizfootprint/mosaic': ['Connect Mosaic', 'mosaicSelection'],
  'vizfootprint/prose': ['Resolve citations', 'mentionsToRefs'],
  'vizfootprint/record': ['Read one path of a session with Foottrace', 'sessionRecord', 'examples/session-record.mjs'],
  'vizfootprint/renderer': ['Check a chart specification', 'gateChartSpec'],
  'vizfootprint/interaction': ['Find nearby marks or select a region', 'createPointIndex', 'examples/nearby.mjs'],
  'vizfootprint/theme': ['Style JavaScript and D3 charts', 'tokensToCSSVars'],
  'vizfootprint/selection': ['Create a selection', 'builtinSelection'],
  'vizfootprint/session': ['Record session history', 'openOrderedHistory', 'skills/vizfootprint/examples/history.mjs'],
  'vizfootprint/source': ['Read over HTTP', 'httpSource'],
  'vizfootprint/source/file': ['Read a file in Node', 'fileSource'],
  'vizfootprint/live': ['Apply live keyed updates', 'createLiveTable'],
  'vizfootprint/ui': ['Render live charts', 'VizBar', 'skills/vizfootprint/examples/dashboard.mjs'],
  'vizfootprint/ui/session': ['Adapt a session or polling source without React', 'createSessionView'],
  'vizfootprint/ui/theme': ['Apply a theme in React', 'VizTheme'],
  'vizfootprint/ui/primitives': ['Draw a custom axis or plot', 'Axis'],
  'vizfootprint/ui/sheet': ['Read a window of rows', 'Sheet'],
  'vizfootprint/ui/layout': ['Lay out panels and charts', 'VizCockpit'],
  'vizfootprint/ui/time': ['Navigate the recorded history', 'TimeTravelBar'],
  'vizfootprint/ui/geo': ['Navigate and filter maps', 'GeoMap'],
  'vizfootprint/ui/candlestick': ['Inspect open, high, low and close', 'VizCandlestick'],
  'vizfootprint/ui/reference': ['Point to a reference line', 'ReferenceLine'],
  'vizfootprint/ui/accessibility': ['Read chart values in a table', 'ChartAccess'],
  'vizfootprint/ui/infographic': ['Show a share or a headline', 'IconArray'],
  'vizfootprint/ui/compose': ['Compose measured marks', 'Plot'],
  'vizfootprint/ui/dense': ['Render dense lines or points', 'VizDense'],
  'vizfootprint/ui/history': ['Navigate a dashboard timeline', 'timeTravelOf'],
  'vizfootprint/ui/binding': ['Describe an external chart', 'bindChartContext'],
  'vizfootprint/ui/binding/highcharts': ['Bind Highcharts redraws', 'highchartsAdapter'],
  'vizfootprint/ui/binding/visx': ['Bind visx refs', 'visxAdapter'],
  'vizfootprint/ui/binding/d3': ['Bind a D3 join', 'd3Adapter'],
  'vizfootprint/ui/binding/echarts': ['Bind ECharts scatter points', 'echartsAdapter'],
  'vizfootprint/ui/context': ['Read chart changes', 'createDashboardContext'],
  'vizfootprint/ui/facets': ['Mount a scatter grid', 'mountFacetGrid'],
  'vizfootprint/ui/bar': ['Load bar charts on demand', 'VizBar'],
  'vizfootprint/ui/line': ['Load line charts on demand', 'VizLine'],
  'vizfootprint/ui/map': ['Load map charts on demand', 'VizMap'],
  'vizfootprint/ui/scatter': ['Load scatter charts on demand', 'VizScatter'],
  'vizfootprint/ui/histogram': ['Load histogram charts on demand', 'VizHistogram'],
  'vizfootprint/ui/boxplot': ['Load boxplot charts on demand', 'VizBoxPlot'],
  'vizfootprint/ui/heatmap': ['Load heatmap charts on demand', 'VizHeatmap'],
  'vizfootprint/ui/network': ['Load network charts on demand', 'VizNetwork'],
  'vizfootprint/ui/table': ['Load table charts on demand', 'VizTable'],
  'vizfootprint/ui/frame': ['Load frame charts on demand', 'VizFrame'],
  'vizfootprint/ui/editor': ['Edit a chart', 'ChartEditor'],
  'vizfootprint/ui/links': ['Edit links between views', 'LinkMatrix'],
  'vizfootprint/ui/phrases': ['Link a phrase to a chart', 'CitedLink'],
  'vizfootprint/ui/screen': ['Read screen packets on a server', 'applyDashboardUpdate', 'skills/vizfootprint/examples/server.mjs'],
  'vizfootprint/ui/pointer': ['Read and point at marks', 'createVizDashboardAssistant', 'skills/vizfootprint/examples/dashboard.mjs'],
  'vizfootprint/ui/scheduler': ['Schedule drawing work', 'createScheduler'],
  'vizfootprint/ui/story': ['Build a story', 'toStory'],
  'vizfootprint/ui/story/page': ['Open a story page', 'DashboardPage'],
  'vizfootprint/ui/story/payload': ['Encode a story', 'encodeStoryPayload'],
  'vizfootprint/studio/cards': ['Browse demos', 'DemoGallery'],
  'vizfootprint/studio/dashboard-charts': ['Replay approved chart changes', 'createDashboardChartHistory', 'skills/vizfootprint/examples/history.mjs'],
  'vizfootprint/studio/conversation': ['Display a conversation dashboard', 'ConversationDashboard'],
  'vizfootprint/studio/desk': ['Mount the dashboard', 'Desk'],
  'vizfootprint/studio/make': ['Build a dashboard interactively', 'Make'],
  'vizfootprint/studio/report': ['Read a saved report', 'ReportReader'],
  'vizfootprint/studio/workspace': ['Compare independent sheets and save a story', 'DashboardWorkspace'],
  'vizfootprint/studio/story': ['Replay a story', 'StoryStage'],
  'vizfootprint/vega-lite': ['Mount a Vega-Lite chart', 'vegaLiteRenderer'],
};

// Some façades share a guide with the feature that owns their behaviour.
const shared = {
  'vizfootprint/cause': 'src/log',
  'vizfootprint/mcp': 'src/agent',
  'vizfootprint/renderer': 'src/session',
  'vizfootprint/ui/phrases': 'ui/src/linkedPhrases',
};

const code = name => '`' + name + '`';
const words = id => id.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
const core = JSON.parse(read('package.json'));
export const releaseTag = `v${core.version}`;
function link(label, path) {
  read(path); // Verify checkout targets even on a clean build with no dist.
  const target = relative('src', path);
  return '[' + label + '](' + target + ')';
}

export function sourceGuides(src) {
  return readdirSync(new URL('../../' + src + '/', import.meta.url), { recursive: true })
    .map(path => path.replaceAll('\\', '/'))
    .filter(path => path.endsWith('README.md')).sort().map(path => join(src, path));
}

function related(src, guides) {
  const groups = new Map();
  for (const path of guides) {
    const parts = relative(src, dirname(path)).split('/');
    const group = parts.length === 1 ? 'Features' : words(parts[0]);
    if (!groups.has(group)) groups.set(group, []);
    const topic = basename(path).replace(/\.?README\.md$/, '');
    groups.get(group).push(link(words([parts.at(-1), topic].join(' ').trim()), path));
  }
  return [...groups].map(([name, links]) => '- **' + name[0].toUpperCase() + name.slice(1) + '** · ' + links.join(' · '));
}

export function libraryIndex() {
  const rows = [
    '# Package guide', '',
    'Choose a task to open its guide. Use the public import in your app. Each entry file lists its exports. Linked symbols open examples.', '',
    'The package includes the runnable examples and selected guides. Other guides and source files open at the matching release on GitHub.', '',
  ];
  const found = [];
  const entries = typedEntries(core);
  for (const dir of ['', ...core.workspaces]) {
    const src = join(dir, 'src');
    const guides = sourceGuides(src);
    const more = new Set(guides);
    const title = { ui: 'UI', studio: 'Studio', 'bridges/vega-lite': 'Vega-Lite' }[dir] ?? core.name;
    rows.push('## ' + link(title, join(dir, 'README.md')), '',
      '| Task and guide | Public import | Entry file | Start with |', '| --- | --- | --- | --- |');
    for (const { name, path } of entries) {
      if (!path.startsWith(src + '/')) continue;
      found.push(name);
      ok(Object.hasOwn(tasks, name), 'Add a task for ' + name);
      const [task, first, example] = tasks[name];
      const file = relative(dir, path);
      const own = join(dirname(path), 'README.md');
      ok(guides.includes(own) || path === join(src, 'index.ts') || shared[name], 'Missing owner guide for ' + name);
      const guide = guides.includes(own) ? own : join(shared[name] ?? dir, 'README.md');
      more.delete(guide);
      const sample = example ? link(code(first), example) : code(first);
      rows.push('| ' + [link(task, guide), code(name), link(file, path), sample].join(' | ') + ' |');
    }
    if (more.size) rows.push('', ...related(src, more));
    rows.push('');
  }
  deepStrictEqual(found.length, entries.length, 'Guide every typed entry in a source folder.');
  deepStrictEqual(found.sort(), Object.keys(tasks).sort(), 'Update tasks for changed public imports.');
  return rows.join('\n');
}
