# Test the installed packages

Use an unprivileged job without credentials. This check executes candidate programs against a clean install.
It never publishes. The default is offline. Add `--online` to fetch missing public dependencies.

From the root of the matching checkout with Node 22 or 24 and npm 11.19.0, run either command.

```sh
# Use the four archives already built by the release job.
VIZ_ARCHIVES=release npm run check:consumer -- --full --online

# Or pack the built core, UI, Studio and Vega-Lite bridge into a temporary directory.
npm run check:consumer -- --full --online
```

With `VIZ_ARCHIVES`, both SHA-256 and SHA-512 lists must match. Every run generates a separate
consumer lock, installs with `npm ci --strict-peer-deps --ignore-scripts`, verifies the locked integrity
of each archive and removes the temporary install. The JSON report lists package hashes, package
contents, the host versions and each result. Any failure gives a nonzero exit status.

## What the full check covers

- It imports the public ES modules in Node and resolves every public asset, including the browser UMD entry.
  It checks named imports in all four package guides and runs the root README as one script with 25 assertions.
- The six standalone examples, their index and the complete dashboard skill must match the checkout.
  The skill's dashboard adapter imports with its sibling module. The AgentFootprint 20.23.0 example makes
  two tool calls through a real session with a scripted model and preserves the prior conversation.
- React renders a chart and a report picker on the server. The bridge accepts a supported chart and rejects
  an unsupported layer. Browser interaction and live model responses need their own tests.
- TypeScript checks the public consumer and UI quick start in strict NodeNext mode. The Studio Story adapter
  uses bundler resolution. Optional Mosaic declarations are outside this gate.

## Separate diagnostics

- Without `--full` the host omits AgentFootprint, StoryDeck, ContextFootprint, MCP and Mosaic. Use this to find
  hard dependencies on optional peers, such as the StoryDeck imports in Studio's desk and make entries.
- `--full --strict-adapters` adds strict NodeNext checks of StoryDeck and Mosaic, including upstream declarations.
- `--publication` also refuses private manifests. The archive-only release process keeps them private.
