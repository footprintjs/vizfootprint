<h1 align="center"><img src="skills/vizfootprint/mark.svg" width="44" height="44" align="absmiddle" alt=""> VizFootprint</h1>

<p align="center"><strong>Ask a question. See the evidence on the chart. Replay how you got there.</strong></p>

<p align="center">Add agent context to your existing charts or build a dashboard with React.<br>
Charts describe what they draw. Agents can point to a mark, filter a view and save a finding linked to that exact step.</p>

<p align="center">
  <a href="#quick-start"><strong>Quick start</strong></a> ·
  <a href="#guides">Guides</a> ·
  <a href="https://footprintjs.github.io/vizfootprint/">Website</a> ·
  <a href="https://footprintjs.github.io/vizfootprint-demos/">Live demos</a> ·
  <a href="examples/README.md">Examples</a> ·
  <a href="skills/vizfootprint/SKILL.md">Coding agent guide</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="#contributing-and-license">Contribute</a>
</p>

<p align="center">Developed by <a href="https://github.com/sanjay1909">Sanjay Krishna Anbalagan</a></p>

<p align="center">
  <a href="https://github.com/footprintjs/vizfootprint/actions/workflows/checks.yml"><img alt="Viz checks on main" src="https://github.com/footprintjs/vizfootprint/actions/workflows/checks.yml/badge.svg?branch=main&amp;event=push"></a>
  <a href="https://github.com/footprintjs/vizfootprint/releases/latest"><img alt="Latest GitHub release" src="https://img.shields.io/github/v/release/footprintjs/vizfootprint?label=release&amp;color=6747cb"></a>
  <a href="docs/guide/install.md#quality-checks"><img alt="Coverage gate 100%" src="https://img.shields.io/badge/coverage_gate-100%25-6747cb"></a>
  <a href="https://github.com/footprintjs/vizfootprint/blob/v13.1.0/bench/accessibility/README.md"><img alt="Accessibility checks in Chromium, 15 examples" src="https://img.shields.io/badge/accessibility-15_Chromium_examples-6747cb"></a>
  <a href="docs/guide/install.md"><img alt="Node.js 22 and 24" src="https://img.shields.io/badge/Node.js-22_%7C_24-6747cb"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-9b6000"></a>
</p>

## Quick start

In a React 18 or 19 app with React DOM, on Node.js 22 or 24:

```sh
npm install vizfootprint@13
```

