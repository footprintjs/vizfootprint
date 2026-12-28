# Local test prerequisites

Run `npm test` from the root. If Chromium or the private agent demo is absent, the runner names the [affected files](suites.mjs) and prints their setup commands. Install both to run them locally.

```sh
npm run install:demo-agent
npx --no-install playwright-core install chromium-headless-shell
npm test
```

CI, coverage and direct Vitest runs retain the full suite. The local check uses the installed Playwright shell path or the browser override used by each suite. Failure after a browser starts, a bad bundle, or a missing build still fails the test.

Only list files that require the dependency for every case. Keep independent tests in their own files, as in [the demo's step control](../../demo-agent/src/stepNav.test.ts). Test the discovery rules with `npm test -- scripts/testing`.
