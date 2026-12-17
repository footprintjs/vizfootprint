# Release scripts

The four packages (`vizfootprint`, `vizfootprint-ui`, `vizfootprint-studio`, `vizfootprint-vega-lite`) are
released together, at one version. The GitHub archives and npm packages must use the same approved bytes.

## Publish a tested release

1. Open a release pull request. Update the changelog, versions and sibling ranges, then run `npm install --package-lock-only`, `npm run docs:generate` and `npm run docs:check`. Keep the four versions together.
2. After merging, wait for **Viz checks** on the exact main commit. Record the run ID and confirm the archive hashes. A green pull request alone does not verify the main build.
3. Follow the [publication runbook](publication/README.md) for `npm-release.yml`. Run `preview` on main with the passing `run_id` and `version`. Check the four package names, versions and digests before requesting `publish` in the `npm` environment.
4. Verify the staged `next` packages by name and integrity before promoting `latest`. Ensure GitHub offers the same four archives and both checksums. Switch the [website install guide](../../docs-site/src/docs/packages.ts) only after public installs pass, then follow the [site checks and deployment](../../docs-site/README.md#going-public).

## The rule

- All four `package.json` files carry the same `version`. Their entries in `package-lock.json` hold the same version,
  dependencies, devDependencies and peerDependencies; `npm install --package-lock-only` writes them, never a hand.
- Every peer range on a first-party package is a caret on the release it ships in: the ui, studio and bridge
  name `"vizfootprint": "^<version>"`, and the studio and bridge name `"vizfootprint-ui": "^<version>"`. This
  is how `react-dom` names `react` (`"react": "^18.3.1"` in react-dom 18.3.1); Mosaic's and Babel's packages,
  released together from one repository, name their siblings the same way (`^<their own version>`). A host may take a later minor of the core; an
  older core does not satisfy the range, so npm places the package beside the release's own core instead of
  beside an older one at the app's root.
- A workspace develops against its siblings at exactly `<version>` (the core through `file:`).
- Each package folder holds a copy of the repository's `LICENSE` and lists it in `files`, so each archive
  ships it.
- Keep the agent demo and docs site private. The four library packages declare public access to the npm registry.

## Files

| File | Job |
| --- | --- |
| `lockstep.mjs` | `lockstepProblems`: the rule above, each break as a sentence. `readRelease` reads a checkout. |
| `checksums.mjs` | `checksumText`: the lines `sha256sum -c` and `shasum -a 512 -c` read. |
| `placement.mjs` | `resolveFrom` (Node's lookup walk over a lock) and `placementProblems`: whether each package, from where npm put it, loads the release's core and ui. |
| `pack.mjs` | `npm run pack:release`: refuses on any rule break, builds, packs the four archives into `release/` (git-ignored) and writes `SHA256SUMS` and `SHA512SUMS`. `-- --no-build` packs what is built. |
| `snapshot.mjs` | Verifies that the pack contains every exported file. With `--snapshot`, CI retains the four archives, both checksum files and the source and run identities. |
| `installProof.mjs` | `npm run check:release-install`: a scratch host with a core 1.0.0 and a ui 1.0.0 at its root and a workspace asking for the four archives and for a local stub of every other package they need (declared by the workspace, so npm 10.9 and 11.19 read the peers offline too); `npm install --package-lock-only --offline`. The release must install whole. A control repacks the archives with every first-party peer at `*` and must show the old fault. It proves placement for the release as a whole; a single range set back to `*` is caught by `lockstepProblems`, not here. `-- --keep` keeps the scratch folder. |
| `release.test.mjs` | The rule on the committed manifests, tables of broken ones, the checksum vectors, and the placement walk against a second implementation on generated trees. Pure: it runs anywhere. |

## Reusing the build

In a clean checkout, `npm ci --strict-peer-deps` runs `prepare` for core and `postprepare` for UI and
the Vega-Lite bridge. That split keeps workspace builds out of a plain `npm pack` of the core.
CI then builds Studio with `npm run build -w vizfootprint-studio`. The profile check and the release
pack command each accept `-- --no-build` to use the files just built. Outside that sequence, use the
default commands to rebuild. A host installing an archive already receives the compiled entry points.

`ui/packaging.test.mjs` checks each workspace archive's version and license, the compiled bridge entry
and a real Node import. The CI artifact keeps the original core fields in `source.json` and its npm
report in `npm-pack.json`. The complete set appears in `npm-pack-all.json`. The `assets` list identifies every release file by name, byte count and SHA-256.

## Examples and generated guides

Keep runnable code in the example files. Run `npm run docs:generate` to rebuild the [index](../../examples/README.md), the [two-turn guide](../../skills/vizfootprint/README.md) and the comparison from a mounted chart click. Commit the reviewed output with the code. `npm run docs:check` recomputes it without writing, checks the links and executes the root guide.

After packing, run `VIZ_ARCHIVES=release npm run check:consumer -- --full --online --publication`. CI runs this [same check](consumer/README.md) on both Node versions in jobs that download the corresponding archives. The check uses a separate host lock and strict peer resolution. It never publishes.