The same package is on GitHub too, [with checksums](docs/guide/install.md#install-from-github) if you want to check it:

```sh
npm install https://github.com/footprintjs/vizfootprint/releases/download/v13.1.0/vizfootprint-13.1.0.tgz
```

Render `<FirstChart />`. You should see Tea at four and Coffee at seven. The stylesheet applies inside `VizTheme`.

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

Next, [draw from raw rows or load a chart on demand](docs/guide/start.md), or [try two linked charts](https://footprintjs.github.io/vizfootprint/start/) in the browser.

## What it does

- **Draws.** Bars, lines, scatter plots, histograms, heat maps, maps, networks and tables, as React components. Or keep the charts you have, from D3 or your own SVG or Canvas, and [report what they show](ui/src/binding/README.md).
- **Links.** A pick in one chart can filter another chart or highlight the same rows in it. You declare the links as data.
- **Records.** In a session, each selection, each analysis and each change of an axis becomes a step that keeps who asked for it. Go back to a step, take another path from there, and replay either one.
- **Lets an agent take part.** An agent works through nine tools, and what it does enters the same record as what a person does. Your app chooses the model and the permissions.
- **Cites.** A phrase in a note can cite the step it rests on. Bookmarks and notes can be told as a story, step by step.

[See each one with an example that runs](docs/guide/examples.md) · [How the parts fit together](docs/guide/how-it-works.md) · [What it does not do yet](docs/guide/limits.md)

## Ask a question

**“Which desk had the longest wait?”** In the scripted example below, the agent points to North at eight minutes. The chart above makes no network calls.

[Try pointing on a live chart](https://footprintjs.github.io/vizfootprint-demos/recipes/binding/). Choose **North** under **Region** and press **Point on chart**. Change a value to see what the agent can read after a redraw.

![The agent points to North at eight minutes. You click North. Your next question includes the changed Wait chart. A saved finding reopens that step.](skills/vizfootprint/turns.svg)

<p align="center"><a href="https://github.com/footprintjs/vizfootprint/blob/v13.1.0/examples/host-walkthrough/README.md">Run the headless check from source</a> · Scripted conversation with synthetic data</p>

| | What happens on the dashboard |
| --- | --- |
| **You ask** “Which desk has the longest wait?” | The agent reads the authorized measurements and points to North at eight minutes. Your selection stays unchanged. |
| **You select** North | The chart updates locally. If the conversation still has the previous context, your next question can carry just the changes. |
| **You save** the finding | A [citation](skills/vizfootprint/references/findings.md) connects the note to that step. Reopen it to inspect the original evidence. |

Your app chooses the model, permissions and conversation history. Rendering makes no model calls. [Read measurements](skills/vizfootprint/references/render.md) for exact values, even if the axes and labels stayed the same. Start with a full read whenever the earlier context is missing.

## Choose a starting point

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
| Serve tools over MCP | `vizAgentTools`, with `mcpServer` from `foottrailjs/mcp` | `vizfootprint/agent` |

Use `vizfootprint/ui/binding` without React or a session. Keep the previous context only for a conversation that has already received it. [All supported entries](src/library.md) remain available in the same package.

## Add what you need

A page that shows, filters and links charts needs only React. `npm` brings [FootTrail](https://www.npmjs.com/package/foottrailjs) along, for [the one list of actions](src/actionList/README.md) that people and an assistant share. Install these beside VizFootprint when your page uses them.

| Your page | Install |
| --- | --- |
| [Calculates](src/calculations/README.md): a formula, a correlation, a rank | `npm install footprintjs` |
| Draws a [Vega-Lite](bridges/vega-lite/README.md) specification | `npm install vega@^6.2.0 vega-lite@^6.4.3` |
| Serves its tools over MCP | `npm install @modelcontextprotocol/sdk` |
| Edits dashboards or replays stories in Studio | [A StoryDeck that fits your engine](studio/README.md#the-doors) |

AgentFootprint is optional. Use your own framework to call the tools. [Run the agent example](skills/vizfootprint/README.md).

## Guides

| Guide | What it answers |
| --- | --- |
| [Install](docs/guide/install.md) | What each part needs, the release file and its checksums, versions that work together |
| [More ways to start](docs/guide/start.md) | Raw rows, a chart that loads on demand, a dashboard that grows with a conversation |
| [What you can do today](docs/guide/examples.md) | Seven capabilities, in one script that you can run |
| [How it fits together](docs/guide/how-it-works.md) | The loop between a person, an agent and the record |
| [Not yet](docs/guide/limits.md) | The gaps, one line each |
| [Reference](docs/guide/reference.md) | Imports, analysis without a dashboard, named paths, execution costs |
| [Upgrading](docs/guide/upgrading.md) | What each version asks of your app |
| [All public imports](src/library.md) | Every entry, with its source and its guide |

For an agent: [chart context](skills/vizfootprint/references/turns.md) and [agent tools](skills/vizfootprint/references/tools.md). For measurements: [performance](https://github.com/footprintjs/vizfootprint/blob/v13.1.0/PERFORMANCE.md).

## Contributing and license

[Run your first test](https://github.com/footprintjs/vizfootprint/blob/v13.1.0/CONTRIBUTING.md) · [Report a bug or suggest a feature](https://github.com/footprintjs/vizfootprint/issues/new/choose) · [Code of conduct](https://github.com/footprintjs/vizfootprint/blob/v13.1.0/CODE_OF_CONDUCT.md) · [What was done, and what is open](https://github.com/footprintjs/vizfootprint/blob/v13.1.0/docs/dashboard-tasks.md)

Use sample rows in public reports. [Report security concerns privately](https://github.com/footprintjs/vizfootprint/security/policy).

VizFootprint is distributed under the [MIT license](LICENSE). Keep the copyright and permission notice with copies or substantial portions of the software.
