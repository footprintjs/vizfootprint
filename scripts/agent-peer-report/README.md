# AgentFootprint peer install report

`install.mjs`, called by `.github/workflows/agent-peer-report.yml`, packs the
actual checked-out Viz source and gives that archive to three fresh consumers:
default npm, strict npm and default pnpm, each with AgentFootprint 16.0.0 and
engine 14.0.0. It records versions, exact source/package digests, exit codes and
complete stdout/stderr separately. Lifecycle hooks and fetch retries are off.
An additional fresh npm consumer omits the agent package and checks its actual
installed dependency tree. This is the charts-only installation contract.

Installer refusal is an observation, not a failed source gate. A spawn/transport
failure aborts the report rather than inventing a compatibility verdict. The
workflow uploads only the compact report/log files, not consumer installations.
This report tests local archives. Only the release workflow publishes to npm.

The same workflow runs the original whole-suite command list with two
alternate Node 22 graphs. The AgentFootprint 16 row keeps the public engine
floor under test with FootPrintJS 14.0.0 and Foottrace 2.2.0.
The host row pins AgentFootprint 20.2.0, FootPrintJS 14.3.0 and Foottrace 2.3.2 in
temporary metadata. It checks their npm archive identities and physical package
owners before and after running the suite. Both rows preserve the published
peer declarations and every unrelated lock entry, run the original
thresholds and browser controls, and restore both manifests and locks after
success or failure. The required Node 22/24 jobs test the current development lock.

The root install must work with no agent present. Its lock is checked before
running any prepare script. The private demo lock is then prepared against the
installed root, so the demo shares the selected engine and reader. Only the
demo's agent and the links for the two changed shared packages can vary in this
step. Each report retains the prepared root and demo metadata.

Run the host profile from a clean disposable checkout with Node 22 and npm
11.19.0 on PATH. Use a new proof directory outside the checkout.

```sh
node scripts/agent-peer-report/suite.mjs af20 /tmp/viz-af20-suite
```

## AgentFootprint 22 qualification

The candidate workflow extracts a separate checkout into runner scratch space.
It installs the exact published 22.0.0-rc.0 archive with one shared Foottrace
3.4.0 and the existing engine. npm checks both pinned integrity values. The
demo and agent must resolve the same engine, reader and context package.
The workflow typechecks the demo and runs the routing and demo suites on
Node 22 and 24. The normal workspace and published checks still require
stable releases. Retire this qualification profile when moving the demo
to the reviewed stable pin.
