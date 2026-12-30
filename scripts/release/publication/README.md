# Publish the tested VizFootprint package

[Release preparation](../README.md) produces a single archive. The [npm workflow](../../../.github/workflows/npm-release.yml) publishes the Node 24 artifact without rebuilding it.

## Configure the publisher once

Restrict the GitHub environment `npm` to `main`. Only the publish job and the job that moves `latest` request an OIDC token.
In the npm settings for **vizfootprint** configure [trusted publishing](https://docs.npmjs.com/trusted-publishers/) with GitHub Actions, owner `footprintjs`, repository `vizfootprint`, workflow file `npm-release.yml` and environment `npm`. Allow direct publishing with provenance, and select **Allow npm dist-tag**. Leave the three private workspaces out of this configuration.

Without the dist-tag permission the last job of a publication fails after the version is out. It says so, and a maintainer moves the label by hand: `npm dist-tag add vizfootprint@<version> latest`.

To add the permission to an existing configuration, look first whether its page lets you change the allowed actions. npm says that the provider and the required fields are fixed. Only if the actions are fixed too, delete the configuration and create it again. A new one expires unless it publishes within two days, so do that on the day of a release, before step 4.

## Release a stable version

Keep main at the tested revision through publication. If main moves, prepare a new version on its new head. Keep public tags fixed. The publisher compares the tag, archive and both checksum files byte for byte with the checked build, even after an artifact expires and a new run replaces it. npm provenance identifies the publishing workflow. The source receipt identifies the build.

1. Wait for **Viz checks** and **Website** on the merged main commit. Record the successful push run ID for Viz checks. If a retry is needed, repeat the whole run so the artifact and run attempt agree.
2. Dispatch **Publish the tested VizFootprint package** on main with that `run_id`, the exact stable `version` without a leading v and `mode=preview`. Check the package name, version, source commit and digests against the Node 24 artifact.
3. Create the lightweight tag `v<version>` directly on that commit. Attach only the tested `vizfootprint-<version>.tgz`, `SHA256SUMS` and `SHA512SUMS` to the GitHub release. Compare all three assets with the artifact.
4. Dispatch the same workflow on that main commit with `mode=publish`. It checks the tag, publishes with provenance under `next`, installs that version from npm on Node 22 and 24, and then moves `latest` to it. The label never goes back to an older version. After an interruption, look whether npm has the version: `npm view vizfootprint@<version> version`. If it has not, rerun with the same inputs. If it has, wait until npm serves the archive too, `https://registry.npmjs.org/vizfootprint/-/vizfootprint-<version>.tgz`, and then rerun. The archive can come some minutes after the version, so ask for it now and then and not all the time. A version that is out is never published a second time. Conflicting bytes or missing provenance require investigation.
5. Wait for all four jobs. Verify signatures, the README example, links and provenance. Compare the registry archive to the GitHub release. Check that `npm view vizfootprint dist-tags` names the version as `latest`. A plain `npm install vizfootprint` can give the version before for about five minutes more.
6. Verify a clean default install. Dispatch [Website](../../../docs-site/README.md#going-public) with `show_npm=true`. The job checks the default npm install against the GitHub archive before showing npm instructions. The default dispatch continues to show archive instructions.
