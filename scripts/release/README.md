# Release VizFootprint

Publish one package, `vizfootprint`. UI, Studio and the Vega-Lite bridge are private build workspaces.
Their exports become `vizfootprint/ui`, `vizfootprint/studio/*` and `vizfootprint/vega-lite` and their subpaths.
The demo and the documentation site also stay private.

## Prepare a pull request

1. Update the changelog and the version in the root and three build manifests. Keep first-party peer ranges at the release caret and workspace development references exact or local.
2. Run `npm run exports:sync` after changing a workspace entry, then `npm install --package-lock-only`. Commit the generated exports and lock.
3. Run `npm ci --strict-peer-deps` in a clean checkout. The prepare steps build core, UI, the bridge and Studio. Run the guide checks below.
4. Run `npm run pack:release` and `npm run check:release-install`. The first writes one archive, `SHA256SUMS` and `SHA512SUMS` to `release/`. Use `-- --no-build` on the pack command only after building the same source. Test the archive using the installed examples below.
5. After review and merge, follow the [publication runbook](publication/README.md) on the tested main commit. GitHub and npm must serve identical archive bytes.

## What the checks cover

| Check | What it verifies |
| --- | --- |
| [lockstep](lockstep.mjs) and [export generation](unified/manifest.mjs) | Manifest names, private build workspaces, version alignment, lock entries, licenses and public paths. |
| [Package tests](../../ui/packaging.test.mjs) | One manifest, declarations, all built modules and styles, lazily loaded entries and a real Node import. |
| [Snapshot](snapshot.mjs) | Every export target exists. Production source and maps stay out. The archive must be smaller than 3,000,000 bytes. CI retains the archive, both checksums, npm reports and the source and run identity. |
| [Install proof](installProof.mjs) | All public entries resolve to this release in a workspace with an older installation nearby. |

## Examples and generated guides

Measure the final archive from `npm run pack:release`. A direct `npm pack` in
the checkout runs before release staging. The [packer](unified/pack.mjs)
removes private workspace scripts and source map references, compacts each
core module separately, and keeps the original declaration documentation.
It leaves out the [type declarations no public entry reaches](unified/declarations.mjs)
and prints how many. It stops when the package names a declaration of its own
that is not there, as after a half-done build. Every other file from npm's dry
run stays. Users can still open selected guides offline. Links to other guides
and implementation files open the same release tag, including any section or
line anchors. The installed changelog
keeps the unreleased notes, the current major and the two before it. Its last
line links to the whole changelog at the release tag. A `##` heading other than
`## Unreleased` or `## 11.1.0 — 2026-12-21` makes the packer keep the whole file.
For debugging, use the
[local build with maps](../../PACKAGING.md#debug-a-release).

Keep runnable code in the example files. Run `npm run docs:generate` to rebuild the [index](../../examples/README.md), the [two-turn guide](../../skills/vizfootprint/README.md) and the comparison from a mounted chart click. Commit the reviewed output with the code. `npm run docs:check` recomputes it without writing, checks the links and executes the root guide.

After packing, run `VIZ_ARCHIVES=release npm run check:consumer -- --full --online --publication`. CI runs this [same check](consumer/README.md) on both Node versions in jobs that download the corresponding archive. The check uses a separate host lock and strict peer resolution. It never publishes.
