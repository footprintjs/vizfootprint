# Publishing the four VizFootprint packages

[Release preparation](../README.md) builds the archives. [The npm workflow](../../../.github/workflows/npm-release.yml) consumes the exact Node 24 archives that passed installed checks on Node 22 and 24. It does not rebuild the packages.

## Set up once

Use a GitHub environment named `npm`, with deployments restricted to the `main` branch. Only the publish job requests an OIDC token. Keep credentials out of CI.

An npm owner must establish each package before [configuring trust](https://docs.npmjs.com/cli/v11/commands/npm-trust). For a new name, use the registry’s [staged publication procedure](https://docs.npmjs.com/creating-and-publishing-unscoped-public-packages/) on the verified archive. This can create a public placeholder. Keep the pending upload separate from the final CI publication. Check ownership, clear the pending upload without approving duplicate bytes, and confirm that the final version remains unpublished. Never overwrite a package or claim a name controlled by another publisher.

For each name, select GitHub Actions in the npm package settings. Enter the owner `footprintjs`, repository `vizfootprint`, file `npm-release.yml` and environment `npm`. Allow direct publication with provenance. See [trusted publishing](https://docs.npmjs.com/trusted-publishers/). Confirm all four before publishing any release version.

## Release a stable version

1. Merge the reviewed release PR. Wait for Viz checks and Website on the exact main SHA. Record the successful **push** run ID of Viz checks. If a retry is needed, repeat the whole run so the retained archive and run attempt agree.
2. On main, dispatch **Publish tested VizFootprint packages** with that `run_id`, the stable `version` without its leading v, and `mode=preview`. Compare all four package names, versions and digests with the Node 24 artifact. It contains the four npm reports, six assets and source receipt.
3. Create a lightweight `v<version>` tag directly on the verified main commit. Attach only the four tarballs and two checksum lists from the tested artifact to the GitHub release. Check the assets against the receipt.
4. Dispatch the same workflow on the same main commit with `mode=publish`. It checks the complete set first, then publishes the missing packages under `next` in dependency order. If a publish is interrupted, wait for registry propagation and rerun with the same inputs. Conflicting bytes or missing provenance stop the run. Never rebuild a partially published version.
5. Wait for both public install jobs. Check the npm package pages, quick start, relative links, images and provenance. Compare registry bytes to the GitHub release. An authorized maintainer can now promote each verified version in order with `npm dist-tag add <name>@<version> latest`. Use core, UI, Studio and the Vega-Lite bridge, in that order.
6. Check all four default tags and run the README in an empty app. Only then enable npm instructions on the website and deploy the checked site.
