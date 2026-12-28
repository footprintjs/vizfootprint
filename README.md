<h1 align="center"><img src="skills/vizfootprint/mark.svg" width="44" height="44" align="absmiddle" alt=""> VizFootprint</h1>

<p align="center"><strong>Ask a question. See the evidence on the chart. Replay how you got there.</strong></p>

<p align="center">Add agent context to your existing charts or build a dashboard with React.<br>
Charts describe what they draw. Agents can point to a mark, filter a view and save a finding linked to that exact step.</p>

<p align="center">
  <a href="#quick-start"><strong>Quick start</strong></a> ·
  <a href="skills/vizfootprint/references/turns.md">Chart context</a> ·
  <a href="skills/vizfootprint/references/tools.md">Agent tools</a> ·
  <a href="https://footprintjs.github.io/vizfootprint/">Website</a> ·
  <a href="https://footprintjs.github.io/vizfootprint-demos/">Live demos</a> ·
  <a href="https://github.com/footprintjs/vizfootprint/blob/v12.0.0/PERFORMANCE.md">Performance</a> ·
  <a href="examples/README.md">Examples</a> ·
  <a href="skills/vizfootprint/SKILL.md">Coding agent guide</a> ·
  <a href="#contributing-and-license">Contribute</a>
</p>

<p align="center">Developed by <a href="https://github.com/sanjay1909">Sanjay Krishna Anbalagan</a></p>

<p align="center">
  <a href="https://github.com/footprintjs/vizfootprint/actions/workflows/checks.yml"><img alt="Viz checks on main" src="https://github.com/footprintjs/vizfootprint/actions/workflows/checks.yml/badge.svg?branch=main&amp;event=push"></a>
  <a href="#install-from-github"><img alt="Install from GitHub" src="https://img.shields.io/badge/install-GitHub-6747cb"></a>
  <a href="https://github.com/footprintjs/vizfootprint/releases/latest"><img alt="Latest GitHub release" src="https://img.shields.io/github/v/release/footprintjs/vizfootprint?label=release&amp;color=6747cb"></a>
  <a href="#quality-checks"><img alt="Coverage gate 100%" src="https://img.shields.io/badge/coverage_gate-100%25-6747cb"></a>
  <a href="https://github.com/footprintjs/vizfootprint/blob/v12.0.0/bench/accessibility/README.md"><img alt="Accessibility checks in Chromium, 15 examples" src="https://img.shields.io/badge/accessibility-15_Chromium_examples-6747cb"></a>
  <a href="#status-and-install"><img alt="Node.js 22 and 24" src="https://img.shields.io/badge/Node.js-22_%7C_24-6747cb"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-9b6000"></a>
</p>

## Quick start

