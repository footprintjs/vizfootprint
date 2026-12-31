# What you can do today

Each section below gives the reason for one capability, a small example and a link to the folder that holds the details.

The examples are one script. Copy them in order into one `.mjs` file and run it with Node. They calculate, and one part draws, so install `footprintjs`, `react` and `react-dom` beside VizFootprint. A comment that starts `// →` shows the value of the expression before it. In a checkout, `npm run docs:check` runs the script and checks every `// →` line. The examples are JavaScript. In strict TypeScript the same calls need type annotations, and a check of `ok` before a result is read.

## A dashboard is data

A dashboard is one plain object, so it can be stored, sent and checked before anything is drawn.

```js
import { buildDashboard } from 'vizfootprint';
import { formula, groupBy } from 'vizfootprint/calculations';

const definition = {
  data: { sales: { rows: [
    { region: 'North', product: 'Tea', units: 12, price: 4 },
    { region: 'North', product: 'Coffee', units: 30, price: 6 },
    { region: 'South', product: 'Tea', units: 7, price: 4 },
    { region: 'South', product: 'Coffee', units: 22, price: 6 },
    { region: 'South', product: 'Coffee', units: 25, price: 6 },
    { region: 'East', product: 'Tea', units: 15, price: 5 },
  ] } },
  defaultTable: 'sales',
  // The three charts (views), each with a label.
  actors: {
    sizes: { actor: 'user', label: 'Order sizes' },
    regions: { actor: 'user', label: 'Units by region' },
    products: { actor: 'user', label: 'Units by product' },
  },
  // What each chart draws: its kind, and which column sits on which axis.
  encodings: [
    { viewId: 'sizes', chartKind: 'histogram', channels: ['x'], initial: { x: 'units' } },
    { viewId: 'regions', chartKind: 'bar', channels: ['x', 'y'], initial: { x: 'region', y: 'units' } },
    { viewId: 'products', chartKind: 'bar', channels: ['x', 'y'], initial: { x: 'product', y: 'units' } },
  ],
  // One declared link and one declared analysis. Both are used below.
  links: [{ source: 'sizes', kind: 'interval', target: 'products', response: 'highlight' }],
  analyses: { revenue: { builtin: 'formula', expression: 'units * price', name: 'revenue', table: 'sales' } },
};

// The definition is plain data: it survives a trip through JSON. The page brings along the two calculations that it uses.
const session = buildDashboard(JSON.parse(JSON.stringify(definition)), { analyses: [formula, groupBy] }).createSession();
(await session.overview()).views.map((view) => view.label); // → ['Order sizes', 'Units by region', 'Units by product']
```

`createSession()` starts a *session*: one running dashboard, with its own log. A definition that breaks a rule is refused with a sentence, and nothing is built. Details: [`src/def/README.md`](../../src/def/README.md).

## Linked views

A link says what a selection in one chart does to another chart, so the connection is a declared fact that anyone can read.

| Response | What the target chart does |
|---|---|
| `filter` | drops the rows outside the selection |
| `highlight` | keeps every row and dims the ones outside |
| `navigate` | moves the part of the chart it shows and filters nothing |
| `mirror` | outlines the same value |
| `none` | nothing; the link is switched off on purpose |

Where you declare nothing, the default rule applies: every chart filters every other chart. The library leaves a default link out when it can prove the two charts' tables have nothing in common; the links README lists the other exceptions. There is a sixth response, `follow`. It carries a chart's settings and not a selection: one chart follows the column that another chart puts on an axis or a colour.

```js
const person = (intent) => ({ requestedBy: 'user', computedBy: 'user', intent });

// A person drags across the order-size chart and keeps orders of 20 to 40 units.
const drag = await session.dispatch({
  verb: 'filter', viewId: 'sizes', field: 'units', range: [20, 40],
  cause: person('only the big orders'),
});

// What the drag does to each of the other two charts:
session.clausesFor('regions').map((clause) => clause.response); // → ['filter']
session.clausesFor('products').map((clause) => clause.response); // → ['highlight']
```

Details: [`src/links/README.md`](../../src/links/README.md).

