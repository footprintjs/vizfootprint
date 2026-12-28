# Test the installed package

Use an unprivileged job without credentials. This check executes candidate programs against a clean install.
It never publishes. The default is offline. Add `--online` to fetch missing public dependencies.

From the root of the matching checkout with Node 22 or 24 and npm 11.19.0, run either command.

```sh
# Use the single archive already built by the release job.
VIZ_ARCHIVES=release npm run check:consumer -- --full --online

# Or pack the built core, UI, Studio and Vega-Lite bridge into one release archive.
npm run check:consumer -- --full --online
```

## Check both reader versions

Use the same archive for each consumer. The ordinary full check uses
AgentFootprint 20.23.0, FootPrintJS 14.6.0 and Foottrace 2.3.2. The separate
candidate check pins AgentFootprint 21.0.0-rc.0, FootPrintJS 14.11.0 and
Foottrace 3.3.1 with their registry SHA-512 digests. It requires `--full`.

```sh
VIZ_ARCHIVES=release npm run check:consumer -- --full --online
VIZ_ARCHIVES=release npm run check:consumer -- --full --agent21-rc --online
```

The checks retain the project's stable lock. Each scratch lock must contain
exactly one copy of the requested engine, reader and agent. The candidate
exception applies only to this temporary consumer. Passing this check does
not qualify a later stable AgentFootprint release.

Both SHA-256 and SHA-512 lists must match. Every run generates a separate
consumer lock, installs with `npm ci --strict-peer-deps --ignore-scripts`, verifies the locked integrity
of the archive and removes the temporary install. The JSON report lists package hashes, package
contents, the host versions and each result. Any failure gives a nonzero exit status.

## What the full check covers

- It imports the public ES modules in Node and resolves every public asset, including the browser UMD entry.
  It checks named imports in the core, UI, Studio and Vega-Lite guides and runs the examples page (`docs/guide/examples.md`) as one script with 27 assertions.
  Every link and picture of an installed guide must lead to a file in the same package or to its address at the matching source tag.
  An address of this repository at a branch is refused: the branch moves on, and the installed guide does not.
  The check reads `[words](address)`, `[words]: address`, `href="address"` and `src="address"`. It does not read an address written alone in the text.
  `npm run docs:check` applies this [one rule](readme-links.mjs) to the files npm would pack, so a wrong link shows before an install.
- The seven standalone examples, including a size-aware measurement, their index and the complete dashboard skill must match the checkout.
  The skill's dashboard adapter imports with its sibling module. The AgentFootprint example makes
  two tool calls through a real session with a scripted model and preserves the prior conversation.
- An installed analysis reports a recorded scalar's exact writer and input stage through both
  `session.why` and `viz.why`. The same value without the recorded link must have no writer.
- React renders a chart and a report picker on the server. The bridge accepts a supported chart and rejects
  an unsupported layer. Browser interaction and live model responses need their own tests.
- TypeScript checks the public consumer, UI quick start, lazy chart, measured marks and both Sheet adapters
  with the documented grid in strict NodeNext mode. The Studio `desk`, `make` and `story` imports pass
  NodeNext too. The separate bundler check compiles BooksDesk and compares the figure and beat types
  with StoryDeck in both directions. A runtime test renders a real bookmark on the server and seeks
  to the cited step without moving the session during the render.
- The Mosaic check applies an interval on a real Selection. It checks client identity, SQL, and the
  recorded cause. It also compiles the native client twice, first with only Mosaic and then with
  VizFootprint. Only known upstream declaration errors are allowed in the baseline. Both diagnostics
  must match exactly. `upstreamMosaicErrors` preserves the count in the JSON report.

## One installation and deferred loading

Run `VIZ_ARCHIVES=release node scripts/release/consumer/current.mjs --online` to test four fresh apps.
A headless app installs only the tarball. `plain.mjs` opens every entry of the core there that asks for no add-on
of its own, and is refused at `vizfootprint/calculations`, because FootPrintJS is not installed. It runs a session,
saves it and opens it again. Adding React enables the charts and the report, still without FootPrintJS:
`plain-react.mjs` opens the entries of the charts and of Studio, except the three that ask for StoryDeck or for
the calculations. Then the app installs FootPrintJS, and the reader
of a calculation runs. That host checks the missing Vega and StoryDeck diagnostics, then exercises the pinned
minimum Vega pair. A second app installs the latest
Vega and Vega-Lite first, adds the archive and compiles a chart without changing either engine.
It then adds StoryDeck 0.45.0 beside the newest FootPrintJS that npm chose, and seeks through a story.
The two other apps compile the README chart, and the lazy chart, raw rows and layout examples of the guides, under React 18 and 19,
in both NodeNext and bundler mode. These isolated hosts reject legacy packages and duplicate copies
of VizFootprint, including nested and aliased dependencies.

The smoke test bundles the lazy chart of the installed guide and a report import. The stylesheet must survive
the build. Each feature needs its own dynamic entry outside the startup imports. A bundled `buildDashboard`
must hold FootPrintJS and Foottrace in no file. One that brings `formula` must start without them, and hold both
in a later file. The server rendering
check verifies identity between the direct chart and context imports and their UI exports.

## FootPrintJS 15, 16 and 17 and the chart core

Run `VIZ_ARCHIVES=release node scripts/release/consumer/engines.mjs --online`
to check the same archive in five isolated hosts. FootPrintJS 15.0.0 uses
the locked Foottrace 3.3.1. FootPrintJS 15.3.0 runs once with Foottrace 4.0.0
and once with 4.2.0, FootPrintJS 16.0.0 with 4.6.2 and FootPrintJS 17.0.0 with
4.6.3. Each host must resolve one physical reader from both the engine and the chart package. Omit `--online` to use the local npm cache.
Both checksum lists and the registry pins are checked before
the program runs. The installed reader probe checks an exact writer and a
missing link through the session and tool, and that a read that found nothing
is in the answer in the reader's own words. Each host also compiles the
[list of every field](../../../src/calculations/trace/readerShape.fixture.ts) that `why()` knows
of the reader's slice: raise a reader here, and a field it added stops the
check. This host requires no React, Vega-Lite, StoryDeck or AgentFootprint. The full example check above
continues to exercise the original FootPrintJS 14 combination.

## Separate diagnostics

- Without `--full` the host omits AgentFootprint, MCP and Mosaic. It rejects an installed
  AgentFootprint even under an alias or a nested dependency. Both profiles install the locked
  Vega peers and the `storydeck` alias for `footprint-storydeck` to exercise Studio's desk, make and story entries.
  The library must resolve the host's single physical engine and reader.
- `--full --strict-adapters` also requires zero errors from Mosaic’s own transitive declarations.
  With Mosaic 0.28.1 or 0.35.1, this extra upstream diagnostic currently fails. The regular checks
  keep TypeScript library checking enabled and fail on any extra error from the Viz adapter.
- `--publication` also refuses private manifests. Both installed-example jobs require this before a release.
