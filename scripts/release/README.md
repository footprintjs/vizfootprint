# Release scripts

The four packages (`vizfootprint`, `vizfootprint-ui`, `vizfootprint-studio`, `vizfootprint-vega-lite`) are
released together, at one version. They are not published to npm: a release attaches their package files.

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
- All four stay `"private": true`. That flag only stops `npm publish`; `npm pack` and installing a package
  file are unaffected. Nothing is published to the registry today, and the flag keeps a mistaken publish from
  claiming a name.

## Files

| File | Job |
| --- | --- |
| `lockstep.mjs` | `lockstepProblems`: the rule above, each break as a sentence. `readRelease` reads a checkout. |
| `checksums.mjs` | `checksumText`: the lines `sha256sum -c` and `shasum -a 512 -c` read. |
| `placement.mjs` | `resolveFrom` (Node's lookup walk over a lock) and `placementProblems`: whether each package, from where npm put it, loads the release's core and ui. |
| `pack.mjs` | `npm run pack:release`: refuses on any rule break, builds, packs the four archives into `release/` (git-ignored) and writes `SHA256SUMS` and `SHA512SUMS`. `-- --no-build` packs what is built. |
| `installProof.mjs` | `npm run check:release-install`: a scratch host with a core 1.0.0 and a ui 1.0.0 at its root and a workspace asking for the four archives and for a local stub of every other package they need (declared by the workspace, so npm 10.9 and 11.19 read the peers offline too); `npm install --package-lock-only --offline`. The release must install whole. A control repacks the archives with every first-party peer at `*` and must show the old fault. It proves placement for the release as a whole; a single range set back to `*` is caught by `lockstepProblems`, not here. `-- --keep` keeps the scratch folder. |
| `release.test.mjs` | The rule on the committed manifests, tables of broken ones, the checksum vectors, and the placement walk against a second implementation on generated trees. Pure: it runs anywhere. |

`ui/packaging.test.mjs` packs the ui, studio and bridge (a dry run) and checks each archive's version and
`LICENSE`.