In a React 18 or 19 app with React DOM, use Node.js 22 or 24 to install the [GitHub release](#install-from-github).

```sh
npm install https://github.com/footprintjs/vizfootprint/releases/download/v12.0.0/vizfootprint-12.0.0.tgz
```

In a React app, render `<FirstChart />`. You should see Tea at four and Coffee at seven. The stylesheet applies inside `VizTheme`.

```tsx
import { VizBar, VizTheme } from 'vizfootprint/ui';
import 'vizfootprint/ui/styles.css';

export function FirstChart() {
  const data = [{ category: 'Tea', count: 4 }, { category: 'Coffee', count: 7 }];
  return (
    <VizTheme>
      <VizBar data={data} width={560} height={240} />
    </VizTheme>
  );
}
```

### Ask a question

**“Which desk had the longest wait?”** In the scripted example below, the agent points to North at eight minutes. The chart above makes no network calls.

[Try pointing on a live chart](https://footprintjs.github.io/vizfootprint-demos/recipes/binding/). Choose **North** under **Region** and press **Point on chart**. Change a value to see what the agent can read after a redraw.

![The agent points to North at eight minutes. You click North. Your next question includes the changed Wait chart. A saved finding reopens that step.](skills/vizfootprint/turns.svg)

<p align="center"><a href="https://github.com/footprintjs/vizfootprint/blob/v12.0.0/examples/host-walkthrough/README.md">Run the headless check from source</a> · Scripted conversation with synthetic data</p>

| | What happens on the dashboard |
| --- | --- |
| **You ask** “Which desk has the longest wait?” | The agent reads the authorized measurements and points to North at eight minutes. Your selection stays unchanged. |
| **You select** North | The chart updates locally. If the conversation still has the previous context, your next question can carry just the changes. |
| **You save** the finding | A [citation](skills/vizfootprint/references/findings.md) connects the note to that step. Reopen it to inspect the original evidence. |

Your app chooses the model, permissions and conversation history. Rendering makes no model calls. [Read measurements](skills/vizfootprint/references/render.md) for exact values, even if the axes and labels stayed the same. Start with a full read whenever the earlier context is missing.

### Choose a starting point

| Goal | Named import | Package entry |
| --- | --- | --- |
| Keep an existing chart and report changes | `createDashboardContext`, `bindChartContext` | `vizfootprint/ui/binding` |
| Give a chart an accessible table | `ChartAccess` | `vizfootprint/ui/accessibility` |
| Apply a React theme | `VizTheme` | `vizfootprint/ui/theme` |
| Compare categories | `VizBar` | `vizfootprint/ui/bar` |
| Follow a trend | `VizLine` | `vizfootprint/ui/line` |
| Inspect records | `VizTable` | `vizfootprint/ui/table` |
| Draw a map | `VizMap` | `vizfootprint/ui/map` |
| Expose session tools | `vizAsTools` | `vizfootprint/agent` |
| Serve tools over MCP | `mcpServer` | `vizfootprint/mcp` |

Use `vizfootprint/ui/binding` without React or a session. Keep the previous context only for a conversation that has already received it. [All supported entries](src/library.md) remain available in the same package.

### Conversation Dashboard

**For large results**, call `prepareConversationResult(result)` once per immutable revision. Recheck access every time you return that snapshot. [See the resolver](src/conversation/README.md#preparing-and-reopening-evidence).

As each question finishes, [add its authorized results](src/conversation/README.md) to a temporary dashboard. A compatible refresh updates the same panel. A new time window stays alongside it for comparison. [Load the Studio grid](studio/src/conversation/README.md) when someone opens the dashboard.

[Try the interactive demo](https://footprintjs.github.io/vizfootprint-demos/recipes/conversation/). Save two findings, open Story and focus a phrase to highlight its chart. Supply the active conversation ID separately from saved state. [Opaque pins](src/conversation/README.md#preparing-and-reopening-evidence) identify the exact evidence to recheck when a reader returns.

[Install the release archive](#install-from-github), then run `node node_modules/vizfootprint/examples/conversation.mjs` for the JavaScript example.

[Try two linked charts](https://footprintjs.github.io/vizfootprint/start/) · [Load a single chart](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/entries/README.md) · [See how chart context changes](skills/vizfootprint/references/comparison.md)

### Plot source rows

Starting with 11.1.0, you can use the prepared inputs above or pass [raw rows](ui/src/charts/observations/README.md). For example, `<VizBar data={orders} x="drink" y="price" aggregate="sum" />` totals prices by drink. For dates, try `<VizLine data={orders} x="day" y="price" aggregate="mean" />`.

### Load a chart on demand

For a panel that opens later, put the chart behind a dynamic import. Load the stylesheet once in your app.

```tsx
import { lazy, Suspense } from 'react';
import 'vizfootprint/ui/styles.css';

const Bar = lazy(() => import('vizfootprint/ui/bar'));

export function Results({ open }: { open: boolean }) {
  if (!open) return null;
  return (
    <div className="vzf">
      <Suspense fallback={<p>Loading chart…</p>}>
        <Bar width={560} height={240}
          data={[{ category: 'Tea', count: 4 }, { category: 'Coffee', count: 7 }]} />
      </Suspense>
    </div>
  );
}
```

npm downloads the whole archive at install time. With a bundler that splits dynamic imports, React requests this chart when `open` first becomes true. For a report button, call `await import('vizfootprint/studio/report')` in its handler. Both entries can use the same [dashboard context](ui/src/entries/README.md).

<details>
<summary>Run the raw observations example in a local build</summary>

Use the same stylesheet and render `<Readings />` inside `VizTheme`. North averages six minutes. March 2 totals ten.

```tsx
import { VizBar } from 'vizfootprint/ui/bar';
import { VizLine } from 'vizfootprint/ui/line';

export function Readings() {
  const rows = [
    { id: 1, desk: 'North', day: '2026-03-01', minutes: 4 },
    { id: 2, desk: 'North', day: '2026-03-02', minutes: 8 },
    { id: 3, desk: 'South', day: '2026-03-02', minutes: 2 },
  ];
  return <>
    <VizBar data={rows} x="desk" y="minutes" aggregate="mean" />
    <VizLine data={rows} x="day" y="minutes" aggregate="sum" />
  </>;
}
```

</details>

### Install from GitHub

Download `vizfootprint-<version>.tgz` and `SHA256SUMS` from the same [GitHub release](https://github.com/footprintjs/vizfootprint/releases/latest) at version 11.0.0 or later. In a fresh directory containing those two files, check the archive and run the history example.

```sh
shasum -a 256 -c SHA256SUMS &&
  npm install ./vizfootprint-[0-9]*.tgz footprintjs@15.1.0 foottrace@3.4.0 react@19.3.1 react-dom@19.3.1 &&
  node node_modules/vizfootprint/skills/vizfootprint/examples/history.mjs
```

The repository’s development lock uses `footprintjs@14.11.0`, `foottrace@3.3.1`, `react@18.3.1` and `react-dom@18.3.1`. These versions can also run the example.

[Install options](#status-and-install) · [Upgrade guide](#release-notes-and-upgrades) · [Build a chart](src/library.md) · [Connect an existing renderer](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/examples/renderer-bridge/README.md) · [Wire a tool call](skills/vizfootprint/examples/server.mjs) · [Hand off to a coding agent](skills/vizfootprint/references/handoff.md)

<details>
<summary>Registry commands for after npm publication</summary>

Use the following registry commands only when the [npm default version](https://www.npmjs.com/package/vizfootprint) is 12.x. In an existing React 18 or 19 app with React DOM, install one package.

```sh
npm install vizfootprint
```

Add `footprintjs` if the page [calculates](src/calculations/README.md): `npm install vizfootprint footprintjs`.

To try the history example in an empty directory, install React and the tested engine versions alongside VizFootprint. No model key is needed.

```sh
npm install vizfootprint footprintjs@15.1.0 foottrace@3.4.0 react@19.3.1 react-dom@19.3.1
node node_modules/vizfootprint/skills/vizfootprint/examples/history.mjs
```

Expect `PASS — Add, Select, Save note and Remove replayed. North resolved to row n.`

</details>

AgentFootprint is optional. Use your own framework to call the tools. [Run the agent example](skills/vizfootprint/README.md).

<details>
<summary><strong>How linked charts, analysis and stories fit together</strong></summary>

## The idea, as one loop

A person and an agent look at the same charts, and each can see what the other changed.

1. **A person drags across a chart.** The drag keeps a range of values.
2. **The linked charts answer.** One chart drops the rows outside the range (a *filter*). Another keeps every row and dims the ones outside (a *highlight*).
3. **The drag is recorded.** The library keeps a log. The drag becomes one entry in it, called a *commit*. The commit carries its *cause*: who asked, who computed it and the reason they gave.
4. **The agent asks what moved since its last look.** It gets the parts of the picture that changed, and a list of the parts that did not.
5. **The agent acts through a tool.** For example, it selects a bar.
6. **The screen shows the agent's act.** The selection enters the same log. Starting with 11.1.0, a local view follows the session automatically. For 11.0.0 or remote sessions, call `await screen.refresh()` after the change.

```mermaid
flowchart LR
  person["A person drags across a chart"] --> record[("The record: one commit per recorded act, with its cause")]
  record --> linked["Linked charts answer: one filters, one highlights"]
  record --> asks["The agent asks what moved since its last look"]
  asks --> acts["The agent acts through a tool"]
  acts --> record
  record --> screen["The screen draws both acts from the record"]
```

The example script under [What you can do today](#what-you-can-do-today) runs every step of this loop.

## Why charts need their own library

A library that only draws charts has no record of what a person did to the data. This one also does the data work, so each step can be recorded.

- **Interactions are connected.** A pick in one chart can drive another chart. It can filter it, highlight it, move the part of the chart it shows or outline the same value there. These connections are declared as data, so a person, an agent and a test all read the same rule.
- **There are many ways from data to a chart.** A table can be binned, grouped, ranked or summarised before it is drawn. Each column fits some positions on a chart and not others.
- **So the data work is built in.** The library reads the rows itself, in memory or in an optional DuckDB engine. It computes new columns and declared analyses, and it judges which column may sit on which axis. Each of these steps is declared as data that the library checks. A formula is parsed by the library and is never run as code.

Because the library does this work, each analysis, new column and change of axis is an act it can record. That record is what the agent reads and what a story later cites.

## Where it is going: data → research → story

The aim is one place where data becomes research, and research becomes a story whose words are linked to the charts. In that place the analysis tools sit beside the charts, so nobody has to generate code along the way. The record joins the three stages.

```mermaid
flowchart LR
  data["Data: tables, charts, analyses"] --> research["Research: a person and an agent explore"]
  research --> record[("The record of their acts")]
  record --> story["Story: words that cite the record"]
```

| Stage | Works today | Does not work yet |
|---|---|---|
| Data → chart | A dashboard declared as data. Rows read in memory or in DuckDB. New columns and declared analyses. A check of which column fits which axis. [Bounded live updates](src/live/README.md) supplied by the app. | Connecting to the stream and replaying missed events. |
| Research | Recorded acts by a person or an agent. Linked charts. A host can record table header sorts. Named paths through the history. Nine tools for an agent. | Hand zoom requires continuous axes. A standalone table keeps its sort locally. Going back, bookmarking and renaming a path add no commit. |
| Story | Words with an author. Notes whose phrases cite a commit, a bookmark or a saved selection (a set of filters kept under a name). Bookmarks and notes told as a story, act by act. | A missing or unverifiable citation cannot light a chart mark. |

[Not yet](#not-yet) lists the gaps, one line each.

</details>

<details>
<summary><strong>Seven worked examples in one script</strong></summary>

## What you can do today

Each section below gives the reason for one capability, a small example and a link to the folder that holds the details.

The examples are one script. Copy them in order into one `.mjs` file and run it with Node. They calculate, so install `footprintjs` beside VizFootprint. A comment that starts `// →` shows the value of the expression before it. In a checkout, `npm run docs:check` runs the script and checks every `// →` line. The examples are JavaScript. In strict TypeScript the same calls need type annotations, and a check of `ok` before a result is read.

### A dashboard is data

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

`createSession()` starts a *session*: one running dashboard, with its own log. A definition that breaks a rule is refused with a sentence, and nothing is built. Details: [`src/def/README.md`](src/def/README.md).

### Linked views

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

Details: [`src/links/README.md`](src/links/README.md).

### The record, named paths and branches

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

Details: [`src/log/README.md`](src/log/README.md) (the log), [`src/branches/README.md`](src/branches/README.md) (paths) and [`src/session/README.md`](src/session/README.md) (the session that owns both). [Named paths](#named-paths-over-your-analysis-history) and [Tidying up](#tidying-up-without-erasing-anything) below list the path commands.

### What an agent can read and do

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

The same nine tools can be served over MCP with `mcpServer(session)` from `vizfootprint/mcp`. `mcpServer(session, { notes: true })` serves `viz.note` too. MCP is the Model Context Protocol, a common way to hand tools to an agent; this entry needs the optional `@modelcontextprotocol/sdk` package. A host can also grant an agent a bounded read of the point selections made since a marker (a place in the history that an earlier read handed back). That read names the ones another actor made.

Details: [`src/agent/README.md`](src/agent/README.md), [`src/mcp/mcpServer.ts`](src/mcp/mcpServer.ts), [`src/browser/README.md`](src/browser/README.md) (two read-only tools for a browser host) and [`ui/README.md`](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/README.md) (the components).

### Analyses and new columns without writing code

An analysis or a new column is declared as data and checked by the library, so nobody has to write or run generated code to get it.

```js
// `revenue` was declared in the definition as a formula. Running it is an act with a cause.
await session.dispatch({ verb: 'analyze', analysisId: 'revenue', cause: person('what did each order earn?') });
(await session.selectedRows()).map((row) => [row.units, row.revenue]); // → [[22, 132], [25, 150]]
```

Twelve kinds of analysis can be declared by name. [`src/def/README.md`](src/def/README.md) lists them, from `groupBy` and `regression` to `formula` and `rank`. A `formula` is arithmetic a person types, such as `units * price`. A `derive` column is the same idea written as a tree of named operations. A tree can also hold comparisons, conditions, text and dates. A `keyedColumn` lands values a host computed (a score, a rank, a cluster) as a real column, joined on the table's declared key, and says how many rows got a value and which keys no row holds. A `rollup` puts a number from another table on each row, such as how many loans each book had. A `derive` or `keyedColumn` record may carry a small receipt of how its values were made, which rides the commit and is served back unchanged.

A dashboard has the ones that its page brings along by name, and no others: `buildDashboard(definition, { analyses: [formula] })`, with `formula` from `vizfootprint/calculations`. A page that only shows, filters and links charts brings none. [`src/calculations/README.md`](src/calculations/README.md) says which pages need the line, and what is said without it.

Details: [`src/analysis/README.md`](src/analysis/README.md) (analyses and the formula), [`src/derive/README.md`](src/derive/README.md) (the operations) and [`src/encoding/README.md`](src/encoding/README.md) (which column fits which axis).

### Notes that cite the record, and a story from bookmarks and notes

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

Details: [`src/prose/README.md`](src/prose/README.md) (words as records), [`ui/src/notes/README.md`](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/notes/README.md) (notes), [`ui/src/story/README.md`](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/story/README.md) (the story as data) and [`studio/src/story/README.md`](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/studio/src/story/README.md) (the story with live charts).

### What led to an answer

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

Details: [`src/record/README.md`](src/record/README.md).

</details>

<details>
<summary><strong>Current limits</strong></summary>

## Not yet

These are gaps between the idea above and the code today.

- **The words a desk prints beside a chart are not linked to the charts.** A cited phrase in a note, in a reply added as a note, and in a story's words and strip is linked both ways. The dashboard's own words beside a chart in the studio's desk link by click only. A phrase that cites a commit or a bookmark lights the rows the selection in force at that step picked, as they stood at that step; a table replaced since then lights nothing and says so. On a session that a server holds, neither a saved selection's rows nor a step's can be read yet, so pointing at their phrases lights nothing.
- **Date zoom needs a continuous axis.** With `window` and `onWindow`, a line over ISO dates supports wheel, pinch, Shift-drag and keyboard zoom. A categorical axis keeps its bands. A `navigate` action without a window adds no commit.
- **Going back, bookmarking and renaming a path are not commits.** Going back to an earlier step moves the position and adds no commit. By default nothing keeps who went back, or why. A bookmark is kept beside the log with who made it; the reason given is not kept. A path rename is written to a journal of path events, without who did it or why.
- **A standalone table keeps its sort locally.** By default, a fresh `VizTable` starts in source order. On a bound table, a host can record each header sort by wiring `onArrange` to `setLayoutNote`. Passing the saved arrangement back to the renderer restores the order after reopening. A `Sheet` host records its sort with `setSheetSort`. A view's sort can also be one typed act (`navigate` with `sort`, `SessionView.setSort`): the session serves it on `views[].sort`, says it in words, and undo and a replay restore it; the table draws it from `RenderState.sort`. [Table host wiring](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/contract/arrangement/README.md)
- **Legend actions depend on the chart.** `VizLine` can select a series with `selectSeries`, `seriesField` and `onEmit`. Map and heatmap keys are labels.
- **Remote sessions need synchronization.** Starting with 11.1.0, local views follow their sessions automatically. For 11.0.0 or a remote host, poll or call `refresh()` after a change.
- **`since` compares state, not acts.** It returns the parts of the picture that moved, not the acts that moved them. The list of acts in between is a separate read that a host must grant. `since` works from the last four positions the agent read. From any other position the agent gets the whole answer, and the answer says so.
- **The log is this library's own format.** foottrace is the record library this family of libraries shares. What a session saves is its own log. [`vizfootprint/record`](src/record/README.md) makes a foottrace record of one path of it when your app asks for one. That record does not hold the steps inside a calculation. Two other places read those, `src/calculations/trace` and `src/calculations/scalarProvenance`. Both take foottrace from `src/calculations/engine`, which loads it with the first calculation.
- **The app owns the stream.** `vizfootprint/live` applies bounded, numbered row updates. Your app connects to the source, checks access and resynchronizes missing updates.
- **Intent routing has no package entry.** Intent routing asks which chart a typed phrase would reach. Its function is `routeIntent`. It can be imported only by a file path, never by a package name.

Several folders keep a finer list of their own, for example [`src/source/README.md`](src/source/README.md), [`src/encoding/README.md`](src/encoding/README.md) and [`src/prose/README.md`](src/prose/README.md).

<!-- integration-checks -->

</details>

## Status and install

One package supplies the sessions, charts, Studio and renderer bridge. [Install version 12 from GitHub](#install-from-github). Use `npm install vizfootprint` only when the registry default is 12.x. The [package guide](src/library.md) lists every typed entry.

| Goal | Public imports | What the app supplies |
| --- | --- | --- |
| Read data, record a session or expose tools | `vizfootprint/data`, `vizfootprint/agent` | Nothing else. No React required. |
| Calculate: a formula, a correlation, a rank | [`vizfootprint/calculations`](src/calculations/README.md) | A compatible FootPrintJS engine: `npm install footprintjs` |
| Draw charts and track what changed | `vizfootprint/ui/bar`, `vizfootprint/ui/context` | React and React DOM 18 or 19 |
| Record a pick without React | [`bindMarkPicker`](src/selection/picking/README.md) | Connect D3, Canvas or your own marks to session history |
| Use colors from plain JavaScript | [`vizfootprint/theme`](src/theme/README.md) | SVG, D3, Canvas or your own renderer |
| Connect a D3 chart without React | `vizfootprint/ui/binding`, `vizfootprint/ui/binding/d3` | Your D3 selection. [Bind after the draw](ui/src/binding/README.md#d3) |
| Compose sheets or open a report | `vizfootprint/studio/workspace`, `vizfootprint/studio/report` | The same React app |
| Edit dashboards or replay a StoryDeck story | `vizfootprint/studio/desk`, `vizfootprint/studio/make`, `vizfootprint/studio/story` | [StoryDeck alias for your engine](studio/README.md#the-doors). `make` also calculates: `npm install footprintjs` |
| Render a Vega-Lite specification | `vizfootprint/vega-lite` | `npm install vega@^6.2.0 vega-lite@^6.4.3` in the React app |

For TypeScript, use `moduleResolution` set to `bundler`, `node16` or `nodenext` to resolve the subpaths. The package has one metadata entry, `vizfootprint/package.json`. Replace the old UI, Studio and bridge package names with the paths above.

The agent demo and docs site are private applications. Native charts and reports need neither Vega-Lite nor StoryDeck.

### Quality checks

[15 keyboard and accessibility examples](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/bench/accessibility/README.md) check focus, names, values and updates in Chromium at 320 px. The badge counts examples. The guide lists separate listening checks for VoiceOver and NVDA.

[Main CI](https://github.com/footprintjs/vizfootprint/actions/workflows/checks.yml) runs on Node 22 and 24. Both the root and Studio suites require 100% statement, branch, function and line coverage for the source files in their coverage configurations. The badge shows that threshold. Each run reports the measured results.

The website's source, `docs-site/` in the repository, has checks of its own. They run every code sample on its pages and compare the import names, tools, links and numbers there with this checkout.

### Release notes and upgrades

**12.0.0 · Moving from 11.10** — A page that only shows, filters and links charts changes nothing, and it no longer has to install FootPrintJS. Look here for what your page does besides:

- **It calculates.** Install `footprintjs` beside VizFootprint, and bring the calculations that the page uses: `buildDashboard(def, { analyses: [correlation, formula] })`, with the names from `vizfootprint/calculations`. `allCalculations` is all twelve, for a page that opens definitions other people wrote. Without that line, a definition that names a calculation is refused, and the sentence says what to write. Read [which pages need the line](src/calculations/README.md#which-pages-need-the-line).
- **It has an assistant.** The assistant is offered only the calculations that the page brought. With all twelve its menu is the same as before. With fewer, `viz.declare_analysis` has another text and another input schema, so pin the new digest if you pin one.
- **It uses Studio.** `Make` and `openDesk` bring all twelve themselves. A page that opens the session of a `Desk` brings `formula` and `aggregate` for the Data workbook.
- **It imports what a calculation is made with.** That has one address now, `vizfootprint/calculations`, where it was at `vizfootprint/analysis` and `vizfootprint/def`. The names are the same, and three old ones are gone. The [changelog](CHANGELOG.md) lists them.
- **It has an analysis in code.** Make it with `defineAnalysis` before you hand it over, once, and keep it: a person's yes is refused for one that was made anew since they saw it. One with a runner of its own returns `trace` where it returned `snapshot`.
- **It opens what 11.x saved.** Definitions and sessions need no change, with one exception: an ordered history of a dashboard whose analysis in code was not made with `defineAnalysis`. The [changelog](CHANGELOG.md) says what to do there.

**11.10.0 · Moving from 11.9** — Most hosts change nothing. An option of a ready-made calculation is refused now where its name is one that every JavaScript object has, such as `toString`. It was let through before, and did nothing. A saved definition or session that carries one opens again once that option is taken out. If your page calculates, you can already write the line that version 12 will ask for: `buildDashboard(def, { analyses: [formula] })`, with `formula` from the new entry `vizfootprint/calculations`. In version 11 that line changes no answer, because every dashboard has all twelve calculations anyway. From version 12 on, a dashboard has the calculations that its page brings, and no others. The entry is experimental, so the list may still change in a minor release. Read [which pages will need it](src/calculations/README.md#which-pages-need-the-line).

**11.9.0 · Moving from 11.8** — Your app needs no change. This version adds one entry and changes no answer of the others. [`vizfootprint/record`](src/record/README.md) reads the definition and the log your app already saves, also a log of an earlier version, and makes a Foottrace record of one path: walk it step by step, or walk back from an answer to the steps it stands on. It is experimental, so its shape may still change in a minor release. An app that calls Foottrace itself names `foottrace` among its own dependencies. The record holds what the log holds, so it is for your app and not for an assistant. Read [what nobody can know](src/record/README.md#what-nobody-can-know) before you show it: where a step ran your own code, or took rows your app handed in, the way back carries a mark. A step that a version before 11.8.0 recorded does not say that rows were handed in, also where the session was saved again since: it is read as one over the rows of its table, and no mark says that it was not.

**11.8.0 · Moving from 11.7** — Most hosts change nothing. If your app hands rows in (`declareAnalysis(id, { input })`), a session saved from now on no longer comes back with other numbers for them. Where the table does not give a calculation of the library the same answer, its column or its table is missing after opening, and so is what later steps made of it. For an analysis written in code nobody compares the answers: what it made is missing whenever the rows were not the table's own, also where the table would give the same, and so is what later code made of rows that had a missing column. `notMade`, on the answer of `replay` and on an opened history, lists each one with the reason: show it to your readers, and run the calculation again with its rows. To keep the values in the log, land them as a `keyedColumn`. `bringOver` and `adoptPath` refuse a step that read what could not be made again, also some that 11.7 brought over: run that analysis again where you want it. A calculation of the library over rows of your own, other than the table's, takes about twice as long. A session saved with an earlier version opens as before, and cannot say which rows were handed in. An earlier version opens a session of this one with the other numbers.

**11.7.0 · Moving from 11.6** — Most hosts change nothing. A bundled page now loads FootPrintJS and Foottrace with its first calculation instead of with the page. So that first act waits for a second download, and so does opening a saved session with a step that made a column or a table. If the download fails, the act throws. `replay` still opens a saved session, with a gap for each column or table it could not make. `restoreOrderedHistory` opens a history whole or not at all, so it throws: call it again, or load the page again. With esbuild, set `splitting: true` to get the smaller start. If your app has to calculate without a network, [take the engine along from the start](src/calculations/engine/README.md#what-an-app-notices). If your app hands in rows of its own (`input`) or an analysis written in code, leave those objects alone until the act has landed. You can move to FootPrintJS 17. With 16 or 17, use AgentFootprint 22.1.3 or later, and StoryDeck 0.45.0 for the Studio's `desk`, `make` and `story` entries. If you import a type from an internal file under `dist/`, `ui/types/` or `studio/types/`, take it from a public entry instead.

**11.6.0 · Moving from 11.5** — Most hosts change nothing. If your page registers code itself (`registerAnalysis`) or hands code to an act (`declareAnalysis`), register the same code on the fresh session before you open a saved one: `restoreOrderedHistory` refuses it where that code is missing, now also when a record was declared under its id. Make each module once and keep it: over a declaration that is not an assistant's own, an assistant brings over a step of code only while the very same module is in force. A session you saved with an analysis over a table that another analysis cut, such as a formula over a summary, opens again. An analysis step brought over from another path (`bringOver`, `adoptPath`) runs what it ran there, a record or code, and what is declared under its id stays as it is. If you brought a step over to run the newest declaration, run that analysis by its id. A step of code comes back with its own numbers where a record was declared under its id later. Once a step was brought over, open that session with 11.6.0 or later: an earlier version may take the record of the step for the one in force.

**11.5.0 · Moving from 11.4** — Most hosts change nothing. An analysis whose columns or table cannot land is now refused with the reason, where the answer was `ok: true` and a step stood for it. So a `formula`, `derive` or `clustering` in your definition that names no table is refused on a dashboard without a table called `data`: name its table. An `aggregate` or a `derive` that names no table now leaves out the cells that the table of its rows calls missing, so its numbers can change. An analysis step brought over from another path reads the table it read there, and is refused where its id was declared again since, for columns of another table. A session you saved before still replays; one with a `clustering` that has an `outColumn` of its own gains that column. Over HTTP, an act whose answer was lost comes back with `status: 'unknown'`, so ask the session before you do it again. If you pin the digest of the assistant's menu, pin the new one: the text of `viz.why` names one more limit.

**11.4.0 · Moving from 11.3** — Most hosts change nothing. If an edges layer of a network already has a column on `kind` or `label`, the chart now draws it: `kind` as a line with an entry in the legend, `label` as a caption on the edge a person is at. That chart is then one tab stop with the arrow keys inside, and an edge to a node that is not on the frame is counted, not drawn. If you compare the texts of a chart word for word, the note about nodes without a place now ends in "A layout has to give every node a place." An edge selection that leaves out a list by an end, as "from is not oven", no longer draws the other edges as selected. A page that draws `<VizNetwork>` loads about 1.5 KB more, and one that uses `networkRenderer` about 5 KB.

**11.3.0 · Moving from 11.2** — Most hosts change nothing. A dashboard that declares `end` gets arrows once its host passes `ends` from the view's layer on to the render layer. That chart is then one tab stop with the arrow keys inside. If your TypeScript code switches over every layout or built-in analysis, add `layered`, `grid` and `rollup`. If you pin the digest of the assistant's menu, pin the new one: the text of `viz.declare_analysis` grew. A page with a network chart loads about 20 KB more.

**11.2.0 · Moving from 11.1** — Most hosts change nothing. You can now declare which way the edges of a network point and walk upstream or downstream from a node. If your TypeScript code switches over every walk name, add those two. A selection now finds `Date` cells in memory, so a saved session over dates can keep rows that it lost before. With raw observations, take the statistic out of your own label: `Mean wait` would read `mean Mean wait`. If you caught the errors of `aggregateChartRows`, read its `leftOut` instead.

**11.1.0 · Moving from 11.0** — Keep your existing imports and prepared charts. You can now pass raw observations to bars and lines, zoom date-only lines and share Foottrace 4 with a compatible engine. For the experimental offline Story export and slide fitting, keep the exact 11.1.0-beta.2 archive.

**11.0.0 · Moving from 10.1** — Keep the single package. Supply a table key for session picks or `idField` for dispatch-only charts. Handle `m4-pixel` and `bucket-envelope` in exhaustive sampling switches and `backend-busy` in provider rejections. Existing `m4` keeps its budgeted behavior. See the [changelog](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/CHANGELOG.md) for migration details.

For an earlier Conversation Dashboard preview, [rebuild format 2 from authorized results](src/conversation/README.md#preparing-and-reopening-evidence). Reuse the host identity mapping across processes. A missing grant or revision leaves the finding unavailable.

**10.0.0 · Moving from the 9.6.0 archives** — Replace the old archive dependencies with one `vizfootprint` install. Remove the separate UI, Studio and bridge dependencies and regenerate your lockfile. Keep module and stylesheet suffixes, including `/styles.css`. Read version metadata from the single package.

| Previous import | Import in 10.x |
| --- | --- |
| `vizfootprint` or `vizfootprint/session` | Unchanged |
| `vizfootprint-ui/package.json` or `vizfootprint-vega-lite/package.json` | `vizfootprint/package.json` |
| `vizfootprint-ui/bar` | `vizfootprint/ui/bar` |
| `vizfootprint-studio/report` | `vizfootprint/studio/report` |
| `vizfootprint-vega-lite` | `vizfootprint/vega-lite` plus the [optional engine dependencies](#status-and-install) |

**9.6.0** · Step labels show the selected field and value. Measured bars carry units into tooltips. UI and Studio declarations support React 18 and 19. See the [release notes](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/CHANGELOG.md) for touch gestures, linked highlights and packaging changes.

**Accessibility in 9.5.0** · [Try the bike share dashboard](https://footprintjs.github.io/vizfootprint-demos/recipes/accessible/). Open the data table, then compare an empty station with an offline counter. [ChartAccess](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/accessibility/README.md) and an assistant can use the same authorized measurements. [Connect another chart library](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/binding/README.md) or [build your own history controls](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/history/README.md).

The cross-sheet article, comparison and saved chart APIs from the 9.5 preview now ship in [`vizfootprint/studio/workspace`](studio/src/workspace/README.md).

**Maps in 9.4.0** · [Explore a map](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/geo/README.md), choose regions together and replay the view. Moving the camera leaves the data alone until you apply a filter. [Choose an engine](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/src/data/regions/README.md) for region counts and load navigation only when needed.

**Chart composition in 9.3.0** · [Compose a chart](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/examples/composition/README.md) with `vizfootprint/ui/compose`. Bind a record once to draw a bar, a dot or your own SVG mark. The assistant can read and point to authorized marks. Link the same record across charts for a preview that leaves your selection intact.

**Histogram questions in 9.2.0** · [Check a screen decision and continue the analysis](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/screen/README.md#continue-after-pointing) with `checkFindingArgs` and `screenFindingHandoff` from `vizfootprint/ui/screen`. Enable the [histogram choices](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/pointer/finding.md#distinguish-a-count-from-a-size) to show the range containing the largest values. Identify the leaders from the underlying data.

**Measurement updates in 9.1.0** · When values change under fixed axes, read `turn.measurements` even if the chart description stays the same. [Rebuild the current marks](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/screen/README.md#follow-a-measurement) with `applyMeasurementUpdate` from `vizfootprint/ui/screen`. A missing base requires a fresh read.

**Upgrading from 8.x** · Apply the import changes above. Handle `custom` when switching on `ChartDescription.kind`. Error bars now describe their layer even on an existing frame. Include each permitted layer in the assistant configuration. For example, add `layerAddress('v', 'range')` from `vizfootprint/def` to the existing `describeOnly` list to share that summary. This leaves mark actions disabled for that layer. A visible layer with no grant prevents the assistant from preparing the view.

<details>
<summary><strong>Peer versions, source builds and releases</strong></summary>

Keep one physical copy of VizFootprint, FootPrintJS and Foottrace across the app. Check for duplicates with `npm ls vizfootprint footprintjs foottrace --all`.

Only a page that calculates needs FootPrintJS. `vizfootprint/calculations` supports 14, 15, 16 and 17. Use a Foottrace that your engine accepts; the one tested with FootPrintJS 17.0.0 is 4.6.3. With FootPrintJS 16 or 17, use AgentFootprint 22.1.3 or later: 22.1.2 accepts neither. For an existing project, keep your compatible React and React DOM versions together.

To build locally, run these commands in a checkout of your chosen tag.

```sh
npm ci --strict-peer-deps
npm run pack:release
```

Use the files in `release/` with the [archive instructions](#install-from-github). [CHANGELOG.md](CHANGELOG.md) lists changes and [PACKAGING.md](PACKAGING.md) explains public imports. Maintainers can follow the [release process](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/scripts/release/README.md).

</details>

<details>
<summary><strong>Reference, imports and interaction history</strong></summary>

## Reference

Everything below this line is reference for people who already use the library.

## Routing with a consumer-owned rule

Routing requires a port: Viz names the candidates and validates their evidence;
the consumer supplies the scorer, policy and decision. Chart-only consumers do
not need an agent package. A host that uses AgentFootprint can keep its rule in
one place. This excerpt is for a repository checkout only. The surrounding caller supplies `phrase`, `nodes` and `incumbent`. The relative import is internal.

```ts
import { DEFAULT_ROUTING_POLICY, decideTier2, keywordScorer } from 'agentfootprint/skill-graph';
import { routeIntent, type RoutePort } from './src/links/route.js';

const scorer = keywordScorer();
const routing: RoutePort = {
  policy: DEFAULT_ROUTING_POLICY,
  scorer: { name: scorer.name, score: (phrase, candidates, signal) => scorer.score(
    { message: phrase }, candidates.map(({ id, text, examples }) => ({ id, intent: text, examples })), signal) },
  decide: (scores, current, policy) => decideTier2(scores, current, policy, scorer),
};
const answer = await routeIntent(phrase, nodes, routing, { incumbent });
```

Passing the same scorer to the decision preserves its declared floor and
categorical behavior. Viz provides no fallback scorer or routing thresholds.
Unknown/omitted/duplicate candidate IDs and non-number scores are refused;
NaN and infinities remain raw numeric evidence for the supplied rule. Callback
failure or malformed decision evidence produces the existing empty unmatched
answer. Missing required port configuration throws an error naming the input.
Callback inputs and returned evidence are copied at their ownership boundaries.
Both callbacks may deliver asynchronously, with no polling or retry. A decision's
callable `then` is observed once as its async protocol; ordinary decisions are
copied immediately. Score arrays are also copied immediately without reading an
extra `then` property. Both async callbacks are copied inside their actual delivery
observer, before producer code resumes; native Promise resolution alone does not
freeze a producer's value. Rejections become the same unmatched answer without
an unhandled error.
The optional abort signal is forwarded; Viz does not pretend an uncooperative
scorer completed merely because it was cancelled.

## Importing it

Import from the public package names. In a source checkout, `npm run build` emits `dist/`.
The [package index](src/library.md) maps the public imports to their source and guides.
Start with [chart proposals and history](skills/vizfootprint/references/grid.md)
for `vizfootprint/dashboard-charts`, or the [replay example](skills/vizfootprint/examples/history.mjs)
for saved notes and chart changes.

```ts
import { buildDashboard, vizAsTools } from 'vizfootprint';
import { fileSource } from 'vizfootprint/source/file';   // the node carrier, off the browser barrel
```

Charts come from `vizfootprint/ui`. Import its stylesheet once and put the charts inside one root,
`<VizTheme>` or an element of yours with `className="vzf"`. A chart outside a root has no colours or
layout. The [UI guide](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/README.md) shows
the smallest example.

A relative path into `src/` is not a door and stops resolving the moment it
crosses out of this package. Which symbol belongs on a barrel, which earns a
subpath, and why the two resolutions (`dist/` outside, `src/` in a test run) are
one list twice: [`PACKAGING.md`](PACKAGING.md).

For a browser registrar, use `registerVizFrontendTools` from
`vizfootprint/browser` with an existing port and the current host grant.
It exposes scalar point selections and live path names. The host authorizes
the full projection and rechecks authority at send. See the
[browser registration contract](src/browser/README.md).

Use Node.js 22 or newer. A page that shows, filters and links charts needs no engine. A page that calculates installs
`footprintjs` beside VizFootprint, because `vizfootprint/calculations` runs each calculation with it. So does a page with
`vizfootprint/studio/make`.
Viz accepts stable FootPrintJS `^14.0.0 || ^15.0.0 || ^16.0.0 || ^17.0.0` and reads records with
`foottrace ^2.1.0 || ^3.1.0 || ^4.0.0`. Match the reader to the engine’s peer range.
For example, use FootPrintJS 17.0.0 with Foottrace 4.6.3, 16.0.0 with 4.6.2,
15.3.0 with 4.2.0, or 15.0.0 with 3.3.1. Install one copy of each across the chart and host.
With FootPrintJS 16 or 17, use AgentFootprint 22.1.3 or later: 22.1.2 accepts neither.

Studio’s `desk`, `make` and `story` entries require a compatible StoryDeck.
Without FootPrintJS, or with FootPrintJS 16 or 17, use StoryDeck 0.45.0.
With FootPrintJS 15.3.0 and Foottrace 4, use StoryDeck 0.44.0.
StoryDeck 0.43.0 with Foottrace 3 and 0.14.1 with FootPrintJS 14 remain supported.
See the [Studio installation commands](studio/README.md).
The development lock selects FootPrintJS 14.11.0 and Foottrace 3.3.1. A root `npm ci` builds core, UI, Studio and the Vega-Lite bridge without AgentFootprint.
Run `npm run build -w vizfootprint-studio` to build Studio.

### Demo setup

To run the dashboard demo and agent tests from a source checkout, install the
private host after building the chart library. Its separate lock selects
AgentFootprint 21.3.0 and shares the root engine and reader.

```sh
npm ci --strict-peer-deps
npm run install:demo-agent
npm run typecheck:demo-agent
npm test
npm run demo:agent
```

A chart application can use another framework. Keep one authorized dashboard
session and give the framework the tool definitions from `vizAsTools(session)`.
Dispatch each call through that same port and return its result to the caller.

The [routing example](#routing-with-a-consumer-owned-rule) uses a host-owned scorer. The [agent example](skills/vizfootprint/README.md) uses a scripted model with a real dashboard session.

### Engine and recording compatibility

Update the host’s engine and reader together and regenerate its lock. Use `npm ls footprintjs foottrace --all` to check for duplicate versions.

To keep the native Mosaic dependency out of a strict TypeScript app, use [built-in selections](src/selection/README.md). See the [Mosaic guide](src/mosaic/README.md) for the optional adapter’s type requirements.

## Data analysis without a dashboard

For a single number, [choose a calculation by size](src/data/calculation/README.md).
`calculateMeasure` routes to a scoped profile, a local SQL engine or a backend
adapter. `compareMeasures` checks that two observations refer to comparable
peers or periods. [Run the example](examples/measure-data.mjs) to compare two
windows with different row counts.

`profileData` and `profileGroups`, exported from `vizfootprint/data`, calculate
descriptive statistics over a selected snapshot. Grouped profiling partitions
that selection by declared fields, preserves missing-key coverage, and returns
a replayable filter for each group's contributing records. Both operations use
one shared streaming scanner with explicit field meaning, units and resource
limits, and run in Node.js or a browser Worker.

Structural organization (records into relations or an evidence graph), data
analysis and UI rendering have separate responsibilities. See the
[profiling guide](src/data/profile/README.md),
[grouped profiling guide](src/data/profile/groups.README.md), and public API
examples for [profiling](examples/profile-data.mjs) and
[grouped profiling](examples/group-profile-data.mjs). From the source checkout,
run `npm run check:profile-package` to verify the packed import and standalone
dependency boundary; this development check requires the checkout's dev dependencies.

Progressive semantic discovery uses `listProfileOperations`,
`describeProfileOperation` and `summarizeProfileResult`. One set of definitions
produces tool descriptions and UI explanations; bounded result summaries retain
scope, units, methods, coverage and saved references. See the
[semantic context guide](src/data/profile/semantics.README.md). Agent hosts can
serve these through their existing skill state and context ledger.

The optional [semantic evaluation harness](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/scripts/profile-semantics-eval/README.md)
checks this path through a real SkillGraph and recorded model requests. See the
[first controlled Haiku result](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/docs/PROFILE_SEMANTICS_EVALUATION_2026-09-13.md)
for measured outcomes, experiment corrections and limits.

`rankData` ranks a declared numeric observation over a bounded selected snapshot,
with exact source keys, units and missing-value counts. The native `rank`
analysis uses the same operation through the existing session commit lifecycle.
See [ranking existing observations](src/data/rank/README.md).

## The foottrail core

Underneath the branching paths below sits a small, standalone pattern:
`src/cause/` (who requested a change vs. who computed it), `src/log/` (a
frozen, append-only, parent-linked commit log — never edited, only grown),
and `src/branches/` (named refs beside that log, proven import-pure by a
structural test). footprintjs records a run of a pre-drawn plan, so its log
is a straight line; this records an exploration with no pre-drawn plan, so
its log is a tree — a branching record of everywhere you went, not just
where you ended up. Its future package name is **foottrail**. Read
[`docs/foottrail.md`](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/docs/foottrail.md) for the full pattern, what it
deliberately leaves out, and the rule for when it becomes its own package.

## The interaction grammar — four planes, one shape

An act on one of four planes is declared as data on the def, judged by one validator behind three doors (build throws, dispatch refuses with a sentence, lint lists), and landed as a commit with a cause. The four planes share that shape: the **data** plane (`src/links`: what one view's selection does to another, and one chart following another's bindings), the **encoding** plane (`src/encoding`: which column may sit on which channel), the **prose** plane (`src/prose`: a view's words with an author, a level of claim and a basis), and the arrangement plane (the layout acts). Each folder has a small README with an example.

A map, a histogram and a year slider can share [one set of interaction rules](skills/vizfootprint/references/actions.md).
Hover or focus a bin to preview its records. Select it once to filter a table, highlight a second chart and leave a trend untouched.
Replay restores the confirmed selection.

In React, bind each view with `useViewInteractions` from `vizfootprint/ui`.
The [shared interaction example](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/examples/composition/README.md#shared-interactions) connects `DataTime` to a histogram and detail bars. Its browser check shows which chart descriptions change on each turn.

## Named paths over your analysis history

Every recorded act lands as a commit in an append-only log, so your analysis
history is already a tree: go back and try something else, and a new lane
starts — nothing is ever rewritten or lost.

The `branches` layer gives those lanes names, git-style:

- Work normally and you stay on `main`. Travel back and act, and the new lane
  names itself from your stated intent — say "premium focus" and you get a
  path called `premium-focus`.
- `paths()` lists every path; `switchPath('main')` jumps back to one by name;
  `renamePath` and `newPathAt` manage them. A switch, a rename and a new path
  are each written to a journal in order, without the name of who made it.
- `compare('main', 'premium-focus')` tells you exactly how two paths differ:
  which selections, visual encodings, and analyses changed or exist on only
  one side — with real row counts for each side.
- `bringOver(commitId)` copies one step from another path onto yours;
  `undo(commitId)` reverts one step by restoring what its parent had. Both
  land as ordinary commits whose cause records the story (`replayedFrom` /
  `revertOf`, plus any conflicts) — nothing hidden, and a test that already
  spent alpha is never silently refunded.
- Logs from before naming existed? `deriveBranches(records)` names every lane
  deterministically — the same log always gets the same names.

## Tidying up without erasing anything

Exploring makes dead ends. You can put them away — the record never shrinks:

- `archivePath('premium-focus')` hides a path from the listing while keeping its
  name, its last step, and every commit on it. `restorePath` is the exact
  inverse. An archived path is *frozen*: it can't be switched to, renamed, or
  extended (each says "restore it first"), your only path can't be archived, and
  the path you are standing on detaches HEAD when you hide it — so the next thing
  you do starts a fresh named path instead of quietly re-opening what you put away.
- `discardFromHere()` drops everything after where you are on your own path —
  and keeps the abandoned part as an archived path you can restore. One
  transaction in the branch journal, zero deletions: the old last step still
  folds to exactly the same state.
- `adoptPath('premium-focus')` replays another path's steps onto yours since the
  common ancestor, in order, each as an ordinary commit that records what it
  replayed. Conflicts are noted per step, steps that genuinely cannot be replayed
  are skipped with a reason, and the other path is left untouched.

The rule these all obey, stated in the tools and on screen in the same words:
**hidden, not erased — the statistics remember.** Archiving or rewinding never
refunds alpha, never lowers the test count, and never removes a ledger row —
`compare()` and `why()` still answer about a hidden path, and the online-FDR
ledger reads exactly the same before and after.

Agents get the same power through two fixed tools, `paths` and `compare`, on
the `vizAsTools` port and the MCP server — plus `whats_here` now says which
path you are on and how many paths are archived.

Date-order notes in a stack count occurrences read across its binding layers, not unique table cells. The full basis remains accessible when a small chart uses a compact note; selection consequences are limited to line date intervals. Plain bar, histogram, heat map, box plot and scatter views still omit folded date-order facts.

</details>

**[Dashboard foundations](#dashboard-foundations)** · 123 released · 0 remaining for release <!-- foundations -->

## Contributing and license

[Run your first test](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/CONTRIBUTING.md) · [Report a bug or suggest a feature](https://github.com/footprintjs/vizfootprint/issues/new/choose) · [Code of conduct](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/CODE_OF_CONDUCT.md)

Use sample rows in public reports. [Report security concerns privately](https://github.com/footprintjs/vizfootprint/security/policy).

VizFootprint is distributed under the [MIT license](LICENSE). Keep the copyright and permission notice with copies or substantial portions of the software.

For contributors, `npm run docs:generate` refreshes the foundation counts, the example index, the agent snippet and the chart comparison. Run `npm run docs:check` to detect drift.

<details>
<summary><strong>Contributor checks and release tracking</strong></summary>

## Dashboard host checks

**11 groups released · 0 remaining**

These changes are in [7.0.0](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/CHANGELOG.md). Use matching core, UI, Studio and bridge versions. When upgrading, handle absent hover counts and check bookmark return values.
Start with the [screen assistant](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/pointer/FOLLOW_UPS.md), the [server entry](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/screen/README.md) or [chart proposals](src/dashboardCharts/README.md).

| Request | Area | Check | Evidence or next step |
| --- | --- | --- | --- |
| 1 2 T9 | Focus & pointing | Released | Both live six-question runs passed. Independent browser checks show both targets only on a current comparison. Moving the chart or losing the first cue stops the second. |
| 3/A6 | One call at a time | Released | One page action showed two marks in order through a JSON checkpoint. Six ordinary questions passed with an actual model. One point call can contain two marks. Independent actions keep separate results. |
| G1 G16 G2 | Measurements | Released | The bounded directory survives eager refusal. A 315-mark description-only chart can sit beside the measured bar. Dense pages still require a complete read for ranking. |
| G6 G9 G10 G18 | Bindings | Released | Binding availability and cue cleanup passed. A permission change retires the sequence. Ambiguous labels and non-finite rows are rejected. |
| G12 G14 G15 G17 | Lifetime | Released | Scope and hover controls preserve the shared position. A changed selection or revoked access retires the turn. The guide covers synchronous hosts and active cues. |
| G3 G4 G7 | Server import | Released | Node loaded the screen entry while a hook refused React imports. Both ends shared the menu and instructions. A stale delta failed. All 34 import and package checks passed. |
| 4 R3 R5 R8 | Historical evidence | Released | A 53-row selection and second-table references survived reopen. Revocation and identical restore retired the pending reads. Rechecked both in an independent probe. |
| R2 R4 R6 R7 | Report presentation | Released | 72 focused Studio tests passed. The independent reader check rejected stale permissions and late static rendering. Authorized highlighting still reached both rows. |
| P1 P2 P3 P4 P5 B1 | Chart approvals | Released | 344 core and UI tests and 57 Studio checks passed across proposal, receipt and navigation behavior. Themed approvals distinguish pending, applied, declined, expired and unconfirmed. |
| G13 B3 | Chart compatibility | Released | The new require entry passed untransformed Jest 29 on Node 22 and 24. Signed comparison requests explain the nonnegative scale limit. |
| FH-1 FH-2 FH-3 | Time travel | Released | Numeric callback returns remain compatible. Explicit refusals keep the name. Visible steps, keyboard and scatter rebinding passed on Node 22 and 24. |
<!-- /integration-checks -->

<!-- host-follow-ups -->
## Dashboard integration follow-ups

These changes are in [8.0.0](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/CHANGELOG.md). For version 10 and later, follow the [one-package migration](#release-notes-and-upgrades). Handle `suspended` and `unhanded` in exhaustive checks. Custom screen ports need the new lifecycle methods. See [chart readiness](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/pointer/readiness.md).

| ID | Change | Status |
| --- | --- | --- |
| H1 | [Evidence-linked pointing](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/pointer/README.md) | Released |
| H2 | Selected mark IDs and complete ties | Released |
| H3 | Full refresh and retained subjects | Released |
| H4 | External selection metadata | Released |
| H5 | Description-only assistants | Released |
| H6 | Chart binding notifications and suspension | Released |
| H7 | Incomplete full snapshots | Released |
| H8 | [Server screen imports](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/screen/README.md) | Released |
| H9 | [Static figures, session options and note filters](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/studio/src/report/README.md) | Released |
| H10 | Labels for fields and row picks | Released |
<!-- /host-follow-ups -->

## Execution costs

Use direct JS for occasional work. Keep a [browser executor](src/execution/browser/README.md) for heavy updates when responsiveness matters. In the 100,000-row shuffled case, the median timer delay / total time in milliseconds was **20.7 / 20.5** for direct computation and **5.2 / 27.0** for a reused worker. These are local measurements on `6bf18e5aeeb5`. The repository’s `PERFORMANCE.md` links to the seven runs per mode and explains the limits.

**Pick the level of detail.** For a target count, use `sampling: 'bucket-envelope'`. To retain highs and lows per plot column, choose [`sampling: 'm4-pixel'`](ui/src/dense/README.md). This mode derives its own budget. Gaps split lines in both modes. For nearby picks, use the table key as the field. Hosts supplying only a dispatch function must also declare [`idField`](src/selection/picking/README.md).

## Dashboard foundations

**[Choose a chart from a question](src/dashboardCharts/intent/README.md)** · Load `vizfootprint/dashboard-charts` on demand. Give `recommendChart` a goal and the fields in the current result. A trend defaults to a line. Your app can prefer points when connecting observations would be misleading.

**Execution and resource limits (F70–F75, local candidate).** [Choose where to compute](src/execution/README.md) independently of [where to draw](ui/src/dense/offscreen/README.md). See [execution costs](#execution-costs). The simple synchronous APIs keep their behavior. [Limit memory fallback](src/def/README.md#wasm-limits) for dashboards using DuckDB.

**Themes and rendering (F64–F69, 10.1.0).** [Try theme switching and line sampling](https://footprintjs.github.io/vizfootprint-demos/recipes/selections/#live). Pick a [high-contrast theme](ui/src/theme/README.md#choose-a-higher-contrast-palette) and keep a [prepared plot](ui/src/dense/README.md) while the colors change. The original `m4` setting is the budgeted envelope. Per-column M4 uses the new `m4-pixel` setting.

**Select and replay (F54–F63, 10.1.0).** [Try a selection and replay it](https://footprintjs.github.io/vizfootprint-demos/recipes/selections/). [Connect a chart](ui/src/charts/nearby/README.md) to the same session that drives history. Nearest, radius, box and lasso report one accepted selection. Explore [dense plots](ui/src/dense/README.md), [live updates](src/live/README.md) and [interval bands](ui/src/compose/xy/README.md).

**[Find nearby marks](https://footprintjs.github.io/vizfootprint/neighbors/)** · Pin a point, select a region and compare automatic search with a scan, a grid and a k-d tree. The [interaction guide](src/interaction/README.md) shows how to load `vizfootprint/interaction` on demand and use it with a line, scatterplot or custom renderer.

**Accessible chart summaries and infographics (F49–F52, 9.5.0)** · [Add a table and polite updates](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/accessibility/README.md) to a chart. The reader and an authorized assistant share the same committed marks. [Show a proportion or comparison](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/infographic/README.md) with a keyboard-selectable observation and a short callout.

**History Binding (F44–F48, 9.5.0)** · [Replay the same investigation](https://footprintjs.github.io/vizfootprint-demos/recipes/binding/?history) in D3, visx, Highcharts or ECharts. [Build your own controls](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/history/README.md) with the time bar's navigation rules. [Read recent steps](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/src/session/historyPages/README.md) without copying the log.

**Context Binding (F38–F43, 9.5.0)** · [Bring your own chart](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/binding/README.md). Describe completed renders and optionally point to measured marks. [Compare four renderers](https://footprintjs.github.io/vizfootprint-demos/recipes/binding/) with the same data.

**Candlesticks and reference lines (F36–F37, 9.5.0)** · [Try five days of prices](https://footprintjs.github.io/vizfootprint-demos/recipes/prices/). Change Friday’s close and compare the mean and median. Point to a single opening price or to a guide. The [candlestick](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/candlestick/README.md) and [reference](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/reference/README.md) entries load separately.

**Try the nine examples (F27–F35).** In the [demo package](https://github.com/footprintjs/vizfootprint-demos), open **Map examples** from the gallery. Choose Ohio, zoom to it, then apply **Filter to view**. Replay to see which step changed the comparison. Try a different period, then preview a group of records without saving a new filter. The **Data size** example lets you compare routing decisions for different sizes without running a remote query.

After the demo package’s sibling and SDK setup, run these commands in that package. Both checks use Playwright Chromium.

```sh
SITE_BASE=/vizfootprint-demos/ npm run site:build
npm run maps:page
npm run maps:check
```

[Interactive maps](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/geo/README.md) · [Choose the execution engine](src/data/regions/README.md) · [Reproduce the map benchmark](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/bench/geo/README.md)

[Compose measured marks](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/compose/README.md) · [Link records across charts](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/compose/links/README.md) · [Try the example](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/examples/composition/README.md)

[Studio workspace guide](skills/vizfootprint/references/workspace.md) · Load `vizfootprint/studio/workspace` on demand for separate dashboards, a resizable split, linked evidence slides and assistant actions on the active sheet. Available in 9.0.0.

With a context provider, a chart publishes its description after React commits the render. Ask for a fresh measurement read on each question. The assistant can send changes only when the next request still contains the exact authorized base. If the base is missing, send a full update. See [live chart context](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/chartContext/README.md) and [retaining context between turns](skills/vizfootprint/references/turns.md).

The first review tracked four context issues. The [6.4.0 release](https://github.com/footprintjs/vizfootprint/releases/tag/v6.4.0) fixed three. The [6.5.0 release](https://github.com/footprintjs/vizfootprint/releases/tag/v6.5.0) covers the remaining host example and six follow-ups. The table also tracks later work. The bookmark counts tasks awaiting a public release, including verified local fixes.

| ID | Status | Finding | Evidence or next check |
| --- | --- | --- | --- |
| F30 | Released | Region counts | 9.4.0. Region joins now omit unmatched keys from the automatic colour scale and withhold duplicate measurements. Count and metric zero have separate labels. |
| F31 | Released | Multiple map picks | 9.4.0. Sharjah and Dubai remain selected after reopening. Node 22 and 24 passed 48 UAE client and 43 host cases each. |
| F32 | Released | Shared map frame | 9.4.0. CDC Albers fit matched 51 paths and every pixel. The viewport updated only the map in context. |
| F33 | Released | Map navigation | 9.4.0. Pan, zoom, pinch, history and selection checks passed. An old pointer requires a new context. |
| F34 | Released | Spatial filters | 9.4.0. Box, lasso, radius and viewport filters passed pointer and keyboard checks. Routes and lassos passed 12,960 comparisons. |
| F35 | Released | Map execution adapters | 9.4.0. Memory, DuckDB-WASM and a SQLite host agreed on 1M records. Cancellation and incomplete replies covered. |
| F36 | Released | Candlesticks | 9.5.0. Four measured prices, unchanged closes, gaps and selection tested. |
| F37 | Released | Shared numeric references | 9.5.0. Fixed, mean and median guides tested on chart and frame domains. |
| F38 | Released | Context Binding | 9.5.0. Tested count changes, privacy and refusal of expired marks. |
| F39 | Released | Highcharts | 9.5.0. Tested single SVG series, redraw failure and destruction. |
| F40 | Released | visx | 9.5.0. Tested layout commits, stale refs and Strict Mode cleanup. |
| F41 | Released | D3 | 9.5.0. Tested keyed joins and interrupted transitions. |
| F42 | Released | ECharts | 9.5.0. Tested SVG scatter coordinates, hidden and ambiguous points. |
| F43 | Released | External chart examples | 9.5.0. Chromium verified 12 pointer targets and context updates across four renderers. |
| F44 | Released | History Binding | 9.5.0. Load the model, bookmarks and navigation independently. |
| F45 | Released | Indexed history | 9.5.0. Read ancestors in bounded pages and discard stale results. |
| F46 | Released | Time bar | 9.5.0. Shared visible steps, refusal and retry rules. |
| F47 | Released | Native and external charts | 9.5.0. A native bar and D3 replayed the same branches in Chromium. |
| F48 | Released | Four-renderer demo | 9.5.0. Chromium verified forks, replay and the on-demand reader in the companion example. |
| F49 | Released | Shared chart reader | 9.5.0. Both readers got 4 → 6 on fixed D3 axes. Scroll, horizontal units, omissions and focus during redraw passed on Nodes 22 and 24. |
| F50 | Released | Infographic blocks | 9.5.0. Icon arrays and comparison figures passed keyboard, unit and point-only checks. |
| F51 | Released | Accessibility benchmark | 9.5.0. 15 Chromium scenarios and a count check passed. Manual speech checks remain open. |
| F52 | Released | Shared reader demo | 9.5.0. At 320 and 1,120 px, the table and assistant agreed on measured zero, unavailable values and recovery. |
| F53 | Released | Nearby marks and region selection | 10.0.0. [The reference test](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/src/interaction/search/parity.test.ts) compares four strategies on 192 generated cases with duplicate coordinates, excluded points and ties. The comparison demo passed at 320, 390 and 1,420 px. The installed example passed on Nodes 22 and 24. |
| F54 | Released | Project gestures in SVG coordinates | 10.1.0. Eight transformed drags returned 20–80. Replaying after a resize restored the same keys. |
| F55 | Released | Preserve gaps and endpoints | 10.1.0. Both missing and log-excluded observations split the test line into two runs with four endpoints. |
| F56 | Released | Signed measures | 10.1.0. Negative and positive bars extend from zero. Invalid counts are disclosed. |
| F57 | Released | Stable mean | 10.1.0. Cancellation permutations agree with the profiler. Two 1e308 inputs retain a finite mean. |
| F58 | Released | Intraday axes | 10.1.0. Tests cover UTC labels, repeated local times, narrow axes and timestamp windows. |
| F59 | Released | Dense plots | 10.1.0. Tested 100,000 observations in SVG, Canvas and WebGL with a linked chart and context. |
| F60 | Released | Geometry and timestamps | 10.1.0. A scan and a packed tree found the same 512 hits across 300 queries. Time search kept ties. |
| F61 | Released | Accessible selection | 10.1.0. Keyboard and touch, typed keys, read-only views, incremental context and Studio replay passed locally. Manual speech testing is separate. |
| F62 | Released | Ordered data updates | 10.1.0. The feed waited for a missing version and retired a drag on the old plot. |
| F63 | Released | Custom XY layers | 10.1.0. A changed confidence bound updated the description at fixed scales. Point and edge tests passed. |
| F64 | Released | Theme consistency | 10.1.0. All five checks passed in focused tests. Narrow layouts and keyboard focus were checked in Chromium. |
| F65 | Released | Repaint without a layout pass | 10.1.0. Six palette states per renderer passed. One Canvas path build, one WebGL upload and link, selection retained. |
| F66 | Released | Prepared data and indexes | 10.1.0. Prepared snapshots reuse geometry and the pick index. Both Node versions matched 1,600 reference plots. |
| F67 | Released | Budgeted line sampling | 10.1.0. Each Node version passed 1,200 randomized bucket windows for order, exact source IDs, gaps and budget. |
| F68 | Released | Accessible presets | 10.1.0. Light and dark presets passed tests for label, focus and series contrast. The interactive demo switched presets at 320, 390 and 1280 px. |
| F69 | Released | Browser and device measurements | 10.1.0. The 764 chart updates, 180 paired updates and 80 live corrections completed. Apple Metal and emulated touch kept the selection. All three demo widths passed. |
| F70 | Released | DuckDB resource limits | Both Node versions passed 146 focused tests. Six bytes admitted and five refused in Chromium. 11.0.0. |
| F71 | Released | Plain JS execution adapters | Tested cancellation, queue limits, disposal and delayed completion. The local archive resolved 72 entries. 11.0.0. |
| F72 | Released | Background line projection | Real workers and direct plots matched for sorted and shuffled samples. 11.0.0. |
| F73 | Released | Background point index | Four query types matched a scan including ties. Three browser widths restored the same picks. 11.0.0. |
| F74 | Released | Automatic placement | Auto kept an ordered line inline at 100,000 rows and offloaded it at 150,000, with the index still local. 11.0.0. |
| F75 | Released | OffscreenCanvas | Twelve image pairs matched Canvas. Tested keyboard, fallback and stale frames. 11.0.0. |
| F76 | Released | Headless dense plots | The headless example ran in Node. Core and UI share one implementation. 11.0.0. |
| F77 | Released | Interaction rules | 543 focused tests passed. All 9,792 measured queries matched a full scan. 11.0.0. |
| F78 | Released | Shared numeric rules | 105 tests passed across dense plots, reference means, compensated sums and time ranges. 11.0.0. |
| F79 | Released | Runtime navigation | Thirteen session folders have guides and adjacent tests. The relocated assertions match their originals. 11.0.0. |
| F80 | Released | Dashboard definitions | 2,119 focused tests passed, including five existing interaction cases. 11.0.0. |
| F81 | Released | Session adapter | 414 adapter tests passed. SessionView now uses a small facade. 11.0.0. |
| F82 | Released | Small core modules | Retained the baseline of zero static cycles. Core imports checked independently of the UI. No production file exceeds 400 lines. 11.0.0. |
| F83 | Released | Thin chart adapters | 3,232 adapter and component tests passed. The architecture checks now need two fewer exceptions. 11.0.0. |
| F84 | Released | Lazy entries | All 751 prior UI names remain available. All eight built entry points checked against their declarations. 11.0.0. |
| F85 | Released | Package footprint | Removing duplicate source text from source maps reduced the archive. Both consumer profiles passed bundle checks. The isolated host ran without React on Node 22 and 24. 11.0.0. |
| F86 | Released | Integrated verification | Both the library and Studio passed their local suites with one configured skip in the library. Both reached 100% coverage on all four measures. Four demos passed at three widths. 11.0.0. |
| F87 | Released | Queue admission | 16 simultaneous jobs and a 40 MB replacement passed. Three extra controls preserved prior work when a replacement could not fit. 11.0.0. |
| F88 | Released | Worker startup | Three 60,000-point builds completed in slices after one blocked worker startup. No dispatched job was replayed. 11.0.0. |
| F89 | Released | DuckDB startup | Timed-out startup recovered within budget. Late handles closed once. Named array properties were refused and missing values kept their byte cost. 11.0.0. |
| F90 | Released | Keyboard focus | The busy control kept focus in both the worker success and Canvas fallback paths. All 90 dense checks passed on Node 22 and 24. 11.0.0. |
| F91 | Released | Unkeyed tables | The same row is selectable with a declared key. The unkeyed case explains the missing key and records no step. 11.0.0. |
| F92 | Released | Automatic placement | Policy tests keep ordered lines through 100,000 rows inline. Unsorted lines and point trees still use the configurable 50,000 threshold. 11.0.0. |
| F93 | Released | M4 semantics | Separated pixel columns from the budgeted envelope and retained the legacy alias. The dense tests cover both routes. 11.0.0. |
| F94 | Released | Spatial index | Static tree from 512 points. Both Nodes passed all four search families and the sparse-to-dense case. 11.0.0. |
| F95 | Released | Keyboard navigation | The focused control recovers after filtering. Both Nodes passed the search and keyboard suite. 11.0.0. |
| F96 | Released | Dependency guard | A TypeScript scan checks core modules, including type imports, lazy imports, re-exports and require. The negative controls are caught. 11.0.0. |
| F97 | Released | Design notes and migrations | Design notes moved from 35 forwarding paths into implementation guides. Updated the Studio setup, chooser, migration notes and controls. 11.0.0. |
| F98 | Released | Reproducible timings | Clean source 6bf18e5a. Two mixed runs and the 9,792-query matrix matched scans. All 332 records include their clean source revision. 11.0.0. |
| F99 | Released | Full integration | 32,285 library tests passed with one configured skip. Studio passed 872. Both reached 100% coverage. Four demos passed at three widths and both offline installs passed. 11.0.0. |
| F116 | Released | Go inside a box in the ready network chart | [A whole page to copy](ui/src/charts/VizNetwork/README.md#going-inside-a-box), and [the same shop in Node](examples/network-inside.mjs). `networkMaps` hands the chart the open map, and each press is one ordinary select through the chart's own `emit`. Random walks on random tables check every map against a second, slower way to it. A dashboard without `levels` keeps its record, its revision and its drawing byte for byte. One browser test walks in and out in light, dark and forced colours, on a phone and a desk. `npm run bench:inside` times a press. Released in 11.4.0. |
| F115 | Released | Kinds of edges in the ready network chart | [One guide](ui/src/charts/edgeKinds/README.md): one column gives each kind of edge its own line and an entry in a legend to press. A kind keeps its line in a filter, a step back in time and a replay, held by 2,300 generated cases and one real session. Looked at in light, dark and forced colours, also with F113: on a map that scrolls the legend stays under it, and an exported picture holds both. Released in 11.4.0. |
| F114 | Released | Go inside a box of a network | For a drawing of your own: [a small shop](ui/src/binding/network/README.md#going-inside-a-box) with a path on top and a list of faults that follows. A step inside is one ordinary select. Random gestures on random tables check every map against a second, slower way to it. A browser test reads the path in light, dark and forced colours, on a phone and a desk. The ready chart is F116. Released in 11.4.0. |
| F113 | Released | Boxes on a map the chart lays out | [One example to copy](ui/src/charts/VizNetwork/README.md#boxes-on-a-map-the-chart-lays-out): two plain tables, `boxNode()` and `autoLayout(layered)`. 120 random maps keep every text and every line where it belongs. A real session on text and on number keys presses, goes back in time and replays to the same map, with nothing about places in the record. It takes the kinds of F115, over 250 generated mixes. One browser test looks at light, dark and forced colours. Released in 11.4.0. |
| F112 | Released | Arrows and pressable edges in the ready network chart | [One guide](ui/src/charts/VizNetwork/README.md) for `VizNetwork`: a declared direction draws arrows, one prop makes edges selectable, two slots take your own SVG. Without them the chart keeps the bytes of 11.2.0, held by 480 generated cases. A real session presses, walks, goes back in time and replays to the same drawing. Released in 11.3.0. |
| F111 | Released | Draw your own network | [One short program](ui/src/binding/network/README.md) from two tables to a drawing you can press, walk and hear. [Press one in D3 and on a canvas](https://footprintjs.github.io/vizfootprint-demos/recipes/network/#draw). [One browser test](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/demo/network/README.md) puts React, D3 and a canvas through the same mouse, touch and keyboard gestures, on text and on number keys. The recorded steps and the words match after each one. Released in 11.3.0. |
| F110 | Released | Roll up across a relation | `rollup` puts measures of another table's rows on each row they point at, along one declared relation. [Loans on books](examples/roll-up.mjs). Generated tables check it against a loop over every pair of rows and against `aggregate`. A key held as two types is refused. Released in 11.3.0. |
| F109 | Released | Boxes inside boxes | A table declares [which columns say what a row is inside of](src/def/README.md#levels-what-a-row-is-inside-of), and an assistant opens a box with an ordinary select. Generated tables check every map, line and pick against a second, slower way. A definition without levels keeps the bytes of 11.2.0. The drawings that open a box came with 11.4.0, in F114 and F116. Released in 11.3.0. |
| F108 | Released | Layouts by name | `layered` reads from top to bottom, `grid` in rows and columns, `stress` by distance. [One example of each](examples/network-layouts.mjs). Generated networks check that no two nodes overlap and that only an edge of a circle points up. The positions of `stress` keep the bytes of 11.1.0. A layout of your own can fill in the public type `NetworkLayout`. A dashboard cannot name it yet. Released in 11.3.0. |
| F107 | Released | Direction of an edge | Relations declare which end is the source. [Two walks](src/session/README.md#upstream-and-downstream) follow the edges upstream and downstream. [Try them on a small café](https://footprintjs.github.io/vizfootprint-demos/recipes/network/). Generated maps check that the rows kept are the edges walked. The three earlier walks keep the bytes of 11.1.0. Released in 11.2.0. |
| F106 | Released | First use and installation | Installed examples passed on Node 22 and 24. Review added checks for prepared bars, gaps, units and session replay. See the [starter imports](#choose-a-starting-point). 11.1.0. |
| F101 | Released | Conversation dashboard | [State and replay](src/conversation/README.md) · [Studio grid](studio/src/conversation/README.md). 11.0.0. |
| F103 | Released | Conversation evidence and chart intent | Active chat, failed refresh, supplied statistics and withdrawal have focused regressions. [Grid and Story](studio/src/conversation/README.md) · [Chart recommendations](src/dashboardCharts/intent/README.md). Tested on Node 22 and 24. 11.0.0. |
| F100 | Released | Goal-based chart suggestions | [Eight goals](src/dashboardCharts/intent/README.md) use the existing encoding rules. UAE and CDC passed three live goals and one unsupported question each with Haiku. Both kept the same observations when switching from line to scatter. 11.0.0. |
| F27 | Released | Geographic replay | 9.4.0. Node 22 and 24 Chromium restored 2024 and the map at step 3 of 7. Missing observations, withdrawal and stale targets passed on synthetic geography. |
| F28 | Released | Shared data time | 9.4.0. Keyboard, touch, cancellation and replay passed on Node 22 and 24. An agent’s year change cancels a pending user preview. The trend keeps all years. |
| F29 | Released | Group previews | 9.4.0. All 74 focused checks passed per Node 22 and 24. Ambiguous or incomplete groups stay unlit. Ending a guide restores the viewer’s current focus. |
| F22 | Released | Semantic marks | 9.3.0. Each observation has one target. Keyboard, zero, missing, clipping and duplicate cases passed. Narrow charts keep the category and series visible on separate lines. |
| F23 | Released | Coverage of declared layers | 9.3.0. 60 checks per Node 22 and 24. Declared missing or conflicting charts retire the prior turn. Declare required views above loading boundaries. |
| F24 | Released | Authorized context changes | 9.3.0. Rebuilt 4 → 6 for one and four marks. Old targets expired. Withdrawal and history loss passed. An empty layer kept its sibling readable in Chromium. |
| F25 | Released | Linked identity | 9.3.0. Cues survive unchanged React renders and retire on changed values. UAE tests cover record matching, previews, one-step selections and replay on Node 22 and 24. |
| F26 | Released | Lazy composition | 9.3.0. Clean installs passed Node 22 and 24. Chromium checked a lazy glyph with a built-in bar, linked pointing, resize recovery and CDC replay. Facets passed 54 cases per Node. |
| V8 | Released | Distinguish size from frequency | 9.2.0. A numeric histogram resolves the highest occupied interval separately from the tallest bins. Exact leaders require an analysis read. |
| V12 | Released | Respect the requested subset | 9.2.0. The guide separates selected and previous subjects and requires verification of a linked view’s filter. |
| V10 | Released | Share finding argument checks | 9.2.0. Check the selected tool vocabulary on the server and the current mark, scope and permissions on the page. |
| V13 | Released | Ask before adding a chart | 9.2.0. The dashboard guide distinguishes comparison questions from explicit requests to add a chart. |
| V14 | Released | Continue analysis after pointing | 9.2.0. A verified display can supply fixed guidance. A separate notice discloses unconfirmed highlights. |
| F21 | Released | Rebuild measured updates | 9.1.0. Chromium followed a value from 4 to 6, removed the previous leader and pointed to the new one. A human selection survived pointing. A lost base required a full read. |
| W1 | Released | Dashboard sheets | 9.0.0. Chromium opened the CDC sheets on demand. Cases kept step 5 of 6 while Weekly stayed at step 4. |
| W2 | Released | Split layout | 9.0.0. In Chromium the divider moved 50 → 55 → 49%. A 375 px viewport showed one sheet. Opening a third tab and widening restored the split. |
| W3 | Released | Cross-sheet stories | 9.0.0. Two saved CDC maps highlighted independently. Slide replay left both live cursors unchanged. Different measures withheld the difference. |
| W4 | Released | Sheet-aware context | 9.0.0. All five scripted adapters found the same leader. The Analyst landed a selection, analysis and bookmark on Weekly. Cases stayed at step 6. |
| F16 | Released | Range layers | 9.0.0. Chromium located both equal bounds separately. Moving 5 → 6 updated only the range layer and one measured endpoint. |
| F17 | Released | Faceted scatter | 9.0.0. 55 checks passed per Node. In Chromium a 15 → 20 update replaced one reading and retired the stale pointer. |
| F18 | Released | Custom charts | 9.0.0. At 375 px Chromium retired the 4 ms target, pointed at 6 ms and kept zero distinct from omissions. Click, Enter and Space matched. |
| F19 | Released | First install | 9.0.0. Eleven imports bundled without a database exception. The installed engine produced a lazy chunk. Example and image links are versioned. |
| F20 | Released | Renderer comparison | 9.0.0. Both dependency sets passed on Node 22 and 24 with 48 stale targets refused. |
| VZ1 | Released | Keep the agent host in the private demo | A clean root install builds without AgentFootprint. Both alternate demo installs shared one engine and reader. The full root and Studio suites passed on Node 24. [Demo setup](#demo-setup). Released in 8.2.0. |
| PTR2 | Released | [Single-point visibility](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/pointer/FOLLOW_UPS.md#single-points) | Held one highlight through the last check. Nine regression tests cover delivery, interruption and a newer turn. Released in 8.1.0. |
| C8 | Released | [External chart markers](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/examples/renderer-bridge/README.md) | Browser checks cover line and scatter points, renderer replacement and permission changes. Released in 8.1.0. |
| C9 | Released | [Smaller host setup](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/examples/host-walkthrough/README.md) | The installed walkthrough used one chart recipe and the current turn’s checked measurements. Decline, approval, pointing and replay passed. Released in 8.1.0. |
| M1 | Released | [Size-aware calculations](src/data/calculation/README.md) | Node 22 and 24 passed the route, SQL and comparison tests. A million-row query returned one aggregate row. Released in 8.0.0. |
| PTR1 | Released | [Paired highlights](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/pointer/FOLLOW_UPS.md) | 149 tests passed per Node version. Both rings hold for 700 ms and clear before the host can move the chart. Released in 8.0.0. |
| CTX1 | Released | Faceted charts | 6.4.0. Filtering four points across two panels down to one point updated just the grid. |
| CTX2 | Released | Picture revisions and viewer permissions | 6.4.0. Selecting a map region sent 430 bytes of description instead of 1,485. Changing the dataset or losing the base forced a full read. |
| CTX3 | Released | Measurements at fixed axes | 6.4.0. Changing a value from 4 to 6 invalidated the old answer and updated the measurement even though the description stayed unchanged. |
| CTX4 | Released | Follow-ups in two host applications | 6.5.0. The [education example](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/demo/education/README.md) passed 41 tests on each Node version. A live follow-up reused eight freshly checked rows. A second host merged after 6,927 seeded and 6,112 SQLite checks. |
| F1 | Released | Charts hidden after first render | 6.5.0. [Collapsing a frame](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/examples/frame-foundations/README.md) to zero width or height retired the picture. Reveal registered once and rejected the stale pointer. |
| F2 | Released | Independent axis scales | 6.5.0. At 320 px the two-axis notice fits in 49 px. Chromium verified the visible warning, accessible name and each layer’s side, field and unit. |
| F3 | Released | Decorative overlays | 6.5.0. Click, drag, keyboard and pointer checks matched with and without a decoration. Overlay text remains accessible. |
| F4 | Released | Lazy chart imports | 6.5.0. The [lazy chart example](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/entries/README.md) mounted, hid and reopened at 240 px high. A delayed bar and a main-entry bar shared one dashboard and updated only the changed title. |
| F5 | Released | Renderer and chart responsibilities | 6.5.0. Seven [layer policy modules](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/contract/layers/README.md) and three [line modules](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/charts/line/README.md) own the extracted logic. All 18 line rendering comparisons matched on Node 22 and 24. |
| F6 | Released | Unchanged chart work | 6.5.0. One title change kept 31 of 32 [inspector snapshots](https://github.com/footprintjs/vizfootprint/blob/v12.0.0/ui/src/chartContext/README.md) stable. A synchronous 16-panel redraw published once. Snapshots and deltas matched across 2,500 seeded operations per Node version. |

**Historical loading baseline.** Before 10.0.0, in a minified ES2022 browser build with esbuild 0.28.1, importing only `createDashboardContext` through the full UI entry cost 73,417 gzip bytes. Building the store source alone cost 750 gzip bytes. Both measurements exclude React, React DOM, optional DuckDB and styles. The second figure is an experiment. For available imports see the [library index](src/library.md).

When a task changes, update its row with the latest check and any remaining work. Record the release version when it ships. Run `npm run docs:generate` and `npm run docs:check` to refresh and verify the summary.

</details>
