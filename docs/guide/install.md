# Install

In a React 18 or 19 app with React DOM, on Node.js 22 or 24, install one package.

```sh
npm install vizfootprint@12
```

From version 13 on, `npm` brings `foottrailjs` along. VizFootprint requires it for [the one list of actions](../../src/actionList/README.md) that a page shares with its assistant, and a page without that list loads nothing of it.

Add `footprintjs` if the page [calculates](../../src/calculations/README.md): `npm install vizfootprint@12 footprintjs`.

To try the history example in an empty directory, install React and the tested engine versions alongside VizFootprint. No model key is needed.

```sh
npm install vizfootprint@12 footprintjs@15.1.0 foottrace@3.4.0 react@19.3.1 react-dom@19.3.1
node node_modules/vizfootprint/skills/vizfootprint/examples/history.mjs
```

Expect `PASS — Add, Select, Save note and Remove replayed. North resolved to row n.`

## Choose what you need

One package supplies the sessions, charts, Studio and renderer bridge. The [package guide](../../src/library.md) lists every typed entry.

| Goal | Public imports | What the app supplies |
| --- | --- | --- |
| Read data, record a session or expose tools | `vizfootprint/data`, `vizfootprint/agent` | Nothing else. No React required. |
| Calculate: a formula, a correlation, a rank | [`vizfootprint/calculations`](../../src/calculations/README.md) | A compatible FootPrintJS engine: `npm install footprintjs` |
| Draw charts and track what changed | `vizfootprint/ui/bar`, `vizfootprint/ui/context` | React and React DOM 18 or 19 |
| Record a pick without React | [`bindMarkPicker`](../../src/selection/picking/README.md) | Connect D3, Canvas or your own marks to session history |
| Use colors from plain JavaScript | [`vizfootprint/theme`](../../src/theme/README.md) | SVG, D3, Canvas or your own renderer |
| Connect a D3 chart without React | `vizfootprint/ui/binding`, `vizfootprint/ui/binding/d3` | Your D3 selection. [Bind after the draw](../../ui/src/binding/README.md#d3) |
| Compose sheets or open a report | `vizfootprint/studio/workspace`, `vizfootprint/studio/report` | The same React app |
| Edit dashboards or replay a StoryDeck story | `vizfootprint/studio/desk`, `vizfootprint/studio/make`, `vizfootprint/studio/story` | [StoryDeck alias for your engine](../../studio/README.md#the-doors). `make` also calculates: `npm install footprintjs` |
| Render a Vega-Lite specification | `vizfootprint/vega-lite` | `npm install vega@^6.2.0 vega-lite@^6.4.3` in the React app |

For TypeScript, use `moduleResolution` set to `bundler`, `node16` or `nodenext` to resolve the subpaths. The package has one metadata entry, `vizfootprint/package.json`.

The agent demo and docs site are private applications. Native charts and reports need neither Vega-Lite nor StoryDeck.

## Install from GitHub

Download `vizfootprint-<version>.tgz` and `SHA256SUMS` from the same [GitHub release](https://github.com/footprintjs/vizfootprint/releases/latest) at version 11.0.0 or later. In a fresh directory containing those two files, check the archive and run the history example.

```sh
shasum -a 256 -c SHA256SUMS &&
  npm install ./vizfootprint-[0-9]*.tgz footprintjs@15.1.0 foottrace@3.4.0 react@19.3.1 react-dom@19.3.1 &&
  node node_modules/vizfootprint/skills/vizfootprint/examples/history.mjs
```

The repository’s development lock uses `footprintjs@14.11.0`, `foottrace@3.3.1`, `react@18.3.1` and `react-dom@18.3.1`. These versions can also run the example.

[Install options](#choose-what-you-need) · [Upgrade guide](upgrading.md#release-notes-and-upgrades) · [Build a chart](../../src/library.md) · [Connect an existing renderer](https://github.com/footprintjs/vizfootprint/blob/v12.2.0/examples/renderer-bridge/README.md) · [Wire a tool call](../../skills/vizfootprint/examples/server.mjs) · [Hand off to a coding agent](../../skills/vizfootprint/references/handoff.md)

## Versions and source builds

Keep one physical copy of VizFootprint, FootPrintJS and Foottrace across the app. Check for duplicates with `npm ls vizfootprint footprintjs foottrace --all`.

Only a page that calculates needs FootPrintJS. `vizfootprint/calculations` supports 14, 15, 16 and 17. Use a Foottrace that your engine accepts; the one tested with FootPrintJS 17.0.0 is 4.6.3. With FootPrintJS 16 or 17, use AgentFootprint 22.1.3 or later: 22.1.2 accepts neither. For an existing project, keep your compatible React and React DOM versions together.

To build locally, run these commands in a checkout of your chosen tag.

```sh
npm ci --strict-peer-deps
npm run pack:release
```

Use the files in `release/` with the [archive instructions](#install-from-github). [CHANGELOG.md](../../CHANGELOG.md) lists changes and [PACKAGING.md](../../PACKAGING.md) explains public imports. Maintainers can follow the [release process](https://github.com/footprintjs/vizfootprint/blob/v12.2.0/scripts/release/README.md).

## Quality checks

[15 keyboard and accessibility examples](https://github.com/footprintjs/vizfootprint/blob/v12.2.0/bench/accessibility/README.md) check focus, names, values and updates in Chromium at 320 px. The accessibility badge in the README counts examples. The guide lists separate listening checks for VoiceOver and NVDA.

[Main CI](https://github.com/footprintjs/vizfootprint/actions/workflows/checks.yml) runs on Node 22 and 24. Both the root and Studio suites require 100% statement, branch, function and line coverage for the source files in their coverage configurations. The coverage badge in the README shows that threshold. Each run reports the measured results.

The website's source, `docs-site/` in the repository, has checks of its own. They run every code sample on its pages and compare the import names, tools, links and numbers there with this checkout.