## The record, named paths and branches

Every recorded act is one commit in a log that only grows, so the history can be read and branched and nothing is overwritten.

```js
// The drag is one commit, with its cause. A commit cannot be edited afterwards.
const first = session.commits('path')[0];
[first.viewId, first.cause.requestedBy, first.cause.intent]; // → ['sizes', 'user', 'only the big orders']
Object.isFrozen(first.cause); // → true

// A helper for the next acts: the person picks one value in one chart.
const pick = (viewId, field, value, intent) =>
  session.dispatch({ verb: 'select', viewId, field, value, cause: person(intent) });

// The person picks the North, then goes back one step and tries the South.
await pick('regions', 'region', 'North', 'look at the North');
session.seek(drag.commit.id);
await pick('regions', 'region', 'South', 'the South instead');

// The first try is still there. The second try is a new path, named from the reason given.
session.paths().map((path) => path.name); // → ['main', 'the-south-instead']

// Compare the two paths: the number of rows each one keeps.
const sides = await session.compare('main', 'the-south-instead');
[sides.a.rows, sides.b.rows]; // → [1, 2]
session.switchPath('main');
```

Details: [`src/log/README.md`](../../src/log/README.md) (the log), [`src/branches/README.md`](../../src/branches/README.md) (paths) and [`src/session/README.md`](../../src/session/README.md) (the session that owns both). [Named paths](reference.md#named-paths-over-your-analysis-history) and [Tidying up](reference.md#tidying-up-without-erasing-anything) list the path commands.

## What an agent can read and do

By default an agent gets a fixed list of nine tools. The *host* is your app: the program that shows the charts and runs the agent. The list of tools does not change as the dashboard changes, so the host registers the tools once and everything the agent learns arrives as the result of a call.

| Tool | What it does |
|---|---|
| `viz.whats_here` | describes the current position (the commit the dashboard stands on): its charts, selections, analyses and paths. `since` returns only the parts that moved. |
| `viz.dispatch` | performs one act, for example a select or a filter |
| `viz.declare_analysis` | runs a declared analysis over the current selection, or declares one as data first (`def`) |
| `viz.why` | lists the commits and inputs that a result, a selection or a chart depends on |
| `viz.fork` | goes back to an earlier commit; the next act starts a new path |
| `viz.bookmark` | names the current position |
| `viz.paths` | lists, switches, renames and tidies named paths |
| `viz.compare` | compares two paths or commits |
| `viz.propose_chart` | proposes a new chart, which the host checks before it is drawn |

One more tool is off by default. With `vizAsTools(session, { notes: true })` the host adds `viz.note`. It writes a finding down in the dashboard's notes, citing the commits it rests on, and it changes no chart. A host that turns it on serves ten tools.

```js
import { vizAsTools } from 'vizfootprint';

// `selectionActors` lets the answer name who made each selection; it is off by default.
const agent = vizAsTools(session, { as: 'agent', selectionActors: true });
agent.tools().length; // → 9

// The agent looks. Then the person picks coffee.
const lastLook = await agent.call('viz.whats_here');
await pick('products', 'product', 'Coffee', 'coffee only');

// The agent asks what moved since its last look.
const moved = await agent.call('viz.whats_here', { since: lastLook.asOf });
moved.filters.products; // → { kind: 'point', field: 'product', value: 'Coffee' }
moved.activeSelections.find((selection) => selection.viewId === 'products').requestedBy; // → 'user'
moved.omitted.some((left) => left.part === 'links' && left.reason === 'unchanged-since'); // → true

// The agent acts through a tool. Its act is the same kind of commit, in the same log.
await agent.call('viz.dispatch', {
  verb: 'select', viewId: 'regions', field: 'region', value: 'South',
  intent: 'the South has more big orders',
});
const lastTwo = session.commits('path').slice(-2);
lastTwo.map((commit) => [commit.cause.requestedBy, commit.kind, commit.value]); // → [['user', 'point', 'Coffee'], ['agent', 'point', 'South']]
```

The screen reads the same session. `vizfootprint/ui` holds the state every chart component draws from.

```js
import { createSessionView, sessionSource } from 'vizfootprint/ui';

// After the agent's call the host re-reads the session, and both acts are on the screen's state.
const screen = createSessionView(sessionSource(session));
await screen.refresh();
const onScreen = screen.getState();
onScreen.selections.map((selection) => selection.viewId); // → ['sizes', 'regions', 'products']
onScreen.selections[1].value; // → 'South'
onScreen.commits.at(-1).actor; // → 'agent'
```

The same nine tools can be served over MCP: `vizAgentTools(session)` hands them to `mcpServer` from `foottrailjs/mcp`. `vizAgentTools(session, { notes: true })` has `viz.note` too. MCP is the Model Context Protocol, a common way to hand tools to an agent; serving it needs the package `@modelcontextprotocol/sdk`. A host can also grant an agent a bounded read of the point selections made since a marker (a place in the history that an earlier read handed back). That read names the ones another actor made.

Details: [`src/agent/README.md`](../../src/agent/README.md), [`src/agent/agentTools/README.md`](../../src/agent/agentTools/README.md), [`src/browser/README.md`](../../src/browser/README.md) (two read-only tools for a browser host) and [`ui/README.md`](https://github.com/footprintjs/vizfootprint/blob/v14.1.0/ui/README.md) (the components).

## Analyses and new columns without writing code

An analysis or a new column is declared as data and checked by the library, so nobody has to write or run generated code to get it.

```js
// `revenue` was declared in the definition as a formula. Running it is an act with a cause.
await session.dispatch({ verb: 'analyze', analysisId: 'revenue', cause: person('what did each order earn?') });
(await session.selectedRows()).map((row) => [row.units, row.revenue]); // → [[22, 132], [25, 150]]
```

Twelve kinds of analysis can be declared by name. [`src/def/README.md`](../../src/def/README.md) lists them, from `groupBy` and `regression` to `formula` and `rank`. A `formula` is arithmetic a person types, such as `units * price`. A `derive` column is the same idea written as a tree of named operations. A tree can also hold comparisons, conditions, text and dates. A `keyedColumn` lands values a host computed (a score, a rank, a cluster) as a real column, joined on the table's declared key, and says how many rows got a value and which keys no row holds. A `rollup` puts a number from another table on each row, such as how many loans each book had. A `derive` or `keyedColumn` record may carry a small receipt of how its values were made, which rides the commit and is served back unchanged.

A dashboard has the ones that its page brings along by name, and no others: `buildDashboard(definition, { analyses: [formula] })`, with `formula` from `vizfootprint/calculations`. A page that only shows, filters and links charts brings none. [`src/calculations/README.md`](../../src/calculations/README.md) says which pages need the line, and what is said without it.

Details: [`src/analysis/README.md`](../../src/analysis/README.md) (analyses and the formula), [`src/derive/README.md`](../../src/derive/README.md) (the operations) and [`src/encoding/README.md`](../../src/encoding/README.md) (which column fits which axis).

## Notes that cite the record, and a story from bookmarks and notes

Words on a dashboard are records too: each has an author and can cite the exact commit it rests on, so a reader can check a sentence against the record.

```js
import { toStory } from 'vizfootprint/ui/story';

// A note is words with an author. The phrase "big orders" cites the drag.
const words = 'Both big orders in the South are coffee.';
words.slice(5, 15); // → 'big orders'
const writeNote = (id, commit) => session.dispatch({
  verb: 'describe', viewId: `note:${id}`, slot: 'caption', cause: person('write it down'),
  record: {
    text: words,
    author: { kind: 'human', by: 'Sam' },
    refs: [{ span: [5, 15], commit }],
  },
});
(await writeNote('n1', drag.commit.id)).ok; // → true

// A note that cites a commit the log does not hold is refused, and the refusal says why.
(await writeNote('n2', 'no-such-step')).rejection.detail; // → '"note:n2".caption.refs[0] points at a commit the log does not hold: "no-such-step"'

// A bookmark names a moment. A story tells the acts that led to each bookmark, and who made them.
// A note is told beside the moment its refs cite: it cites the drag, so it is a beat of its own there.
// The story tells the note itself, so writing it is not one of the steps.
session.bookmark('Big orders in the South');
await screen.refresh();
const story = toStory(screen.getState());
story.sections.map((section) => section.heading); // → ['A note by Sam', 'Big orders in the South']
const [noted, named] = story.bookmarks;
noted.notes[0].words.caption; // → 'Both big orders in the South are coffee.'
noted.notes[0].byline; // → 'by Sam'
noted.steps.length; // → 1
named.steps.length; // → 4
named.steps.filter((step) => step.actor === 'agent').map((step) => step.sentence); // → ['the South has more big orders']
screen.dispose();
```

On screen, a cited phrase is a link, drawn by one element (`CitedLink`) in a note, in a reply added as a note, and in a story's words and its strip. It is underlined, Tab reaches it, and Enter or Space presses it. Pressing it moves the dashboard to the cited commit or bookmark, or applies the cited saved selection; a press the host's door refuses shows the session's sentence beside the words. Pointing at a phrase that cites a saved selection lights its rows on the charts, and pointing at a chart marks the phrases that cite those rows. `litRefs` answers the same question as data for a host that draws its own words: which refs cite what is lit now. A phrase whose target is gone, or on another path, is drawn as words with the sentence that says so, never as a button. `toStory` returns the story as plain data and draws nothing. It tells the notes too, each beside the moment its refs cite and with who wrote it; a note with no title is headed by its author, such as "A note by Sam". In the studio's story a note's cited phrases are links like any other. `notes: false` tells the bookmarks alone. A notebook that must list every note while the person seeks back reads `state.notebook`. The `studio` app in this repository shows that story with the live charts: the reader scrolls, and the charts replay the acts.

Details: [`src/prose/README.md`](../../src/prose/README.md) (words as records), [`ui/src/notes/README.md`](https://github.com/footprintjs/vizfootprint/blob/v14.1.0/ui/src/notes/README.md) (notes), [`ui/src/story/README.md`](https://github.com/footprintjs/vizfootprint/blob/v14.1.0/ui/src/story/README.md) (the story as data) and [`studio/src/story/README.md`](https://github.com/footprintjs/vizfootprint/blob/v14.1.0/studio/src/story/README.md) (the story with live charts).

## What led to an answer

A step in the log says what was done and why. It does not say which earlier steps it stands on. `sessionRecord` works that out from two things your app already saves: the definition and the log. It answers one path of the session as a record for [foottrace](https://www.npmjs.com/package/foottrace), a library that walks a record step by step, or back from an answer. It is experimental: its shape may still change in a minor release.

```js
import { keysReadFromMap, sliceForKey, sliceToJSON } from 'foottrace';
import { sessionRecord } from 'vizfootprint/record';

// The person asks which product earns more, and the answer holds one product only.
const asked = await session.declareAnalysis('byProduct', {
  def: { builtin: 'groupBy', by: 'product', measure: 'revenue' },
  cause: person('which product earns more?'),
});
asked.result.output.rows; // → [{ product: 'Coffee', count: 2, revenue_mean: 141 }]

// Why only one? The definition and the log can say it. No session is opened, and nothing runs again.
const { record, reads, commitOf } = sessionRecord({ def: definition, log: session.log.records });
const back = sliceToJSON(sliceForKey(record.commitLog, 'analysis:byProduct', keysReadFromMap(reads)));

// The answer stands on three picks and on the revenue column. This is the reason that was given for each step.
const reasons = new Map(session.log.records.map((commit) => [commit.id, commit.cause.intent]));
Object.keys(back.nodes).map((step) => reasons.get(commitOf.get(step))); // → ['which product earns more?', 'only the big orders', 'the South has more big orders', 'coffee only', 'what did each order earn?']
```

Where a step used something that no log holds, such as rows that your app handed in, the record says so. A step that a version before 11.8.0 recorded does not say that rows were handed in, also where the session was saved again since. It is read as one over the rows of its table, and no mark says that it was not.

Details: [`src/record/README.md`](../../src/record/README.md).
