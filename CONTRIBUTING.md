# Contributing to VizFootprint

You can help by reducing a bug to a small example, improving a guide, or sending a code change. Please follow the [code of conduct](CODE_OF_CONDUCT.md).

## Report a problem or suggest a feature

[Search existing issues](https://github.com/footprintjs/vizfootprint/issues) or [open a new one](https://github.com/footprintjs/vizfootprint/issues/new/choose). For a chart bug, include a few invented rows, the chart definition and the exact click, drag or key sequence. For a feature, describe the task and what a successful result would look like.

Issues and pull requests are public. Remove private data, credentials and internal URLs from code, logs and screenshots. For a suspected vulnerability, follow the [security policy](SECURITY.md) and [report it privately](https://github.com/footprintjs/vizfootprint/security/advisories/new).

## Run a first test

Create a branch from `main` in your fork. From the repository root, use a current Node.js 22 or 24 release and npm 11.19.0 to match [CI](.github/workflows/checks.yml).

```sh
npm ci --strict-peer-deps --ignore-scripts=false
npm test -- src/selection/builtinSelection.test.ts
```

The install builds core, UI and the Vega-Lite bridge. Replace the test path with a file near your change. The [package guide](src/library.md) maps public imports to source files.

## Check your change

- **Bug fixes** · Reproduce the failure in a focused test. Run the test before and after the fix.
- **Features** · Keep framework adapters separate from chart and session code. Add or extend a runnable example in [VizFootprint demos](https://github.com/footprintjs/vizfootprint-demos), link it from the gallery and README, and test the visible result through the public API.
- **Studio** · Studio imports the built UI. After UI changes, run `npm run build:ui`. Run `npm run build -w vizfootprint-studio` and `npm run test:studio` for Studio changes.
- **Guides and examples** · Edit the source example or guide template. Run `npm run docs:generate`, review the diff, then run `npm run docs:check`. If you rename a public import, export or tool, also run the [website checks](docs-site/README.md).
- **Installed packages** · Run the affected example against a fresh build. The following commands rebuild all four packages and check imports and examples in a temporary application. The last command can fetch dependencies from npm.

```sh
npm run build
npm run postprepare
npm run build -w vizfootprint-studio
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
