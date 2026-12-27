# Contributing to VizFootprint

You can help by reducing a bug to a small example, improving a guide, or sending a code change. Please follow the [code of conduct](CODE_OF_CONDUCT.md).

## Compatibility

11.x is the stable launch line. Keep all existing 11.0.0 imports working, including specialized entries. Keep every 11.x release backward compatible. A breaking change requires a major release, which comes when it is ready and not on a fixed date. First document any deprecation with a working replacement, a migration example and a changelog entry. Verify the old and new paths together in an installed consumer.

The starter list in the [quick start](README.md#quick-start) is a learning path. The same guarantees cover existing specialist imports. For a new experimental API, mark it **Experimental** in its documentation and declarations before its first release. Keep it opt-in, separate from stable imports and document changes to it in the changelog.

## Report a problem or suggest a feature

[Search existing issues](https://github.com/footprintjs/vizfootprint/issues) or [open a new one](https://github.com/footprintjs/vizfootprint/issues/new/choose). For a chart bug, include a few invented rows, the chart definition and the exact click, drag or key sequence. For a feature, describe the task and what a successful result would look like.

Issues and pull requests are public. Remove private data, credentials and internal URLs from code, logs and screenshots. For a suspected vulnerability, follow the [security policy](SECURITY.md) and [report it privately](https://github.com/footprintjs/vizfootprint/security/advisories/new).

## Run a first test

Create a branch from `main` in your fork. From the repository root, use a current Node.js 22 or 24 release and npm 11.19.0 to match [CI](.github/workflows/checks.yml).

```sh
npm ci --strict-peer-deps --ignore-scripts=false
npm test -- src/selection/builtinSelection.test.ts
```

The install builds core, UI, the Vega-Lite bridge and Studio. Replace the test path with a file near your change. The [package guide](src/library.md) maps public imports to source files.

## Check your change

- **Bug fixes** · Reproduce the failure in a focused test. Run the test before and after the fix.
- **Features** · Keep framework adapters separate from chart and session code. Add or extend a runnable example in [VizFootprint demos](https://github.com/footprintjs/vizfootprint-demos), link it from the gallery and README, and test the visible result through the public API.
- **Studio** · Studio imports the built UI. After UI changes, run `npm run build:ui`. Run `npm run build -w vizfootprint-studio` and `npm run test:studio` for Studio changes.
- **Guides and examples** · Edit the source example or guide template. Run `npm run docs:generate`, review the diff, then run `npm run docs:check`. If you rename a public import, export or tool, also run the [website checks](docs-site/README.md).
- **Installed package** · Run the affected example against a fresh build. The following commands rebuild all four modules and check the single package in a temporary application. The last command can fetch dependencies from npm.

```sh
npm run build
npm run postprepare
npm run check:consumer -- --full --online
```

For full coverage, start with the root install above and run these commands. Root and Studio each enforce 100% coverage for statements, branches, functions and lines.

```sh
npm run install:demo-agent
npx --no-install playwright-core install chromium-headless-shell
npm run test:coverage
npm run test:studio
```

## Open a pull request

Target `main`. Explain what changed for users, link any related issue or demo, and list the commands you ran and their results. Mention any checks you skipped. For visual changes, show the previous and new behavior with sample data.

## Good first issues

These tasks are small enough for a first contribution. [Check the issue list](https://github.com/footprintjs/vizfootprint/issues?q=is%3Aissue%20is%3Aopen%20label%3A%22good%20first%20issue%22) or open a short proposal before starting. Maintainers can apply the **good first issue** label after checking scope.

- Add a keyboard example for a date window in the [starter guide](docs-site/src/content/docs/start.mdx). Include the keys and expected dates in the test.
- Record a run on a mid-range Windows laptop or physical phone using [the benchmark guide](PERFORMANCE.md). Include the raw results and what you measured.
- Add a localized table caption to the accessibility examples. Check both the visible title and the accessible name.

For a local first run, `npm test` lists optional suites it leaves out if the Chromium shell or private demo dependencies are absent. [Local testing](scripts/testing/README.md) shows how to restore them. CI and coverage always require the full setup.
