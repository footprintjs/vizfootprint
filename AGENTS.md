# VizFootprint agent index

Start with the [Viz skill](skills/vizfootprint/SKILL.md). Follow the one link that fits the task. See [imports and source guides](src/library.md) for the owner of each capability. Keep framework adapters outside chart and session code. Use one `vizfootprint` install. Import charts under `vizfootprint/ui` and reports under `vizfootprint/studio/report`. Load optional features only when needed.

When changing a behavior, keep the helper, its focused test and the relevant example together. Run the changed tests and check the example from an installed package. The complete release checks live in [checks.yml](https://github.com/footprintjs/vizfootprint/blob/v13.1.0/.github/workflows/checks.yml). After renaming a public import, tool or export, also run the website checks (`docs-site/README.md` in the repository).

For each new feature, include a runnable example in the separate `vizfootprint-demo` package. Link it from that package’s gallery and README, and test the visible result using the public library API. Extend an existing example when it fits. Keep optional code lazy. For the CDC map, register the task in `web/site/nndss/maps/catalog.ts` and run the [map checks](https://github.com/footprintjs/vizfootprint/blob/v13.1.0/docs/dashboard-tasks.md#dashboard-foundations).

For each [dashboard foundation task](https://github.com/footprintjs/vizfootprint/blob/v13.1.0/docs/dashboard-tasks.md#dashboard-foundations), keep its ID and update its row as part of the same change. Record the check that passed, any remaining work and the version when released. Use `Open`, `Testing`, `Merged` or `Released`. Keep private host details in the local work board, using the same ID. Run `npm run docs:generate` and `npm run docs:check` before closing the task.
