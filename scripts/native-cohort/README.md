# Published install identity

This private CI helper observes the normal committed dependency installation.
The workflow runs `node scripts/native-cohort.mjs core` after the clean root
install. It checks all four chart namespaces for a single engine and reader and
rejects any copy of AgentFootprint or AgentThinkingUI. Core type checking runs
here, before installing the private host.

Next, `npm run install:demo-agent` installs the separately locked dashboard host.
The workflow calls `node scripts/native-cohort.mjs identity` before and after the
remaining source gates. In addition to the chart checks, the demo must have its
own host and debugger and five links back to the chart installation. The two
checks inspect metadata and resolved paths without loading package code. Run
them in this repository’s Actions environment without an API token.

The host owns the required engine peer. Viz owns its Foottrace reader dependency.
One physical engine and reader must serve every declared workspace and installed
family owner. Normal and hidden lock entries must agree with the installed
versions and the authored stable ranges. Hidden directories and alias package
manifests participate in the census; workspace links do not replace the separate
scan of each workspace-owned dependency namespace. A declared local bin link may
target an admitted dependency namespace. Unknown workspace declarations and
aliased namespaces refuse rather than imply a complete census.

The checkout tests AgentFootprint 21.3.0 with FootPrintJS 14.11.0 and
one locked Foottrace 3.3.1 reader. The [AgentFootprint 16 report](../agent-peer-report/README.md)
still exercises the public FootPrintJS 14.0.0 floor with Foottrace 2.2.0.
The package accepts `^2.1.0 || ^3.1.0 || ^4.0.0` so a newer host can share one
compatible reader across packages. Choose the reader to satisfy the host's
engine and agent too. The development engine stays on its existing reader.
The installed core check pairs FootPrintJS 15.3.0 with Foottrace 4.0.0 and
4.2.0, FootPrintJS 16.0.0 with Foottrace 4.6.2, and FootPrintJS 17.0.0 with
Foottrace 4.6.3. The normal registry guard continues to reject all
prereleases. Use the [isolated archive checks](../release/consumer/README.md)
to exercise the stable consumer and the exact AgentFootprint candidate.

## Files and callers

| File | Responsibility and caller |
| --- | --- |
| `../native-cohort.mjs` | Fixed identity CLI, called by `.github/workflows/checks.yml`. |
| `published.mjs` | `inspectPublished`, called by the CLI and its focused tests. |
| `demo.mjs` | Private demo manifest, locks, owner paths and shared links. |
| `demo.node-test.mjs` | Denial tests for hidden agent installs, stale links and copied dependencies. |
| `installed.mjs` | Physical census and resolved package owners, called by `published.mjs` and census tests. |
| `manifests.mjs` | The closed root/UI/Studio/bridge workspace declarations, used by the census and fixtures. |
| `files.mjs` | Canonical regular-file reads and raw digests, used by the census and published observer. |
| `published-fixture.mjs` | Inert installed metadata for the focused test files; entry text must never execute. |
| `published.node-test.mjs` | Stable declarations, coherent stale versions, locks, physical copies and required-peer controls. |
| `workspace-census.node-test.mjs` | Four-namespace hidden copy/lock faults, once-only workspace scans, declared bins and namespace refusal. |

Run the focused data-only controls with:

```sh
node --test scripts/native-cohort/*.node-test.mjs
```

The normal path uses committed lock integrity, standard Git cleanliness, the
actual compiler's type/build tests and source-to-packed-manifest equality.
It does not claim to reproduce the retired RC per-command byte/compiler snapshots.
Any additional family-wide mutation guard belongs once in shared CI, not in a
Viz-specific adapter.

The former source-candidate installation route and its dead fault fixtures are
preserved unchanged at `archive/rc-native-input`, source
`75d7e9828b156a6aab4aa2e0e3fec5c607526ba8`. They are not active code or evidence
of the published installation's compatibility. Original archived proof remains
outside this repository; this cleanup neither reruns nor replaces it.
